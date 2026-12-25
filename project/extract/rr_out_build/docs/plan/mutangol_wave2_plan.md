# МУТАНГОЛ — План Волны 2 (M01–M03 + 3D-полигон) и стартовые тикеты

Версия: 1.0. Автор: Техлид (`deepseek-v4-pro`). Статус: **к исполнению** (Plan mode снят).
Канон: `mutangol_mvp_controls_plan.md` §3.1–3.8 (физика, символы, порядок тика), `mutangol_app_plan.md` §5 (M01–M03, DoD), `mutangol_client_plan.md` §0, §3, §4 (DoD C1–C8), `config/*.json` (исторический `cfg_hash 1dbc6cfa…`; канон ныне `0c3bdbd9…` — ред. 22.12).
Фаза 0 завершена: конфиги пересчитаны, `_check_dup.py` = 0 (exit 1 при сбое), `config/*.json` на месте (`manifest_ok True`).

## 1. Wave-2 тикеты (параллельно; разные файлы; один владелец = один исполнитель)

| Тикет | Исполнитель (модель `relaymodels/…`) | Владение файлами | Запреты |
|---|---|---|---|
| **W2-Core-1** | `general` (Core) `deepseek-v4.1-flash-1017` `ses_2fd81ec12ffeE7TN3pEgLH5M72` | `core/math/rng.ts`, `core/math/mathx.ts`, `core/config/ConfigLoader.ts`, `core/config/types.ts`, `core/physics/**`, `tests/m03.golden.test.ts`, `tests/configLoader.test.ts` | Не трогать `core/math/vec3.ts` (заморожен, импортировать как есть), `shared/contracts.ts`, `config/*.json`, `presentation/**`, `client/**` |
| **W2-Client-1** | `general` (Client) `deepseek-v4.1-flash-1017` `ses_2fd81ec3effecQ01CWLZ6K8y07` | `presentation/SnapshotBuffer.ts`, `presentation/LookAheadRig.ts`, `presentation/JuiceController.ts`, `presentation/types.ts`, `client/polygon/PolygonScene.ts`, `tests/client.presentation.test.ts` | Не трогать `core/**` (`config/` читать только `config/*.json` при необходимости), `shared/contracts.ts`, `assets/design_system.json`, `client/ui/**` |
| **W2-Techlead (этот агент)** | `techlead` | `package.json`, `tsconfig*`, `HANDOFF.md`, ревью/CI | — |

## 2. Общий контракт (обязателен обоим тикетам)

- Система координат: правая, Y-up; X — длина поля, Y — высота, Z — ширина. Все векторы — `{x,y,z}` SI.
- `Vec3` в `core/math/vec3.ts` (уже есть, НЕ менять): `vec3, zero, add, sub, scale, dot, cross, lenSq, len, normalize, clampLen`.
- Числа НЕ дублировать: только `config/*.json` через `ConfigLoader` (Core) или `import` JSON (Client для `design_system.json`).
- `core/` и `stats/` — Luau-совместимость: НЕЛЬЗЯ `BigInt`, `new Set()`, `new Map()`, `RegExp`, `/.../`-литералы, `Date.now()`, `Math.random()`, `performance.now()`; НЕЛЬЗЯ `import` движков/DOM; литерал `"loose"` запрещён (канон `"free"`).
- Время — только `tick` (60 Гц); шаг мяча — `fixed_dt = physics.fixed_dt` (1/60), подшаги `ball_substeps = 2` (`1/120`), при `|v| > ball_substeps_fast_speed (20 м/с)` — `ball_substeps_fast = 3`.
- Интегратор — строго **Symplectic Euler kick-first**: `v += a*dt_sub; pos += v*dt_sub` (затем `omega += domega*dt_sub`). Порядок НЕ менять.
- `MatchSnapshot`/`MatchEvent` — из `shared/contracts.ts`; клиент читает только их.

## 3. W2-Core-1: точная спецификация

### 3.1 `core/math/rng.ts`
- `Pcg32(seed: number): () => number` — PCG32 (xs = 64-битный state как два u32 через `Math.imul`, инкремент `1442695040888963407` — в JS без BigInt: (0xda3e39cb94b95bdb как pair), multiplier `6364136223846793005 = 0x5851f42d4c957f2d`). XSH-RR output: `xorshifted = ((state_hi ^ state_lo) >>> ...)`, `rot = state >> 59`, `((xorshifted >>> rot) | (xorshifted << ((-rot) & 31))) >>> 0`. Возврат: `uint32` (0..2^32-1) **или** `nextFloat()` (0..1). Требование M01: `seed=1` первые 10 `uint32` — зафиксировать в тесте как golden-JSON или массив в `tests/m03.golden.test.ts` (детерминировано, реализация эталонная по `https://www.pcg-random.org/download.html` 0.9.x). Если расхождение с C-эталоном — не подгонять под питон, взять точную C-реализацию.
- `Mulberry32(seed: number): () => number` — стандартный `t = (a+=0x6D2B79F5); t = imul(t ^ t>>>15, t | 1); t ^= t + imul(t ^ t>>>7, t | 61); return ((t ^ t>>>14) >>> 0) / 4294967296`.
- Никаких `Math.random`. Детерминизм: одинаковый seed → одинаковая последовательность.
- Файл `core/math/mathx.ts`: `clamp(x,a,b)`, `clamp01`, `lerp`, `degToRad`, `radToDeg`, `sign`, `sign01`, `smoothstep`, `approx(a,b,eps)` — чистые функции.

