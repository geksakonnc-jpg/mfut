# МУТАНГОЛ — Архитектура платформо-независимого ядра: физика + симуляция

> **[DEPRECATED / ARCHIVE — DO NOT USE FOR CODE]** Старые абзацы про дрейфуючий интегратор (§6.1, §9) противоречат канону `config/physics.json`: только Symplectic Euler kick-first (`v += a·dt; pos += v·dt`). Канон — `config/*.json` и `mutangol_mvp_controls_plan.md`.

Статус: research / план. Связанный документ: `mutangol_mvp_controls_plan.md` (контексты, профили, `Controls.json`, числа). Ниже — рабочий чертёж слоя `core/sim` и его границ с вводом и рендером. Единицы: метры, секунды, радианы (в JSON можно градусы, конвертер на загрузке), кг.

---

## 1. Разделение слоёв

```
device events ──▶ InputFrame ──▶ ActionResolver ──▶ Command ──▶ MatchSim (fixed 60Hz) ──▶ Snapshot ──▶ Interpolator ──▶ Render
 (platform)       (raw, 1/60+)   (contexts, profiles,   (semantic,    (pure, deterministic,   (state at tick N,   (alpha)      (platform)
                                  buffers, cooldowns)    intent)       seeded RNG, no engine)   tick N+1)
```

| Слой | Вход | Выход | Детерминизм | Знает про движок |
|---|---|---|---|---|
| `InputAdapter` | события ОС/платформы | `InputFrame` (битмаска кнопок, оси -1..1, timestamp в тиках) | нет (сырой ввод) | да (единственное место) |
| `ActionResolver` | `InputFrame`, `MatchSnapshot` (контекст, BallState, таймеры) | список `Command` (`action_id`, `strength 0..1`, `dir`, `spin`, `tick`) | да (чистые функции + свой RNG) | нет |
| `MatchSim` | `Command`-ы на тик + текущее состояние | `MatchState` (новое значение, COW) | **да** | нет |
| `Interpolator`/`Renderer` | prev/curr snapshot, `alpha` | кадр | нет | да |

Правила детерминизма и портабельности:

1. **Никаких типов движка в `core`.** Запрещены `UnityEngine.Vector3`, `Roblox Vector3`, `godot Vector3`, `BasePart`, `Rigidbody`, `PhysicsServer`, `Time.deltaTime`. Свой `Vec3` (struct/record из 3 чисел), свои `Quat`/`Mat3` только если понадобятся. Adapter-слой переводит `Vector3 ↔ Vec3` в 1 строке.
2. **Чистые функции для всей математики.** `narrowphase.*`, `solver.*`, `integrator.step(state, dt, env) -> state`. Никаких глобальных мутаций, никакого `DateTime.Now`/`os.clock()`, никакого `Math.random` — только `Rng` из состояния матча.
3. **Один тик = одна функция** `MatchSim.step(state, cmds, cfg) -> state'`. Всё, что не входит в `state`, не влияет на результат. Это же даёт replay: `(seed, cfg_hash, [cmds per tick])` → побитово тот же `state` на любой платформе (при фиксированной числовой модели).
4. **Время — только в тиках.** Внутри `core` нет «секунд с плавающей точкой от старта процесса»: есть `tick: uint32`, `dt = 1/60` как константа, любые таймеры — `ticks_left: int`. Секунды — только на границе (`ActionResolver` переводит `cooldown_s * 60 -> ticks` один раз при загрузке конфига).
5. **Порядок итераций — часть контракта.** Коллекции обходятся в порядке индекса/ID (игроки 0..5, коллайдеры по `id`), а не в порядке hash-map. Broadphase-кандидаты сортируются по `collider_id` перед narrowphase.
6. **Fixed-point vs float.** Рекомендация: **float32-семантика через явный `Real`**, в эталоне (C#/GDScript/TS) — `float`/`number`, но:
   - В TS/JS все числа — float64; в C#/Unity `float` — 32-бит; результат `sin/cos/sqrt` на разных libm отличается в последних битах → **побитовый** детерминизм между языками не гарантируется.
   - Для геймплея (один клиент, один матч) достаточно **функциональной** детерминированности на одной платформе: replay-тесты гоняем на целевой платформе, golden-числа сравниваем с допуском (см. §6).
   - Если позже нужен lockstep/сеть/кроссплатформенный replay — перейти на **Q16.16 fixed-point** (`int32`): `add/sub` точно, `mul` через `(int64)a*b >> 16`, `div` через `(int64)a<<16 / b`, `sqrt`/`sin` — табличные/итеративные. Тогда `Real` = `i32` и все формулы ниже работают без изменений (только `dt` = 1092 в Q16.16 ≈ 0.0166626). Цена: ±0.000015 м точности, max |v| = 32767/65536 = 0.5 м/с — **не хватает**, нужен Q12.20 или Q16.16 с масштабом скорости (v в см/с: 3600 см/с → 235929600 > int32, не влезает). Практичный вариант: **Q16.16 для позиций (м) и Q8.24 для скоростей** или просто `double` везде, а fixed — только если появится сетевой lockstep. Не тащить fixed «на всякий случай»: это усложняет порт и не нужно для 3v3.
   - Вывод: **стартуем на float (f32-совместимые операции), изолируем `Real` typedef**; fixed-point — задокументированная опция с явным списком замен (`+ - * / sqrt sin cos atan2 abs min max clamp`).
7. **RNG.** `SplitMix64`/`xorshift128+`/PCG32 — 10 строк, хранится в `MatchState.rng: uint64`. Никакой `Random` движка. Все случайности геймплея (разброс удара, отскок от штанги, выбор AI) — только через `rng.next()`. Тесты: `seed=42` → зафиксированные значения.
8. **Конфиг — данные, не код.** Все числа из `Config` (immutable после загрузки, `hash` для replay). Hot-reload создаёт **новый** `Config` и применяется на границе тика; в `MatchState` пишется `cfg_hash`, смена конфига в середине записи ломает replay — это осознанно.

---

## 2. Модули (файлы / классы)

```
core/
  math/
    vec3.*        Vec3 { x,y,z; + - * scalar; dot, cross, length, lengthSq, normalized, lerp, clampLength }
    mathx.*       clamp, lerp, sign, sqrt, sin, cos, atan2, safeDiv, approxEq (обёртки над Real — единственное место для fixed-замены)
    rng.*         Rng { state:u64; nextU32(); nextFloat01(); range(a,b); gauss() }
  physics/
    shapes.*      Sphere{r}, Capsule{a,b,r}, Aabb{min,max}, Obb{c, axes[3], half}   (все — value-типы)
    surface.*     Surface{ id, restitution, friction, spinFriction, rollResistance, dragScale }
    ball.*        BallState{ pos, vel, spin(rad/s вектор), state: BallStateKind, ownerId, lastTouchId, sleepTicks }
    world.*       PhysicsWorld{ colliders: [Collider], surfaces, cfg }   — статичная геометрия поля
    broadphase.*  SpatialHash / SweepAndPrune: query(ballAabb) -> [colliderIdx] (отсортировано)
    narrowphase.* contactSpherePlane, contactSphereCapsule, contactSphereObb, contactSphereSphere,
                  contactSphereAabb (делегирует в Obb) -> Contact? { point, normal, depth, otherId, otherKind }
    solver.*      resolveContact(ball, contact, surface, dt) -> impulse;  applyImpulse
    integrator.*  stepBall(ball, world, dt, cfg) -> BallState'   (полу-неявный Эйлер + силы + контакты + сон)
    queries.*     raycast(origin, dir, maxT, mask) — для пасов/AI/камеры (опционально)
  sim/
    config.*      MatchConfig (immutable), loader JSON, hash
    commands.*    Command{ tick, playerId, actionId, strength, dir: Vec3, spin, seq }
    ball_fsm.*    BallStateKind = Held | InFlight | Loose | Dead | Saved;  transition(ball, event, match)
    player.*      PlayerState{ id, team, pos, vel, facing, stamina, actionLock, cooldowns: map<actionId,ticks>, kickCharge }
    controller.*  PlayerController: applyMove(player, input, dt, cfg) — кинематический персонаж (капсула), интеграция скорости с accel/turn_rate, clamp к полю
    actions.*     ActionExecutor: resolve(actionId, player, ball, target, rng) -> список событий (kick/impulse, tackle, pickup, ...)
    match.*       MatchState{ tick, rng, ball, players[], score, phase, cfgHash, events[] }
    match_sim.*   MatchSim.step(state, cmds, cfg) -> state'  — порядок: ввод → контроллеры → FSM/экшены → физика мяча → контакты мяч-игроки → гол/аут → события
    ai_stub.*     AiStub.produceCommands(state, team, cfg) -> [Command] (простейший: беги к мячу, бей по воротам)
  input/
    input_frame.* InputFrame{ tick, buttons:u32, axes: (lx,ly,rx,ry), pressed/held/released }
    resolver.*    ActionResolver: contextOf(match) -> with_ball | without_ball | setpiece;  profiles; buffer; charge; cooldowns
  replay/
    recorder.*    пишет seed, cfgHash, cmds по тикам;  player.*  воспроизводит и сверяет хэш состояния
```

Ключевые типы (псевдокод, язык-агностик):

```text
Vec3        = { x, y, z : Real }                     // y — вверх, поле в плоскости XZ (рекомендуется; Roblox/Unity — Y-up)
Sphere      = { r : Real }
Capsule     = { a, b : Vec3, r : Real }              // сегмент + радиус
Aabb        = { min, max : Vec3 }
Obb         = { c : Vec3, ax[3] : Vec3 (ортонорм), half : Vec3 }
Collider    = { id: int, kind: Plane|Sphere|Capsule|Obb, shape, surfaceId, bodyId: int(-1 = статика), mask: u32 }
Contact     = { point, normal: Vec3 (от другого к мячу), depth: Real, otherId: int, surfaceId }
BallState   = { pos, vel: Vec3, spin: Vec3, kind: Held|InFlight|Loose|Dead|Saved, owner: int, sleepTicks: int, lastTouch: int }
PlayerState = { id, team, pos, vel, facing: Vec3, action: ActionKind, actionTicksLeft, cooldowns: {actionId: ticks}, charge: {actionId, ticks}, stamina }
MatchState  = { tick: u64, rng: u64, ball: BallState, players: [6]PlayerState, phase, score, cfgHash, events: []Event }
```

Геометрия мяча — сфера (`ball.r = 0.11`). Игрок для столкновений с мячом — **2 капсулы** (ноги: сегмент от бедра до стопы; корпус/голова: вторая капсула или сфера на высоте ~1.6–1.8 м). Штанги/перекладина — `Obb` (или бесконечные цилиндры → капсулы), земля — `Plane`, борта — `Obb`, стены за воротами — `Plane`.

---

## 3. Разрешение контактов

Общая модель: мяч — твёрдое тело с массой `m=0.43`, тензор инерции полой сферы `I = (2/3) m r²` (`=0.003468` кг·м² при r=0.11). Статичные тела — бесконечная масса. Спин — вектор `ω` (рад/с), контактная скорость точки мяча: `v_p = v + ω × r_c`, где `r_c = -r n` (от центра к точке контакта). Упругий импульс `j_n` и трение `j_t` считаются в контактной точке; для мяча (сфера) `r_c × (j × r_c) = r² (j - n(n·j))`, поэтому вращательная часть — `Δω = (r_c × j) / I`.

### 3.1 Импульс: общий вид

Нормальный импульс (односторонний, только если `v_n < 0`, т.е. сближение):

```
v_n  = dot(v_p, n)                        // нормальная скорость точки контакта
e    = surface.restitution                 // COR
j_n  = -(1 + e) * v_n / (1/m + r²/I * (1 - (n·n)))   // для сферы n-компонента вращения нулевая → K_n = 1/m
     = -(1 + e) * v_n * m                 // (масса статики = ∞, вращение в нормаль не входит)
v   += (j_n / m) * n
```

Поправка: если `|v_n| < bounceThreshold` (≈ 0.5 м/с) — `e = 0` (мяч не «дребезжит»), и контакт считается покоящимся (см. 3.7).

Тангенциальный импульс (трение Кулона, с учётом спина):

```
v_p  = v + ω × r_c
v_t  = v_p - dot(v_p, n) * n               // касательная скорость точки контакта
t    = v_t / |v_t|  (если |v_t| > ε)
K_t  = 1/m + r²/I                          // = 1/m + 3/(2m) = 5/(2m)  для полой сферы
j_t* = -|v_t| / K_t                        // импульс, полностью гасящий скольжение (rolling без проскальзывания)
j_t  = clamp(|j_t*|, 0, μ * j_n) * t       // μ = surface.friction (сухое), либо j_t = -k_t * v_t * dt (вязкое, см. ниже)
v   += (j_t / m)
ω   += cross(r_c, j_t) / I
```

Два режима трения — выбирать по поверхности/настройке:
- **Coulomb (импульсный)**: `j_t = min(|j_t*|, μ j_n)`. Даёт «стоп-кадр» при приземлении, хорошо для земли/бортов. После шага скольжение может остаться (если `μ j_n < |j_t*|`), тогда на следующем тике мяч катится.
- **Вязкое (для наката по траве)**: `a_t = -k_roll * v_horizontal` (или `-μ_v * v_t`), применяется в интеграторе каждый тик; проще и стабильнее для «мяч катится и замедляется». В `Surface`: `frictionMode: "coulomb" | "viscous" | "mixed"`.

Спин-затухание: `ω *= exp(-spin_decay * dt)` (в ТЗ `spin_decay = 0.9 /с`), плюс при контакте с землёй часть `ω` переходит в качение (эффект Магнуса — см. 3.2).

### 3.2 Сфера vs плоскость (земля, стены)

`n` — нормаль плоскости наружу (земля: `(0,1,0)`), `d = dot(pos - p0, n) - r` (signed distance; `d < 0` — проникновение).

```
if d < 0:
    pos += -d * n                          // позиционная коррекция (Baumgarte-free, прямое выталкивание)
    contact = { point: pos - r*n, normal: n, depth: -d }
    resolveContact(ball, contact, surface, dt)
```

Для земли дополнительно (качение): при `|v_n|` малом и `d ≈ 0` — режим покоя: гасим `v_n`, применяем `v_h *= max(0, 1 - rollResistance*dt)`, `ω` подтягиваем к `ω_roll = (n × v_h)/r` (качение без проскальзывания) с коэффициентом `spinFriction`. Это даёт предсказуемый «накат» из ТЗ (`ground_friction = 0.35 /с` как `rollResistance`).

**Магнус (подкрутка).** Сила `F_M = 0.5 * ρ * A * C_L * |v|² * (ŵ × v̂)`, `A = π r²`, `ρ = 1.2`, `C_L ≈ min(0.3, 0.4 * S)` где `S = r|ω|/|v|` (число вращения). Ускорение `a_M = F_M/m`. При `v=28`, `ω=30 рад/с` (`S=0.118`, `C_L≈0.047`): `a_M ≈ 0.5*1.2*0.038*0.047*784/0.43 ≈ 2.0 м/с²` — заметная дуга за ~1 с полёта (~1 м бокового сноса). Для finesse/curl `ω` до 35–60 рад/с. Знак: `ω` вверх (`+y`) + полёт вперёд (`+x`) → `ŵ × v̂ = y × x = -z` → снос вправо (закрутка «от себя»). Проверять в тесте.

### 3.3 Сфера vs капсула (ноги, корпус, голова-сфера)

Капсула: сегмент `A→B`, радиус `R`. Ближайшая точка на сегменте к центру мяча `C`:

```
ab = B - A;  t = clamp(dot(C - A, ab) / dot(ab, ab), 0, 1);  P = A + t*ab
delta = C - P;  dist = |delta|;  sumR = r + R
if dist < sumR:
    n = delta / dist  (если dist < ε → n = normalize(C - midpoint(A,B)) или (0,1,0))
    depth = sumR - dist
    pos += depth * n
    contact = { point: P + n*R, normal: n, depth }
    resolveContact(ball, contact, surface, dt)
```

Нормаль `n` — от капсулы к мячу. Для ног (`surface = "player_leg"`, `e ≈ 0.3`, `μ ≈ 0.5`) и корпуса (`"player_body"`, `e ≈ 0.2`). Игрок при этом кинематический: его скорость не меняется от удара мяча (масса игрока >> мяча). Если нужен «отскок от бегущего» — в `v_p` можно подставить скорость игрока в точке контакта: `v_p = v + ω×r_c - v_player`, тогда `j_n = -(1+e)*dot(v_p,n)*m` и к мячу добавляется `(j_n/m) n`; это даёт «мяч отскакивает от ноги вперёд». Рекомендуется включать (`useBodyVelocity = true` для ног/корпуса).

### 3.4 Сфера vs OBB (штанги, перекладина, борта, стойки)

OBB: центр `c`, ортонормированные оси `ax[0..2]`, полуразмеры `half[0..2]`. Классический SAT-подход для сферы:

```
d = C - c
l = [dot(d, ax[i]) for i in 0..2]                 // локальные координаты центра
q = [clamp(l[i], -half[i], half[i]) for i in 0..2] // ближайшая точка бокса (в локальных)
diff = l - q
distSq = |diff|²
if distSq > r²: return null
if distSq > ε²:                                    // центр снаружи
    dist = sqrt(distSq);  n_local = diff / dist;  depth = r - dist
else:                                              // центр внутри бокса — выталкивать по оси с мин. проникновением
    // min over i of (half[i] - |l[i]|), знак = sign(l[i])
    k = argmin_i(half[i] - |l[i]|);  n_local = e_k * sign(l[k]);  depth = r + (half[k] - |l[k]|)
n = ax[0]*n_local[0] + ax[1]*n_local[1] + ax[2]*n_local[2]
pos += depth * n
contact = { point: c + Σ ax[i]*q[i]  (точка на боксе), normal: n, depth }
resolveContact(...)
```

Для штанги как капсулы (цилиндр с полусферами) — формула 3.3, дешевле и без «внутри бокса»; для бортов — OBB с `half.y = 5` (или плоскость). Штанги: `e ≈ 0.7`, `μ ≈ 0.2`; борта: `e ≈ 0.55`, `μ ≈ 0.3`; сетка ворот — либо плоскость за линией с `e=0.05` (гасит), либо триггер «гол» до контакта.

### 3.5 Сфера vs сфера (голова, упрощённый корпус, мяч-мяч если появится)

```
d = C_b - C_a;  dist = |d|;  sumR = r_a + r_b
if dist < sumR:
    n = d / dist;  depth = sumR - dist
    // импульс для двух тел (мяч b — динамика, a — статика или кинематика с массой M_a)
    v_rel = (v_b + ω_b×r_bc) - (v_a + ω_a×r_ac)
    vn = dot(v_rel, n)
    if vn < 0:
        invM = 1/m_b + (1/m_a if dynamic else 0)
        j = -(1+e)*vn / invM
        v_b += (j/m_b)*n;  if dynamic: v_a -= (j/m_a)*n
        // трение аналогично 3.1 с r_c = -r_b n и r_ca = +r_a n
    pos_b += depth * n * (m_a/(m_a+m_b) или 1 если статика)
```

Голова: сфера `r=0.12` на высоте `~1.75`, `e=0.5`, `μ=0.3`; для «удара головой» контакт преобразуется в `Command(shot.header)` в `ball_fsm` (событие `head_contact`), а не только отскок.

### 3.6 Порядок и множественные контакты

На одном тике мяч может коснуться нескольких коллайдеров (угол борта + земля, штанга + вратарь). Алгоритм в `integrator.stepBall`:

```
candidates = broadphase.query(aabb(ball, margin=0.05))
contacts = [narrowphase(c) for c in candidates if mask]  // отсортированы по (depth desc, id asc)
for c in contacts:                      // 1..2 итерации; 2-я только если контактов > 1
    if c.depth > 0: resolveContact(ball, c, surface[c.surfaceId], dt)
```

- Итераций 2 достаточно (мяч один, контактов редко > 2). Больше — дороже без выигрыша.
- После разрешения всех контактов пересчитать `pos` (выталкивание) — нормали уже в мире, порядок стабилен по `id`.
- «Туннелирование»: при `|v|*dt = 36/60 = 0.6 м` против борта толщиной 0.1 м мяч может проскочить. Решение: борта — плоскости/толстые OBB (`half ≥ 0.5`), штанги — капсулы `R ≥ 0.06`; плюс swept-тест: если `|v|*dt > 0.5*r` — подшаг интегратора (2 подшага по `dt/2`) или `raycast(pos_old, pos_new)`. Для 3v3 с мячом до 36 м/с: **2 подшага при `|v| > 20 м/с`** — дёшево и надёжно.

### 3.7 Покоящийся контакт и сон

- `bounceThreshold = 0.5 м/с`: при `|v_n| < threshold` и `depth > 0` — `e = 0`, `v_n` обнуляется, контакт помечается `resting`.
- **Sleeping мяча**: если `|v| < 0.05 м/с` и `|ω| < 0.2 рад/с` и на земле `sleepTicks++`, иначе `sleepTicks = 0`. При `sleepTicks >= 30` (0.5 с) — `ball.sleeping = true`: интегратор пропускает мяч (позиция/скорость заморожены), broadphase не опрашивается. Любой импульс (удар, подбор, контакт игрока) или `wake()` сбрасывает сон. Это же — якорь стабильности (нет микро-дрожания и дрейфа).
- **Позиционная коррекция**: прямое выталкивание `pos += depth * n` (не Baumgarte с bias-скоростью) — для одного динамического тела проще и без «энергии из воздуха». При глубоком проникновении (> 0.5 r, например телепорт) — вытолкнуть за 2 тика, чтобы не «выстрелить».

---

## 4. Цикл с фиксированным шагом, интерполяция, буфер ввода, кулдауны

```text
// платформенный цикл (каждый кадр, dt_frame — переменный)
acc += clamp(dt_frame, 0, MAX_FRAME)          // MAX_FRAME = 0.25 с — защита от спирали смерти
inputFrame = adapter.sample()                 // накапливает события с прошлого кадра
while acc >= DT:                              // DT = 1/60
    cmds = resolver.resolve(inputFrame, latestSnapshot)   // использует snapshot тика N
    prev = curr
    curr = sim.step(curr, cmds, cfg)
    recorder.onTick(cmds)                     // если запись включена
    acc -= DT
    tick += 1
    inputFrame = adapter.sample()             // ввод, пришедший за время шага, — в следующий шаг
alpha = acc / DT                              // 0..1
render(lerp(prev, curr, alpha))
```

- **Interpolation**: рендер показывает `lerp(prev.pos, curr.pos, alpha)` для мяча и игроков, `slerp` для `facing`. `prev`/`curr` — неизменяемые снапшоты (double-buffer / COW). Никогда не интерполировать `BallState.kind`, владельца, счёт — только визуальные поля; события (гол, свисток) применяются на тике `curr`.
- **Лаг одного тика** (рендер отстаёт на ≤16.7 мс) — нормально и неощутимо; альтернатива — экстраполяция `pos + vel*acc`, но она врёт на отскоках. Рекомендация: интерполяция.
- **Input buffering** (из ТЗ: 0.15 с ≈ 9 тиков): `ActionResolver` хранит `RingBuffer<InputFrame>` на 9 тиков. Нажатие кнопки, не разрешившееся в действие сейчас (например, пас во время анимации приёма), остаётся в буфере и срабатывает, как только контекст/состояние станут допустимыми (`state ∈ action.state`, кулдаун истёк). Буфер очищается при смене контекста (`with_ball → without_ball`), чтобы не «выстрелить» пасом после отбора.
- **Charge**: `chargeTicks` растёт, пока кнопка удерживается (после `holdThreshold ≈ 0.05 с = 3 тика`), `charge = clamp(chargeTicks / chargeMaxTicks, 0, 1)`. Отпускание → `Command(strength=charge)` в том же тике. `Super Cancel` (`cancelWindow = 0.15 с`) — если в течение окна после старта зарядки нажата комбинация отмены, заряд сбрасывается, команда не выдаётся.
- **Cooldowns**: `player.cooldowns[actionId] = ticksLeft`; декремент в начале тика; `ActionResolver` не выдаёт команду, если `ticksLeft > 0` (но кладёт нажатие в буфер). Значения из ТЗ: kick 0.25 с = 15 тиков, pass 0.2 с = 12, tackle 0.5 с = 30, slide_recovery 0.8 с = 48.
- **Action lock**: `actionTicksLeft` (анимация/выполнение: подкат, бросок) блокирует движение/новые действия; `drib.super_cancel` снимает lock.
- **Порядок тика** (контракт `MatchSim.step`):
  1. декремент таймеров (cooldowns, actionLock, charge, buffered inputs);
  2. `PlayerController.applyMove` для каждого игрока (0..5) — кинематика;
  3. `ActionExecutor` — применить `Command`-ы по порядку `(playerId, seq)`: удар/пас (импульс мячу, `BallState → InFlight`), подбор (`→ Held`), подкат (включить hitbox), и т.д.;
  4. `ball_fsm` — переходы по событиям (held-привязка к игроку: мяч следует за `player.pos + facing*0.45`, скорость = скорость игрока);
  5. `integrator.stepBall` — силы (гравитация, drag, Магнус), подшаги, контакты, сон;
  6. контакты мяч-игроки (капсулы) → отскок/подбор/удар в касание;
  7. правила: гол (пересечение линии мячом целиком), аут, удар от ворот → `Event`;
  8. инкремент `tick`, `rng` уже сдвинут только там, где использовался.
- **Порядок команд при одновременных нажатиях**: сортировка по `(tick_нажатия, playerId, seq)`; для одного игрока — по `seq`. Это часть контракта детерминизма.

---

## 5. Данные (JSON) и hot-reload

```json
{
  "version": 1,
  "physics": { "dt": 0.0166666667, "gravity": 9.81, "ballRadius": 0.11, "ballMass": 0.43,
               "airDrag": 0.015, "magnus": true, "magnusK": 0.4, "bounceThreshold": 0.5,
               "sleepTicks": 30, "substepSpeed": 20.0, "maxSpeed": 36.0 },
  "surfaces": {
    "grass":   { "restitution": 0.55, "friction": 0.55, "frictionMode": "viscous", "rollResistance": 0.35, "spinDecay": 0.9, "dragScale": 1.0 },
    "board":   { "restitution": 0.55, "friction": 0.30, "frictionMode": "coulomb", "rollResistance": 0.0,  "spinDecay": 0.5, "dragScale": 1.0 },
    "post":    { "restitution": 0.70, "friction": 0.20, "frictionMode": "coulomb", "rollResistance": 0.0,  "spinDecay": 0.5, "dragScale": 1.0 },
    "net":     { "restitution": 0.05, "friction": 0.80, "frictionMode": "coulomb", "rollResistance": 0.0,  "spinDecay": 2.0, "dragScale": 1.0 },
    "player_leg":  { "restitution": 0.30, "friction": 0.50, "frictionMode": "coulomb", "useBodyVelocity": true },
    "player_body": { "restitution": 0.20, "friction": 0.40, "frictionMode": "coulomb", "useBodyVelocity": true },
    "head":    { "restitution": 0.50, "friction": 0.30, "frictionMode": "coulomb", "useBodyVelocity": true }
  },
  "actions": {
    "shot.normal": { "context": "with_ball", "states": ["held"], "cooldownTicks": 15, "chargeMaxTicks": 36,
                     "baseSpeed": 28, "chargeGain": 10, "minSpeed": 18, "maxSpeed": 36,
                     "baseAngleDeg": 4, "angleCurveDeg": 4, "angleJitterDeg": 5, "spinCoeff": 0.0, "accuracySigma": 0.0 },
    "shot.finesse": { "context": "with_ball", "states": ["held"], "cooldownTicks": 15, "chargeMaxTicks": 36,
                      "baseSpeed": 24, "chargeGain": 8, "minSpeed": 16, "maxSpeed": 32,
                      "baseAngleDeg": 2, "angleCurveDeg": 3, "spinCoeff": 28, "spinRange": [15, 35] },
    "pass.ground": { "context": "with_ball", "states": ["held"], "cooldownTicks": 12, "chargeMaxTicks": 15,
                     "baseSpeed": 18, "chargeGain": 6, "minSpeed": 12, "maxSpeed": 26, "baseAngleDeg": 0, "angleCurveDeg": 0 }
  },
  "profiles": {
    "standard":    { "keyboard": { "shot.normal": ["D"], "pass.ground": ["S"], "sprint": ["E"], "mod.curl": ["C"], "mod.special": ["Z"], "cancel": ["Z","E"] },
                     "gamepad":  { "shot.normal": ["X"], "pass.ground": ["X"], "sprint": ["RB"], "mod.curl": ["RT"] } },
    "alternative": { "...": "обмен shot.normal ↔ pass.lofted, def.slide ↔ def.press" }
  },
  "player": { "walkSpeed": 4.0, "runSpeed": 6.5, "sprintSpeed": 8.5, "accel": 12.0, "turnRateDeg": 360, "turnRateRunDeg": 240,
              "radius": 0.35, "height": 1.8, "holdOffset": 0.45, "controlRadius": 0.55 },
  "match": { "pitch": { "length": 40, "width": 24 }, "goal": { "width": 5, "height": 2.2, "depth": 1.5 }, "teams": 3, "halfTicks": 0 }
}
```

- **Loader**: `ConfigLoader.load(json) -> Result<MatchConfig, [ConfigError]>` — валидация (диапазоны, все `surfaceId` существуют, `action.id` в профилях существуют, `dt` фиксирован, комбинации без конфликтов — авто-тест из §7 ТЗ). `MatchConfig` — immutable (замороженная структура), `hash = xxhash64(canonical_json)`.
- **Hot-reload (dev)**: watcher файла (или кнопка в dev-меню) → `load` → если валидно, атомарно подменить `cfgRef` на следующем тике (`MatchSim` получает `cfg` параметром, не хранит). В `MatchState.cfgHash` пишется хэш **старта матча**; при hot-reload посреди записи replay помечается `tuning_divergence` и replay-тест сравнивает только до этого тика. В проде hot-reload выключен (сборка с `__DEV__`).
- **Один источник правды для чисел**: `mutangol_mvp_controls_plan.md` §3 → `config/*.json`. Тест `config_matches_spec` проверяет, что `ballRadius=0.11`, `gravity=9.81`, `shot.normal.baseSpeed=28` и т.п. — чтобы ТЗ и код не разъехались.
- **Профили/раскладки** — в том же JSON (`profiles`), но `ActionResolver` читает их только при загрузке; смена профиля в матче не влияет на `MatchState` (только на поток команд) → replay по командам не зависит от профиля. Рекомендация: replay пишет **команды**, а не сырой ввод.

---

## 6. Стратегия тестов

Пирамида: (a) чистая математика/формулы — юнит-тесты с аналитикой; (b) сценарии-«золотые» траектории; (c) детерминизм/replay; (d) property-based/фаззинг.

### 6.1 Аналитические golden-тесты (без drag, без Magnus, `e=0` на земле)

1. **Баллистика: удар 28 м/с под 10°** (ТЗ: `shot.normal`, 0 заряд). Аналитика:
   - `vx = 28·cos10° = 27.5746`, `vy = 28·sin10° = 4.8621` м/с;
   - `T = 2·vy/g = 0.99126 с` → тик 59 (`59/60 = 0.98333 с`), плюс дробный остаток 0.00793 с → **интерполированное время приземления 0.9913 с**;
   - дальность `R = v²·sin(20°)/g = 27.3337 м`; высота `H = vy²/(2g) = 1.2049 м`; время вершины `t = vy/g = 0.4956 с` (тик 29–30).
   - Полу-неявный Эйлер (порядок обновления: `x += v·dt`, затем `v += a·dt` — «kick-drift» с силой в конце шага, как в 4.1) даёт на 60 Гц: приземление на тике 59, `x = 27.115 м` без подтикового уточнения; с линейной интерполяцией последнего шага до `y=0` — `x = 27.34 м`, `H = 1.2048 м`. **Допуск golden: `|R-27.334| ≤ 0.05 м`, `|H-1.205| ≤ 0.01 м`, `T` в пределах ±1 тик.** Если обновлять `v` раньше `x` — систематическая ошибка `½g·dt·T ≈ 0.08 м`, тоже в допуске, но **зафиксировать порядок** (тест `euler_order`).
   - Вершина: `y(t_apex)` — проверить, что `argmax` в [29,30] тике.
2. **Отскок от земли с COR**: бросок вертикально `v0 = 5 м/с`, `e = 0.55` → скорость после `v1 = 2.75`, время до второго касания `2·v1/g = 0.5607 с`, высота `v1²/(2g) = 0.385 м`. Проверять с допуском ±1 тик/±1%.
3. **Импульс с трением (скольжение → качение)**: мяч `v = (10, 0, 0)`, `ω = 0`, земля `μ = 0.5` (Coulomb). После контакта: `j_n = (1+e)·m·|v_n|` — для горизонтального броска с `vy = -1`: `j_n = 1.55·0.43·1 = 0.667`; `μ j_n = 0.333`; `|j_t*| = |v_t|/K_t`, `K_t = 5/(2m) = 5.814` → `j_t* = 1.72` > `0.333` → скольжение: `Δv_x = -0.333/0.43 = -0.775`, `Δω = r·j_t/I = 0.11·0.333/0.003468 = 10.56 рад/с`. Аналитика качения (полая сфера k=I/mR²=2/3): `v_roll = v - (2/5)(v - ω×r)` = `(3/5)v + (2/5)(ω×r)`... проверить, что после контакта `|v_t - R·ω_b| → 0` (нет проскальзывания) и `v → (3/5)v0` (для полого шара без учёта упругости; 5/7 — для сплошного, отклонён). Допуск 2%. [H7: исправлено 23.12]
4. **Магнус**: `v=(28,0,0)`, `ω=(0,0,30)` (ось z), полёт 1 с: снос `Δz ≈ ½·a_M·t²` с `a_M = 0.5·ρ·A·C_L·v²/m`. `C_L = min(0.3, 0.4·r|ω|/v) = 0.0471` → `a_M = 0.5·1.2·0.03801·0.0471·784/0.43 = 1.96 м/с²` → `Δz ≈ 0.98 м` за 1 с (на практике скорость падает, ожидать 0.8–1.0). Допуск ±10% и **знак** (направление сноса) — строго.
5. **Контакт капсула/сфера**: мяч в покое над капсулой ноги (`R=0.12`, нога вертикальная), мяч падает с высоты `h`: точка контакта — ближайшая на сегменте, нормаль вертикальна, `depth = r+R - dist` точно; проверить `pos_after = pos + depth·n` и `v_n_after = -e·v_n` (при `useBodyVelocity=false`).
6. **OBB**: центр мяча внутри бокса (телепорт) → выталкивание по оси мин. проникновения, за 1 тик `depth` уменьшился до 0; мяч у грани → `n` = нормаль грани, `|v_n'| = e|v_n|`.

### 6.2 Golden-тесты траекторий (регрессия)

- Каждая сцена — JSON: `{ seed, cfgHash, init: MatchState, cmds: [{tick, ...}], checkpoints: [{tick, pos, vel, kind}] }`. Хранить в `tests/golden/*.json`; сравнение с допуском (`|Δpos| ≤ 1e-3` внутри одной платформы; `≤ 1e-2` между платформами/языками). Сценарии: удар с места, удар с зарядом, finesse в дальний угол (попадание в створ/штанга), навес, пас низом с приёмом, отскок от борта, гол, удар в штангу, подкат, подбор.
- Golden-файлы генерируются **из эталона** (например, Python-референс `core/reference/` или JS-версия) и коммитятся; при изменении физики — осознанное обновление с diff-ревью.

### 6.3 Детерминизм и replay

- `test_replay_same_process`: 10 000 тиков случайных команд с `seed=42` → `hash(state)` совпадает при двух прогонах в одном процессе и после `new MatchSim` (нет статики/глобалов).
- `test_replay_cross_language` (CI): эталон (Python) vs порт (C#/TS) — сравнивать `pos` с допуском `1e-4` на первых 600 тиках (различия libm/float накапливаются; если нужен побитовый — только fixed-point).
- `test_order_independence_of_collection`: перестановка `colliders` в массиве не меняет результат (сортировка по `id`).
- `test_no_engine_types`: grep/import-lint по `core/` на `UnityEngine|godot|Roblox|GameObject|BasePart|Rigidbody` — ноль совпадений.
- `test_rng_sequence`: `seed=1` → первые 5 `nextU32()` фиксированы (ловит смену алгоритма RNG).

### 6.4 Property-based / фаззинг

- `forall v in [-36,36]^3`, `dt=1/60`: после `stepBall` на плоскости `pos.y ≥ r - 1e-4` и `dot(v, n) ≥ 0` (нет проникновения/движения «внутрь»).
- Энергия: при `e ≤ 1` и без Магнуса/драга кинетическая + потенциальная энергия мяча не растёт между тиками (≤ 1e-3).
- NaN-фрик: случайные команды 100k тиков → ни одного NaN/Inf в `MatchState`.
- `broadphase(narrowphase)` vs brute force: на случайных коллайдерах результаты совпадают.

### 6.5 Тесты ввода/действий

- `ActionResolver` таблично: `(профиль, контекст, комбо) → actionId` (все строки ТЗ); конфликт комбинаций — ошибка загрузки.
- Буфер: нажатие за 5 тиков до `actionLock`-конца → действие срабатывает на первом допустимом тике; нажатие за 10 тиков (за пределами 9) → потеряно.
- Заряд: удержание 0.6 с → `strength=1.0`, 0.3 с → `0.5`, отпускание раньше 0.05 с → минимальный заряд.
- Кулдауны: второй удар через 10 тиков (из 15) → не срабатывает; через 16 → срабатывает.

---

## 7. Портирование

**Что оставляем своим (custom) всегда:**
- вся `core/sim` + `core/physics` для мяча (интегратор, контакты, сон) — это ~600–900 строк, детерминизм, одинаковое поведение на всех платформах, тестируемость без движка;
- `ActionResolver`, FSM мяча, контроллер игрока (кинематика), правила матча;
- `Vec3`/`Real` и вся математика.

**Что берём у движка:**
- рендер мяча/игроков/поля, камера, звук, UI;
- **только** статические формы для визуала/отладки (не для расчёта), raycast для камеры — опционально;
- физику движка **не используем** для мяча и столкновений мяч-мир: иначе поведение разъедется между платформами и сломаются golden-тесты. `Rigidbody`/`BasePart`/`PhysicsServer` — максимум для декоративных объектов (флаги, сетка).

| Платформа | Часы | Ввод | Визуал | Особенности |
|---|---|---|---|---|
| **Roblox** | `RunService.Heartbeat` (кадровый, dt переменный) → accumulator, `while acc >= 1/60 do sim.step(...)` | `UserInputService`, `ContextActionService`, `InputBegan/Ended` → `InputFrame` | `BasePart` (мяч — `Part` с `Shape=Ball`, `CanCollide=false`, `Anchored=true`), `CFrame = CFrame.new(lerpPos)`; НЕ `AssemblyLinearVelocity` | `Vector3` (Y-up) ↔ `Vec3` 1:1. `task.wait`/`os.clock` не для симуляции. В `Heartbeat` dt может быть 1/30–1/240: accumulator обязателен, `MAX_FRAME`. Luau: `math.sin` — double, совпадает с JS/Python в пределах 1e-15. **Не** полагаться на `workspace:GetPartBoundsInRadius` для физики — только для визуала. |
| **Unity** | `FixedUpdate` (Project Settings → Fixed Timestep = 1/60, `maximumDeltaTime` 0.25) → `sim.step`; `Update` → `alpha = Time.fixedTime`/`Time.time` → `Vector3.Lerp` | Input System (`InputAction`) → `InputFrame` | `Transform.position = lerp(prev, curr, alpha)`; `Rigidbody` **не** вешать на мяч/игроков (или `isKinematic=true` и не использовать). Игроки — `CharacterController` только если нужен визуал; столкновения с мячом — наши капсулы | `float` 32-бит: golden-допуски. `Time.timeScale` меняет шаг — не использовать для slow-mo; вместо этого масштабировать число тиков. |
| **Godot 4** | `_physics_process(delta)` (Project Settings → Physics → Common → Physics Ticks Per Second = 60) → `sim.step`; `_process(delta)` → интерполяция (`Engine.get_physics_interpolation_fraction()` или свой `alpha`) | `Input`/`InputMap` → `InputFrame` | `Node3D.position = lerp`; `PhysicsServer3D`/`RigidBody3D` **не** для мяча; `SphereShape3D`/`CapsuleShape3D` можно использовать только для отладочной отрисовки | GDScript `float` — 64-бит, C# — 32; для C#-порта согласовать `Real`. `_physics_process` вызывается фиксированно, но при лагах может пропускать тики — наш accumulator внутри не нужен, достаточно 1 тик = 1 вызов. |
| **Custom / Web (TS)** | `requestAnimationFrame` + accumulator | DOM/Gamepad API → `InputFrame` | Canvas/WebGL | `number` = f64; golden с допуском. |

Рекомендуемый порядок портов: Python-референс (быстро, тесты, golden-генератор) → TS (прототип/веб) или C# → Roblox Luau (если нужен). Ядро — один и тот же алгоритм, отличается только `Real` и adapter.

---

## 8. Производительность

- **Бюджет 60 Гц**: 16.67 мс на кадр; для `MatchSim.step` (6 игроков + мяч + ~20–40 коллайдеров) — **< 0.1 мс** на настольном CPU и **< 1 мс** на мобильном/Roblox Luau. Цель: `step` ≤ 0.3 мс p99.
- **Broadphase**: при ~20 коллайдерах brute force (20 AABB-тестов сфера-против-AABB) = ~20 сравнений — быстрее любого spatial hash. Spatial hash (`cell = 2 м`, ключ `(ix,iz)` в `int64`) вводить при > 100 коллайдерах (толпа, частицы). API `broadphase.query(aabb) -> [idx]` — позже заменить реализацию без изменения вызовов. Sweep-and-prune — если коллайдеры движутся (игроки) и их много.
- **Сон**: `ball.sleeping` пропускает интегратор, broadphase, narrowphase целиком; просыпается от событий (команда, контакт игрока, изменение геометрии). Игроки-статуи (AI в ожидании) — тоже `sleeping`, контроллер не интегрирует.
- **Подшаги только при быстром мяче** (`|v| > 20 м/с` → 2 подшага; `> 30` → 3): стоимость контактов ×2–3 только на ударах, ~0.02 мс.
- **Аллокации**: `MatchState` — value-типы/пулы; `step` не аллоцирует (никаких `new` в горячем пути, кроме событий в preallocated буфере). В C#/Luau — `struct`/таблицы-пулы, без GC-давления. В TS — `Float64Array` для состояния, `step(state, out)`.
- **Кэш**: `Surface` по `surfaceId` — массив, не map; `Contact` — стек/фиксированный массив на 8 элементов.
- **Профилирование**: бенч `step` 100k тиков в CI (порог: регрессия > 20% — фейл). Счётчики: `narrowphase_calls`, `contacts_resolved`, `substeps` в `StepStats` (dev).
- **Что НЕ оптимизировать**: 3v3 — это микро-нагрузка; сложность нужна только ради детерминизма и переносимости, а не ради скорости.

---

## 9. Открытые решения (рекомендации)

1. **Y-up** (как Roblox/Unity/Godot) — не изобретать Z-up; поле в XZ, длина по X, ширина по Z.
2. **Порядок Эйлера**: `x += v·dt; v += a·dt` (kick-drift, сила на конце) — проверить golden-числа из §6.1 (они посчитаны для этого порядка).
3. **Штанги** — капсулы (проще OBB, без «внутри бокса»), борта — OBB/плоскости. OBB оставить для углов/стоек.
4. **Трение на земле** — вязкое (накат), на бортах/штангах — Coulomb. Смешанный режим не нужен.
5. **Fixed-point** — не вводить на старте; зарезервировать `Real` и `mathx.*`.
6. **Replay пишет команды**, не сырой ввод; `cfgHash` в `MatchState`; hot-reload ломает запись осознанно.
7. **AI stub** — `AiStub.produceCommands` вызывается в `MatchSim` до `ActionExecutor`, возвращает те же `Command`, что и игрок → тестируется как обычный ввод и не имеет привилегий.