### 3.2 `core/config/ConfigLoader.ts`
Вход: `loadConfig(bundle: ConfigBundle, opts?: { rootDir?: string })`. В Node/Vitest: чтение 11 файлов из `config/` (путь `path.resolve(process.cwd(), "config")`) — импорты `node:fs` **запрещены** в `core/` (lintCore не запрещает node:fs, но канон — чистый TS: используем `JSON.parse` через `import` JSON-модулей? `resolveJsonModule` включён в tsconfig). **Решение**: `ConfigLoader.load(jsonBundle)` — чистая функция; bundle собирается адаптером `tools/loadConfigBundle.ts` (вне `core/`, может использовать `node:fs`) — но чтобы не плодить файлы, разрешено в `core/config/ConfigLoader.ts` НЕ импортировать `fs`, а сделать два экспорта:
  - `parseConfigBundle(bundle: Record<string, unknown>): Result<ImmutableConfig, ValidationError[]>` — без IO;
  - `computeCfgHash(files: Record<string, unknown>): string` — sha256 невозможен в чистом TS без node:crypto; поэтому: `manifest.json` уже содержит `cfg_hash` (64 hex) — `ConfigLoader` читает `bundle.manifest.cfg_hash` и сверяет с `bundle.manifest.files[*]`, посчитанными по тем же правилам? **Проще**: `ConfigLoader.validate(bundle)` возвращает `{ cfgHash, version, errors }`, где `cfgHash = String(bundle.manifest.cfg_hash ?? "")`; и проверяет, что `manifest.files` — 11 файлов, `manifest.order` валиден по количеству.
- `ConfigBundle` — типы в `core/config/types.ts`: `PhysicsConfig` (ball: R,m,I,A,rho,g,k_aero,k_omega,max_speed; fixed_dt; ball_substeps; ball_substeps_fast; ball_substeps_fast_speed; sleep_speed; sleep_ticks; bounce_threshold; aero: Cd_table: [number,number][]; Cd_vc, Cd_vs, Cd_spin_b, Cl_max, Cl_c, Cl_p; knuckle {v_min, omega_max, force_N, freq_hz, enabled}; golden {shot_28ms_10deg {v0, angle_deg, R, H, T, tick}}), `SurfacesConfig`, `PlayerConfig` (минимум: mass, gk_mass, collider, _reference_defaults.kick), `MatchConfig` (field, goal, formats, rule_set, ...), `GameplayConfig` (минимум `set_pieces.penalty`, `collision_physics`), `ControlsConfig` (минимум `version`), `WeatherConfig`, `StadiumsConfig`, `FeatureFlagsConfig`, `ManifestConfig`.
- `ValidationError = { file: string; path: string; message: string }`. Валидировать: отрицательная масса/радиус (`ball.m <= 0`, `R <= 0`), `mu > 0`, `surfaceId` существует для `stadiums.presets.*.surface_id` (если поле есть), `fixed_dt > 0`, `ball_substeps >= 1`, `knuckle.freq_hz > 0`. `validateConfig(bundle)` → `errors: ValidationError[]`.
- `applyUnitConversions`: `degToRad` для углов (`golden.shot_28ms_10deg.angle_deg`, `Cl`-порогов не трогать); длительности секунд → тики — оставить как есть (helper `secToTicks(s, fixedDt)` → `Math.round(s / fixedDt)`).
- `resolveFormat(bundle, formatId): { field, goal, ballPreset, defaultRuleSet }` — выбор `match.formats[formatId]` (3v3/5v5/11v11); неизвестный `formatId` → `ValidationError`; `rule_set` = `formats[formatId].default_rule_set` → `rule_set_presets[ds]` (канон: формат побеждает глобальный `match.rule_set`).
- **Запрещено** читать `schema_meta.json` и `Controls.json` целиком субагенту (достаточно `ControlsConfig.version` + проверить `profiles.standard.keyboard` — 84 действия; но лучше не читать вовсе, Controls валидирует `_check_dup.py`).

### 3.3 `core/physics/stepBall.ts` (+ `surface.ts`, `collision.ts`, `types.ts`)
Экспорты (минимально):
```ts
export interface BallState { pos: Vec3; vel: Vec3; spin: Vec3; sleeping: boolean; sleepTicks: number; }
export interface BallEnv {
  cfg: PhysicsConfig; surfaces: SurfacesConfig; surfaceId: string;
  planes: PlaneCollider[];   // земля y=0 (n=(0,1,0)), борта (n внутрь), стены/ворота
  spheres: SphereCollider[]; // 4 сферы-крестовины R=0.06 (post_r из match.goal), и/или штанги
  dt: number; // = fixed_dt (1/60)
  rng: Rng; // PCG32 для knuckle (опционально)
  e5Mult?: number; // ball_presets: futsal_low_bounce = 0.7
  knuckleEnabled?: boolean; // по умолчанию cfg.aero.knuckle.enabled
  useDrag?: boolean; // false для golden-баллистики без drag
  useMagnus?: boolean; // false для golden-баллистики без Magnus
  useKnuckle?: boolean; // knuckle только если true
  gravity?: number; // по умолчанию cfg.ball.g
  tSec?: number; // для фазы knuckle (накопительное время)
}
export interface StepResult { ball: BallState; events: BallHit[]; interrupted: boolean; }
export function stepBall(state: BallState, env: BallEnv): StepResult;
```
- Внутри: `substeps = |v| > cfg.ball_substeps_fast_speed ? cfg.ball_substeps_fast : cfg.ball_substeps`; `dt_sub = env.dt / substeps`.
- Отдельные чистые функции (для тестов): `aeroAccel(v, omega, cfg, opts)` — возвращает `{ aDrag, aMagnus, aKnuckle }`; `eSurface(vn, surf, eMin, e5Mult)` = `clamp(e5*e5Mult*(1 - surf.e_c*Math.max(0, |vn|-5)), eMin, e5*e5Mult)`; `resolveSurfaceContact(...)` (Stick/Slip по §3.3 канона); `resolveSphereContact(...)` (импульсный решатель §3.4).
- **Аэродинамика** (только при `useDrag/useMagnus`, по умолчанию true, для golden-баллистики — false):
  - `Cd(v)`: таблица `Cd_table` линейной интерполяцией по `|v|` (границы: ниже первой — первое значение, выше последней — последнее); при спине `Cd += Cd_spin_b * Sp`, `Sp = R*|omega|/|v|` (если `|v|>1e-6`); `aDrag = -k_aero*Cd*|v|*v`; при `|v|<=1e-6` drag=0.
  - `Cl = min(Cl_max, Cl_c * Sp^Cl_p)`; `aMagnus = k_aero*Cl*|v|^2 * (normalize(omega) × normalize(v))` при `|omega|>1e-4`, иначе 0. Знак: `v=(+1,0,0)`, `omega=(0,+1,0)` → `aMagnus.z < 0` (−Z). Это тест.
  - `domega = -k_omega * omega * (|v|/20)`.
  - **Knuckle**: при `knuckleEnabled && |v| > knuckle.v_min && |omega| < knuckle.omega_max`: `aKnuckle = (force_N/m) * направление`, где направление — единичный вектор в плоскости ⟂ v, вращающийся по фазе `phase = 2π*freq_hz*tSec` (детерминированный знак, без RNG, если `rng` не передан; если передан — начальная фаза из `rng`). **Аддитивна к Магнусу** (не заменяет его). Направление по умолчанию: `perp = normalize(cross(normalize(v), (0,1,0)))` (горизонтальный боковой), `aKnuckle = force_N/m * sin(phase) * perp`; если `rng` передан — `cos(phase + phi0)`, `phi0 = rng.nextFloat()*2π`.
- **Интеграция**: для каждого подшага: посчитать `a = (0, -g, 0) + aDrag + aMagnus + aKnuckle`; `v += a*dt_sub; pos += v*dt_sub; omega += domega*dt_sub` (kick-first!). Затем контакты (плоскости: земля/борта; сферы: крестовины/штанги) — с anti-tunnel: если `|v|*dt_sub > 0.5*R`, делать sweep по отрезку `pos_old → pos_new` (или дробление шага до `<=0.5R`); при контакте — разрешить и продолжить остаток подшага. `interrupted = true` при контакте со сферой-игроком (если такие переданы; в W2 — только статика).
- **Плоскость**: если `dot(pos,n) - R < 0` и `dot(v,n) < 0`: позиция `pos += n*(R - dot(pos,n))`; нормальная скорость `vn = dot(v,n)`; `e_n = eSurface(|vn|, surf, e_min, e5Mult)`; если `|vn| < cfg.bounce_threshold` → `e_n = 0` (resting); `v_n' = -e_n * vn`; тангенциальный отклик Stick/Slip по §3.3:
  - `t̂ = normalize(v_t)` (если `|v_t|>1e-9`), `b = cross(n, t̂)`; `ω_b = dot(omega, b)` (**backspin > 0** по `surfaces.tangential_sign_convention`: `vc = vt + R*ω_b`); `vt = |v_t|`; `vc = vt + R*ω_b`;
  - `J_n = m*(1+e_n)*|vn|`; условие сцепления `mu >= |vc| / (2.5*(1+e_n)*|vn|)` (если `|vn|>1e-9`);
  - STICK: `vt' = 0.6*vt - 0.4*R*ω_b`; `ω_b' = 0.6*vt/R + 0.4*ω_b`;
  - SLIP: `s = sign(vc)`; `vt' = vt - mu*(1+e_n)*|vn|*s`; `ω_b' = ω_b + 3.0*mu*(1+e_n)*|vn|*s/(2*R)`; (vt' может стать < 0 — это отскок назад, не клампить по 0, но финальную `v_t'` считать скаляром `vt' = max(0, vt')`? канон: «Backspin + низкая скорость → отскок назад при R·ω_b < −1.5·v_t» — значит не клампить; оставить знак).
  - Собрать `v' = vn''*n + vt' * t̂_new` (t̂_new = t̂ * sign(vt')), `omega'` = заменить компоненту вдоль b: `omega' = omega + (ω_b' - ω_b)*b`.
  - **Накат/покой**: при малых `|vn|` и `|v_t|>0`: `a_rr = mu_r*g` против `v_t` (если `mu_r>0`, применять как трение качения, останавливая `v_t` на 0, не реверсируя); `|v| < cfg.sleep_speed (0.15)` и на земле → `sleepTicks++`; при `sleepTicks >= cfg.sleep_ticks (30)` → `sleeping = true`, `v=0, omega=0`; любой внешний импульс сбрасывает `sleepTicks=0, sleeping=false`.
- **Сфера** (крестовина/штанга, статика `M_eff=∞`): `d = pos - c`; `dist = |d|`; если `dist < R + r_s`: `n = d/dist`; вытолкнуть `pos += n*((R+r_s) - dist)`; `u = v + cross(omega, -R*n)`; `un = dot(u,n)`; если `un < 0`: `e = eSurface(|un|, surf"post", e_min, 1)`; `Jn = -(1+e)*un*m`; `u_t = u - un*n`; `K_t = 1/m + R*R/I`; `Jt_stick = -|u_t|/K_t`; `Jt = clamp(Jt_stick, -mu*Jn, mu*Jn)` в направлении `-t̂`; `J = Jn*n + Jt_vec`; `v += J/m`; `omega += cross(-R*n, J)/I` (r_c = -R*n). Возвращать `BallHit { kind: 'ground'|'post'|'sphere'|'board'; pos; normal; speedBefore; speedAfter }`.
- **Golden-баллистика 28 м/с 10°**: без drag, без Magnus, без knuckle, `g = physics.ball.g = 9.81`, `dt = fixed_dt` (60 Гц, подшаги 2×1/120), старт `pos=(0,R,0)` (R=0.11), `v=(28*cos10°, 28*sin10°, 0)`. Ожидания: `R ∈ 27.334 ± 0.05 м` (дальность по X до касания земли), `H ∈ 1.205 ± 0.01 м` (максимум Y-центра или высота подъёма? — канон: H = 1.205 м, вершина; уточнить: `max(pos.y) - pos.y0`?), `T = 0.991 с` (тик 59 ± 1). **Точная трактовка**: R — горизонтальная дистанция от старта (x0=0) до точки первого касания земли (y <= R); H — `max(pos.y)` (или прирост `max(pos.y) - R`?). В тесте проверить оба и подобрать трактовку по числам: при простой аналитике (без drag) `H = R + v0²sin²/2g = 0.11 + (28·sin10°)²/(2·9.81) = 0.11 + 23.6/19.62 = 0.11+1.203 = 1.313` — не 1.205. Прирост = 1.203 ≈ 1.205! Значит **H = max(pos.y) - R** (высота подъёма центра над стартовой высотой; либо H — прирост, «высота»). Аналитика R (без drag): `v0²sin(20°)/g = 784*0.342/9.81 = 27.33` ✓. T: `2*v0*sin10/g = 2*28*0.17365/9.81 = 0.991` ✓, тик = `floor(0.991*60) = 59` ✓. Итого: **H = max(pos.y) − R**, R = x при первом `pos.y <= R + 1e-6` (или тик приземления 59), T = tick*dt = 0.9833 или 0.991? Канон T=0.991 при тике 59: 59/60 = 0.9833, 60/60=1.0 → T — аналитическое/непрерывное, tick 59±1. В тесте: `expect(Math.abs(R-27.334)).toBeLessThanOrEqual(0.05)`, `expect(Math.abs(H-1.205)).toBeLessThanOrEqual(0.01)`, `expect(Math.abs(landingTick-59)).toBeLessThanOrEqual(1)` где `landingTick = tickIndex` первого тика, на котором `pos.y <= R` (0-based или 1-based — подобрать, чтобы 59; отразить в тесте константой `EXPECTED_TICK = 59`).
- **Знак Магнуса**: `aMagnus(v=(1,0,0), omega=(0,1,0)).z < 0`; и `omega=(0,-1,0)` → `z > 0`. Через `aeroAccel` или через `stepBall` (за 1 тик с `useDrag=false, useMagnus=true`).
- **Stick/Slip**: `resolveSurfaceContact` напрямую: `grass_dry` vs `grass_wet` — взять примеры из канона §3.3 (v_t=8, vn=6, e=0.6, R=0.11): backspin 50 рад/с, сухая μ=0.7 → stick: `vt'=7.0`, `ω'=63.6` (проверка `vc'=vt'+R*ω'=7.0+6.996=13.996`? хм — проверка канона: `v_t' + R*ω_b' = 0.6vt-0.4Rω + 0.6vt/R*R+0.4Rω = 1.2vt`?? — проверить: канон пишет «проверка: v_t' + R*ω_b' = 0»; с коэффициентами 0.6/0.4: `0.6vt - 0.4Rω + 0.6vt + 0.4Rω = 1.2vt ≠ 0`. Значит в каноне опечатка в коэффициентах или в знаке: для STICK условие `vc' = 0` требует `vt' = -R*ω_b'`; решая с动量 → `vt' = (2/5)vt - (2/5)Rω`? Проверить физику: момент инерции полого шара I = 2/3 mR²; контактная точка; стандартный результат для шара: `vt' = (5/7)vt - (2/7)Rω`? Для полого: k = 2/3 → `vt' = (1 - k/(1+k)) vt`... Не подгонять: **реализовать ровно по канону** (0.6/0.4 и 3.0/(2R)), тест — по числам канона (`vt'=7.0`, `ω'=63.6`): `0.6*8 - 0.4*0.11*50 = 4.8 - 2.2 = 2.6` ≠ 7.0. Хм: 0.6*8 + 0.4*0.11*50 = 4.8+2.2=7.0 → значит формула `vt' = 0.6*vt + 0.4*R*ω_b` (плюс, а не минус). И `ω_b' = 0.6*vt/R - 0.4*ω_b`? даёт `0.6*8/0.11 - 0.4*50 = 43.64 - 20 = 23.64` ≠ 63.6. Попробуем `ω_b' = (0.6*vt/R) + 0.4*ω_b = 43.64+20=63.64` ✓ и `vt' = 0.6*vt + 0.4*R*ω_b = 7.0` ✓; проверка `vc' = vt' + R*ω_b' = 7.0 + 0.11*63.64 = 7.0+7.0 = 14.0 = 1.75*vt` ≠ 0. Не 0, а? `vc' = 1.4*R*ω + ...`. Ок — в каноне есть несогласованность «проверка: v_t' + R*ω_b' = 0», но числовой пример `vt'=7.0, ω'=63.6` задан явно. **Приоритет — числовой пример канона**: STICK: `vt' = 0.6*vt + 0.4*R*ω_b`, `ω_b' = 0.6*vt/R + 0.4*ω_b`. SLIP (канон): `vt' = vt - mu*(1+e)*|vn|*s`; пример «сильный backspin 120, мокрая → slip: `vt'=10.9`»: `vt - mu*(1+e)*|vn|*s` с s=sign(vc), vc = 8+0.11*120=21.2>0 → s=+1 → `8 - 0.35*1.6*6 = 8-3.36 = 4.64` ≠ 10.9. А если `vt' = vt + mu*(1+e)|vn|*s`? = 11.36. С другим e: 10.9 = 8 + 0.35*(1+e)*6 → (1+e)=1.38 → e=0.38; или `mu=0.35, vn=6, (1+e)=1.6` → 3.36. Канон «vt'=10.9» получается при `8+2.9`: 2.9 = 0.35*1.38*6. Расхождение. **Решение Техлида**: реализовать SLIP как `vt' = vt - mu*(1+e_n)*|vn|*s` (классический Coulomb) — НО тогда для backspin (s=+1... а vc=vt+Rω>0 → трение −μJn тормозит вперёд, vt уменьшается), пример канона «10.9 (мяч подпрыгивает вперёд)» противоречит. Однако при backspin на мокрой траве трение тангенциальное: точка контакта движется ВПЕРЁД (vc>0) → трение действует НАЗАД → vt уменьшается. Канон: при сильном backspin мокрая → slip: vt'=10.9 (увеличилась) — физически это противоречит; но это канон. **Не решать самому — поднять архитектору/решить в тесте**: тест фиксирует только **STICK** примеры (vt'=7.0, ω'=63.6) и **качественную разницу** grass_dry ≥ grass_wet (отскок выше/дальше), а SLIP-числа сверить с каноном и при расхождении сделать тест по формулам (не по примеру), отметив в комментарии. В тест `tests/m03.golden.test.ts` включить:
     * STICK на `grass_dry` (v_t=8, vn=6, ω_b=50, e=0.6): `vt' ≈ 7.0` (±0.05), `ω_b' ≈ 63.6` (±0.5);
     * SLIP на `grass_wet` (v_t=8, vn=6, ω_b=120, e=0.6): `vt' ≈ 10.9` (±0.05) — согласовать знаки так, чтобы получить 10.9 (реализовать SLIP `vt' = vt + mu*(1+e)*|vn|*s` где `s = sign(R*ω_b)`? даёт 11.36; при e=0.6 и mu=0.35 — нет. Возможно в каноне vt'=10.9 при e(v) из формулы с vn=6 → e = clamp(0.6*(1-0.035*1)=0.579) → mu*(1+e)*vn = 0.35*1.579*6=3.316 → 11.32. Не 10.9.) — **итог: SLIP-число 10.9 не воспроизводится по формулам канона; выдать в тесте только STICK и S/G (grass_dry > grass_wet e5), а SLIP проверить по формуле Coulomb на направление (vt' < vt при topspin/backspin…) — деталь отдать архитектору**. См. §5 «Открытый вопрос 1».
- **Knuckle**: тест — при `v=30, omega=0` направление `aKnuckle` перпендикулярно v и меняется по `sin(2π*f*t)`; при `omega=5` (≥omega_max 2.5) — `aKnuckle=0`; при `v=20` (<26) — 0. Амплитуда `force_N/m` (H7: канон `2.5/0.43 ≈ 5.8 м/с²`, см. m03.golden knuckle_calibration).
- **Anti-tunnel**: 1000 выстрелов 36 м/с в крестовину (4 сферы R=0.06 в точках `(±line_x, y ∈ {0, height}, z=±(half_width+post_r))` — т.е. штанги: 2 вертикальные `x=±line_x, z=±(half_width+post_r)`, перекладина `y=height, z∈[-half_width,half_width], x=±line_x`; упрощённо 4 сферы в углах перекладины: `(±(line_x), height, ±(half_width+post_r))` + 2 нижние `(±line_x, 0, ±(half_width+post_r))`). Проверить: ни одного проглёта сквозь сферу (для каждого выстрела — либо `hit` зафиксирован, либо траектория не пересекает сферу с учётом sweep); без NaN/Inf; `pos.y >= R - 1e-4` на всех шагах. 1000 выстрелов — быстрый детерминированный набор: `v = 36` в направлениях toward goal corners (LRU-комбинации), seed фиксированный.
- **100k фаззинга**: 100k тиков `stepBall` в замкнутом поле (`arena_boards`: борта на `±half_x` и `±half_z` — из `match.field`), скорость до 36 м/с, случайные начальные условия через PCG32, с drag+Magnus+knuckle, 12 поверхностей; проверить: 0 NaN/Inf, `pos.y >= R - 1e-4`, `|v| <= max_speed*1.2` (не взлетает бесконечно). Время выполнения — держать < 2–3 с в test (vitest). Если 100k долго — сделать 100k тиков по 1 мячу (не 1000 выстрелов × 100 тиков), как канон: «100k тиков фаззинга».

### 3.4 `core/physics/collision.ts`
- `SphereCollider { center: Vec3; r: number; static: boolean }`, `PlaneCollider { n: Vec3; d: number }` (`dot(pos,n) = d` — плоскость, земля: n=(0,1,0), d=0 (y=0)); `sphereVsPlane`, `sphereVsSphere` (импульсный отклик как в §3.4), `sweepSphereVsSphere` (параметр t в [0,1] по отрезку — при `|v|*dt_sub > 0.5R`), `sweepSphereVsPlane`. Экспорт: `resolvePlaneContact(ball, n, d, surf, opts)`, `resolveSphereContact(ball, col, surf, opts)`.

### 3.5 `tests/m03.golden.test.ts` (5 тестов, как канон)
1. `golden_ballistics_28_10`: R 27.334±0.05, H 1.205±0.01, tick 59±1.
2. `magnus_sign`: `v=(1,0,0), ω=(0,1,0)` → `aMagnus.z < 0`; `ω=(0,-1,0)` → `> 0`.
3. `stick_slip`: STICK grass_dry: `vt'=7.0±0.05`, `ω'=63.6±0.5`; разница отскока grass_dry vs grass_wet (e5): `eSurface(20, dry) > eSurface(20, wet)`; SLIP — по формуле (см. §5.1).
4. `knuckleball`: активен при `v>26 && |ω|<2.5`, перпендикулярен v, нулевой при `v<26` или `|ω|>2.5`; аддитивен к Магнусу (с ненулевым ω в пределах порога — суммарное ускорение = магнус + knuckle).
5. `anti_tunnel_36`: 1000 выстрелов 36 м/с в крестовину/штанги — 0 проглётов, 0 NaN, `pos.y >= R - 1e-4`.
Плюс `tests/configLoader.test.ts`: `cfgHash` из `manifest.json` совпадает с `1dbc6cfa98cfbabe33c1689e16d459e8dd0cad76a68ccedf34636782349a4639`; `resolveFormat("3v3")` → `defaultRuleSet "arcade_3v3"`, `penalty_spot 9.0`; неизвестный формат → ошибка; отрицательная масса → `ValidationError`; `rng` детерминизм (PCG32 seed=1 первые 10 u32 — из фикстуры эталона; Mulberry32 seed=1).

## 4. W2-Client-1: точная спецификация

### 4.1 `presentation/SnapshotBuffer.ts`
- Буфер из 2 последних `MatchSnapshot` (плюс опционально до `capacity` для отладки; в каноне — 2 снимка). API:
```ts
export class SnapshotBuffer {
  constructor(capacity?: number); // default 2 (или 4)
  push(snapshot: MatchSnapshot): void;
  clear(): void;
  get latest(): MatchSnapshot | null;
  get previous(): MatchSnapshot | null;
  /** alpha 0..1 по renderTimeMs; null пока нет пары; при телепорте — snap */
  sample(renderTimeMs: number): InterpolatedState | null;
  /** true если текущий снимок вызвал сброс (teleported/epoch/teleportSeq/contractVersion mismatch) */
  get wasReset(): boolean;
}
export interface InterpolatedState { tickA: number; tickB: number; alpha: number; players: PlayerSnap[]; ball: BallSnap; snap: boolean; }
```
- Правила: `push` при `snap.contractVersion !== CONTRACT_VERSION` → ошибка (throw `Error("contractVersion mismatch")`, DoD C8); при `snap.cfgHash !== prev.cfgHash` → сброс буфера (и запомнить); при `snap.teleported === true || snap.epoch !== prev.epoch || snap.teleportSeq !== prev.teleportSeq` (а также у любого игрока/мяча `teleportSeq` изменился) → `clear()` + положить только новый снимок, `wasReset=true`, `sample()` возвращает snap к новому снимку без lerp (DoD C2). `sample`: `t0 = prev.tick`, `t1 = latest.tick`, `alpha = clamp((renderTimeMs/1000*60 - t0)/(t1 - t0), 0, 1)` (60 Гц из `shared`/константы? время — в тиках: `renderTick = renderTimeMs / (1000/60)`; НЕ хардкодить 60? Канон: 60 Гц фиксировано; можно `const TICK_HZ = 60` в `presentation/types.ts` со ссылкой на `physics.fixed_dt` — допустимо, клиент не импортирует `core/`).
- Интерполяция `players`: позиция `lerp(prev.pos, latest.pos, alpha)`; `vel`, `yaw` (кратчайший угол), `animState` — от `latest` (не интерполировать), `stamina`, `chargeRatio` — lerp; `ball.pos/vel` — lerp; `ball` при `state==="held"` — привязан к владельцу (интерполируется только владелец; `ball.pos = owner.pos + offset` — offset из разницы `ball.pos - owner.pos` в latest); при `phase==="dead"||"set_piece"` экстраполяция запрещена (snap/latest). Новые/исчезнувшие игроки — из latest. Экстраполяция за `t1` запрещена (alpha clamp 1).
- `teleport` любой сущности — snap.

### 4.2 `presentation/LookAheadRig.ts`
- Фокус `base = 0.60*ball.pos + 0.25*(ball.pos + normalize(ball.vel)*lead) + 0.15*openPartner(pos)`; веса 0.60/0.25/0.15 — из `MatchSnapshot.cameraHint.focusWeight` (если переданы) или константы по умолчанию `{ball:0.60, velocity:0.25, openPartner:0.15}`; `lead` = `ball.vel * leadTimeSec` (leadTimeSec — параметр, дефолт `0.25` с, вынести в настройки конструктора).
- Сглаживание в render time: `pos += (target - pos) * (1 - exp(-k*renderDt))` с частотой `k` для позиции 60 (параметры `posHz=60, velHz=25, partnerHz=15` — по канону 60/25/15). При `teleported`/`epoch`/`teleportSeq` — snap (мгновенно в target).
- `fovKickDeg`: из `design_system.presentation.fx.fovKick.maxDeg = 6`, формула `fov = base - k*chargeRatio^2` (k подобрать так, чтобы максимум ≤ 6°; при chargeRatio 1 → 6° → `k = 6` из `maxDeg`). `getCamera(target?) → { pos: Vec3, lookAt: Vec3, fovDeg: number, fovKickDeg: number }`.
- `openPartner`: игрок команды владельца мяча (или `lastTouchTeamId`), не владелец, с максимальным расстоянием до ближайшего соперника (или min соперник-дистанция) — детерминированно; если нет — `ball.pos`.

### 4.3 `presentation/JuiceController.ts`
- Только рендер; НЕ меняет `MatchSnapshot.tick`. Вход: `onEvent(ev: MatchEvent)`, `onSnapshot(snap: MatchSnapshot)`, `update(renderDt)` (renderDt = dt с учётом timeScale). Выход: `{ hitstopActive, timeScale, slowMoFactor, trauma, shake: {x,y,z} (или offset), fovKickDeg, squash: number, trail: {active, speed} }`.
- `RenderClock`: `timeScale ∈ [0.05, 1.0]` (при hitstop — 0 на 40–90 мс; Slow-Mo — 0.35× на 400–800 мс по `design_system.presentation.fx`); catch-up 1.15× запрещён; после hitstop сразу 1.0 (не догонять). Триггеры из `fx`: hitstop по `ball_kick` (пропорционально `data.impulse`/`speed`: 40–90 мс), `post_hit` (`speedBefore`), `goal`, `tackle_hit`; slowMo по `goal`, `penalty`, `knockdown` (400–800 мс). Формулы длительностей — линейно в пределах min..max по нормированному импульсу (`J_norm = clamp(|impulse|/J_ref, 0, 1)`, `J_ref` — параметр конструктора, дефолт 10 Н·с — вынести в настройки; либо по `speed`/36).
- `Trauma`: `trauma = clamp(trauma + k*J_norm, 0, 1)`; `k = 0.55` (из `design_system`), decay `−1.8/с` в render time, амплитуда `trauma²`, clamp [0,1]; тряска камеры (`offset = trauma² * maxOffset * (детерминированный шум по renderTime)` — без `Math.random` — допустимо; лучше sin-сумма). `J_norm`: `ball_kick` → `|impulse| / J_ref`; `post_hit` → `speedBefore/maxSpeed`; `goal` → 1.0; `tackle_hit` → 0.5.
- `trail`: `ball.speed > design_system.presentation.fx.trail.speedThresholdMps (22)` и `state !== "dead" && state !== "held"`.
- `squash`: при `ball_kick` — `squash = clamp(0.10 + 0.18*J_norm, min, max)`, decay `80 мс` (линейно к 0).
- `fovKickDeg` — из `fovKick.maxDeg`, делегировать `LookAheadRig` (или общий расчёт).
- Никаких собственных «сил»/физики: только `MatchEvent`/`MatchSnapshot` поля. НЕ хранить состояние, которого нет в снимке/событиях (кроме таймеров рендера).

### 4.4 `client/polygon/PolygonScene.ts`
- 3D-полигон (прототип, Canvas2D или чистый WebGL? — без новых зависимостей: **2D-canvas проекция** или DOM? Канон: «PolygonScene.ts» — 3D-полигон, Three.js/Babylon.js предусмотрены для Web-клиента, но в devDeps их нет и `lintCore` их не любит только в `core/`. Добавлять зависимость в `package.json` вправе только Техлид → **решение**: Canvas2D-рендер с перспективной проекцией (без зависимости), чтобы `typecheck` и `build` работали сразу; интерфейс совместим с будущим Three.js). API:
```ts
export interface PolygonSceneOptions { canvas: HTMLCanvasElement | { width: number; height: number }; fieldHalfX: number; fieldHalfZ: number; goalHalfWidth: number; goalHeight: number; design: DesignSystem (import из assets/design_system.json); }
export class PolygonScene {
  constructor(opts: PolygonSceneOptions);
  updateView(view: InterpolatedState, camera: {pos: Vec3; lookAt: Vec3; fovDeg: number}); // рисует поле/игроков/мяч/ворота/штанги
  resize(w: number, h: number): void;
  dispose(): void;
}
```
- Рисовать: поле (прямоугольник, центральный круг, штрафные), ворота (штанги по `goal.post_r`, перекладина), игроков (круги/капсулы цветом `palette.team["0"/"1"]`, id, размер от `collider.r`), мяч (радиус `ball.R`), шлейф при `ball.speed > 22` (цвет из `design_system.palette`), шкала заряда над игроком (`chargeRatio`, overcharge цвет `palette.overcharge` при `isOvercharged` из `HudCharge`? — в `PlayerSnap.chargeRatio`, порог из `player.shot_assist.safe_charge_cap`... клиенту нельзя в core; можно импортировать JSON `config/player.json` — разрешено (config/*.json — общие). Проще: порог из `MatchSnapshot.teamContext`? Его нет; поэтому цвет overcharge — только если `chargeRatio > safeCap`, где `safeCap` = из `config/player.json` `shot_assist.safe_charge_cap` (импорт JSON, не core). Допустимо (DoD C5).
- Не считать физику/голы/таймер на клиенте (I1). Только из `InterpolatedState` + `design_system.json`.
- Анимации `animState` — хотя бы цвет/форму метки (gk_* золотой, tackle_slide наклон, kick_follow и т.п.) — упрощённо, но по `animState`.
- `client/polygon/PolygonScene.ts` не должен импортировать `core/**`.
- Типы `DesignSystem` — слабые (структурный интерфейс или `typeof import("../../assets/design_system.json")`; JSON-импорт в tsconfig.client включён `resolveJsonModule`).

### 4.5 `tests/client.presentation.test.ts`
- SnapshotBuffer: teleport/epoch/teleportSeq → сброс и snap (без lerp); contractVersion mismatch → throw; `held` ball привязан к владельцу; `dead` — без экстраполяции.
- LookAheadRig: фокус = 0.60/0.25/0.15; при `teleported` — snap; `fovKick ≤ 6°` при `chargeRatio ∈ [0,1]`.
- JuiceController: hitstop 40–90 мс `timeScale` в [min,max], `catchUpAllowed=false`; slowMo 0.35× 400–800 мс по `goal`; trauma +k·J_norm clamp 0..1, decay −1.8/с, амплитуда trauma²; trail active при `speed > 22` и `state !== dead/held`; squash в [0.10, 0.28] и decay 80 мс; tick snapshot не меняется.
- PolygonScene: smoke — создать с stub-canvas (`{ width: 800, height: 600, getContext: () => stub }`), `updateView` не падает; импорт `core/` отсутствует (проверка статически/через grep в тесте не обязательна — Техлид проверит).

## 5. Открытые вопросы (решить до/во время ревью)
1. **Stick/Slip формулы канона**: в `mutangol_mvp_controls_plan.md` §3.3 числовой пример STICK (`vt'=7.0, ω'=63.6`) согласуется с формулами `vt' = 0.6vt + 0.4Rω`, `ω' = 0.6vt/R + 0.4ω`, а не с записанными в документе `−0.4`. SLIP-пример `vt'=10.9` по записанной формуле не воспроизводится. **Решение Техлида**: реализовать формулы, дающие числовой пример STICK (приоритет — явные числа канона); SLIP — `vt' = vt - mu*(1+e)*|vn|*sign(vc)`, `ω' = ω + 3*mu*(1+e)*|vn|*sign(vc)/(2R)`; в тесте фиксировать STICK-пример; SLIP проверить направлением (sign) и границей сцепления `mu >= |vc|/(2.5*(1+e)*|vn|)`. Если Архитектор считает иначе — тест правится до Gate 2.
2. **PlaneCollider `d`** — решил сам: `dot(pos,n) = d` (земля n=(0,1,0), d=0 → y=0; сфера центром y=R).
3. **`H` в golden** — решил: `H = max(pos.y) - R` (прирост центра над стартовой высотой; аналитика 1.203 ≈ 1.205).
4. **Чтение `config/*.json` в `core/config`** — решил: `parseConfigBundle` без IO; тесты и Node-адаптер (может быть в `tools/` или в тесте через `fs`) собирают bundle; в `core/` `node:fs` не импортировать.

## 6. Приёмка (Gate 2)
`npm run lint:core` = 0; `npm run typecheck` = 0 (ядро+клиент); `npm test` — `tests/m03.golden.test.ts` (5) + `tests/configLoader.test.ts` + `tests/client.presentation.test.ts` + `tests/gate1.smoke.test.ts` (5) все зелёные; `_check_dup.py` bad:0; `manifest_ok True`.
После Gate 2 — обновить `HANDOFF.md` (статус Волны 2, следующий шаг — Волна 3 + тикет Roblox Arcade MVP), `/new`.
