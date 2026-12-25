# МУТАНГОЛ — Physics & Character Movement Report (3v3 arcade-sim, 60 Hz)

> **[DEPRECATED / ARCHIVE — DO NOT USE FOR CODE]**
> Исторический референс; канон — `config/physics.json`, `config/player.json`, `config/gameplay.json` и `mutangol_mvp_controls_plan.md` (§3). Противоречит канону: `I = 0.4·m·r²`, Магнус без нормировки, `a_roll = 0.7` (канон — 0.8 м/с²), капсула 0.30 (канон — 0.32 / триггер 0.35).

> Platform-independent numeric reference for player locomotion, collisions, dribbling, kicking, tackling, GK.
> Units: SI (m, s, m/s, m/s², rad/s or deg/s, kg, N, N·m, N·s). "60 Hz" = dt = 16.667 ms.
> Sources: Di Salvo et al. 2007 (JSS, EPL match analysis), Bangsbo et al. 2006 (JSS, elite soccer fitness), Reilly et al. 2000 (kinanthropometry of elite players), Hunter et al. 2005 (IJSPP, maximal sprint), Morin et al. 2010/2016 (acceleration mechanics), Nagano & Komura 2006 (SIH, kicking), Bull Andersen et al. 1999/2004 (ball impact, kicking kinematics), Bloomfield et al. 2007 (Biomechanics of kicking), Nunome et al. 2006 (kicking biomechanics), Lees & Nolan 1998 (soccer biomechanics), Sheppard & Young 2006 (change of direction), Daish et al. / Silva et al. (sprinting vs change of direction), Jovanovic et al. 2011 (GK dive kinematics), Knoop et al. 2013 (GK reaction), Dardouri et al. 2014 (sprint splits). Values are typical elite/amateur averages, rounded for design use.

---

## 1. Real-World Human Movement Data (soccer players)

### 1.1 Movement categories (Di Salvo et al. 2007, EPL; Bangsbo 2006; FIFA/FIFA-test; Reilly 2000)

| Category | Speed (m/s) | km/h | % time in match (EPL) | Notes |
|---|---|---|---|---|
| Walking (замедление/боевой шаг) | 0.0–1.4 (typical 1.2) | 0–5 | ~35% | recovery, positioning |
| Low-intensity jog | 1.4–2.4 (typ 2.0) | 5–9 | ~28% | nominal "move" state |
| Moderate run (cruising) | 2.4–4.0 (typ 3.2) | 9–14 | ~20% | base running speed out-of-possession |
| High-speed run | 4.0–5.5 (typ 4.8) | 14–20 | ~10–12% | tactical sprint |
| Sprint (max effort) | 5.5–8.5 (avg 7.0; elite wingers 8.5–9.3) | 20–34 | ~3–7% | 2–4 s bursts, 1–3 per min |
| Backpedal | 1.5–3.0 | 5–11 | — | defender facing ball; 2.0–2.8 m/s comfortable, 3.5 m/s max short |
| Strafing (lateral shuffle) | 1.5–3.0 | 5–11 | — | ~65–75% of forward max speed |
| Feint / direction change | — | — | — | 45° cut costs 30–50% speed; 90° cut costs 55–70% |

Match distance: 9.5–11.5 km; high-speed distance 0.6–1.0 km; sprint distance 200–350 m (~30–50 sprints).

### 1.2 Sprint profiles: 0–30 m splits (elite soccer players; typical data)

| Split | 10 m | 20 m | 30 m |
|---|---|---|---|
| Elite (fast) | 1.75–1.85 s | 3.05–3.15 s | 4.15–4.30 s |
| Pro average | 1.85–1.95 s | 3.20–3.35 s | 4.40–4.60 s |
| Amateur / U17 | 2.0–2.15 s | 3.45–3.65 s | 4.75–5.05 s |
| Top speed reached | at ~25–35 m (≈3.5–4.5 s) | | |
| Max speed (30 m fly) | 8.5–9.3 m/s (pro football), 9.5–10.5 m/s (elite sprinters 10.4–11.5) | | |

### 1.3 Acceleration, time to top speed (soccer players)

| Parameter | Typical value | Range | Source/Notes |
|---|---|---|---|
| Start acceleration (standing, first 2–3 m) | 5.5–7.0 m/s² | 4.5–8.5 | first step uses horizontal body lean (Hunter 2005: 7–9 m/s² 0–5 m; Morin 2010 ~5–7 m/s² over 0–20 m) |
| Average acceleration 0–30 m | 2.2–2.8 m/s² | 1.9–3.2 | Di Salvo / Dardouri |
| Instantaneous a at 90% v_max | 0.6–1.1 m/s² | | decelerating exponential |
| Time 0→5 m/s | 0.9–1.1 s | | ~1.0 s |
| Time 0→7 m/s | 1.8–2.2 s | | ~2.0 s |
| Time 0→90% v_max | 3.0–3.8 s | | fast players ~3.0 s |
| Model fit: v(t) = v_max·(1 − e^(−t/τ)) | τ ≈ 0.85–1.1 s (soccer) | τ_sprint 0.9 s | v_max 8.5–9.0 m/s → v(2 s)=7.6, v(3 s)=8.2 m/s |
| Deceleration in sprint (voluntary) | 5–6 m/s² | 4–8 | 1–1.5 s to stop from 7 m/s |
| Max braking (emergency, 180° cut) | 8–10 m/s² | | first cutting steps; hamstring injury risk >10 |
| Closed-skill 5-10-5 (pro agility) | 4.2–4.6 s | 4.0–5.0 | 3–4 direction changes @ ~8 m/s² decel |

### 1.4 Turning: radius & angular rate vs speed

Centripetal limit a_c = v²/R; max lateral acceleration in soccer cuts ≈ 5–8 m/s² (traction-limited to ~6–8 on good studded dry grass). Angular rate ω = a_c/v.

| Speed (m/s) | Max lateral a (m/s²) | Min radius R = v²/a_c (m) | ω = v/R (rad/s) | ω (deg/s) | Realism note |
|---|---|---|---|---|---|
| 1.5 | 6.0 | 0.38 | 4.0 | 229 | pivot-like; ~1 body length |
| 3.0 | 6.0 | 1.50 | 2.0 | 115 | tight cut |
| 4.5 | 6.0 | 3.38 | 1.33 | 76 | arc turn |
| 6.0 | 5.5 | 6.55 | 0.92 | 52 | moderate cut |
| 7.5 | 4.5 | 12.5 | 0.60 | 34 | gentle curve |
| 8.5 | 3.5 | 20.6 | 0.41 | 24 | nearly straight |
| 9.5 | 3.0 | 30.1 | 0.32 | 18 | max speed = wide arcs only |

(Time to change heading by 90° at a given speed is R·(π/2)/v; at 3 m/s: 0.79 s; at 7 m/s: 2.2 s.)

---

## 2. Game Locomotion Model (recommended)

### 2.1 Body: mass, inertia, COM

| Property | Value | Notes |
|---|---|---|
| Mass M | 75 kg (range 68–86) | Reilly: elite avg ~75 kg; GK 80–86 |
| Height | 1.80 m | capsule radius 0.30 m, half-height 0.90 m |
| COM height | 1.00 m | lowers ~0.1–0.15 m at sprint/lean |
| Moment of inertia (yaw) | I_yy ≈ 11 kg·m² | rigid-body approx (1/12·M·(0.35²+0.35²) ≈ 2; body≈cylinder r 0.2 → ~3; torso+limbs ≈ 10–12) |
| Foot grip friction µ_ground | 0.8–1.0 (dry grass, studs); 0.6 wet; 0.5 indoor | traction-limited a ≤ µg ≈ 8 m/s² |
| Body-to-body friction µ_bb | 0.35–0.5 (kit) | for shoulder duels |
| Restitution e_player | 0.05–0.15 (inelastic, padded) | soft collision |
| Restitution ball-ground e_bg | 0.55–0.65 | grass bounce |
| Restitution ball-player e_bp | 0.2–0.35 | leg/body |

### 2.2 Speed states (design table)

| State | v_max (m/s) | a_acc (m/s²) | a_dec (m/s²) | Turn ω_max (deg/s) | Strafe factor | Backpedal factor | Stamina drain (%/s) |
|---|---|---|---|---|---|---|---|
| Walk | 1.3 | 6.0 | 8.0 | 360 | 1.0 | 0.9 | 0 |
| Jog | 2.6 | 5.0 | 7.0 | 280 | 0.85 | 0.8 | 0.3 |
| Run | 4.6 | 4.2 | 6.0 | 170 | 0.75 | 0.55 | 1.2 |
| Sprint | 7.4 (max 8.2*) | 3.6 | 5.0 | 60 at 7.4 / 90 at 6.0 / 130 at 4.6 | 0.6 | 0.4 | 7.0 |
| Feint sprint (fatigued) | 6.2 | 3.0 | 6.0 | as above | | | |

*Instant accel caps a0 above; the effective acceleration at speed v is a0·(1−v/v_max_sprint) (exponential approach, τ = 1.37 s at sprint; see §8.3).
Acceleration model (consistent with §8.3): `a(v) = a0 · (1 − v/v_max)` with `a0 = 6.0 m/s²`, `v_max = 8.2 m/s` for sprint → τ = v_max/a0 = 1.37 s → 90% of v_max in 3.15 s, 0–30 m ≈ 4.6 s ✓ (soccer data 4.15–4.6 s). The table column `a_acc` is the *effective average* acceleration over the first second; the instant cap is a0 = 6.0. Same shape for other states (v_max_state lower → shorter τ).

Strafe/face-up: player moves at up to v_max·strafe_factor while facing a target point (e.g. ball); rotation toward facing target is blended (ω_face = 360–540 deg/s) independent of move direction; speed penalty applied multiplicatively. Backpedal: move opposite facing, v_max·backpedal_factor, and facing locked to ball/human target.

### 2.3 Velocity-based integrator (per 60 Hz tick)

```
dir_in  = normalize(input_world)                  // camera-relative, zero if no input
v_cap   = v_max_state * fatigue_factor * (strafe or backpedal factor if facing != move)
a0      = a_acc_state * fatigue_factor
// accel: torque towards target velocity, limited by traction & speed curve
dv      = (dir_in * v_cap - v) * K_steer            // K_steer = 1/0.15 s => reaches in ~0.15 s; or explicit:
v_target = dir_in * v_cap
a_vec  = clamp_len((v_target - v) * KP, 0, a0)         // KP = 8 /s, a0 = 6.0 m/s² (see §8.3)
// brake first if target speed < current (dot(v, dir_in) < 0):
if dot(dir_in, v) < 0: a_vec = clamp_len(-v_hat * a_dec, a_dec)
v     += a_vec * dt
v     -= v * C_ROLL * dt                          // ground drag, C_ROLL = 0.6 /s  (natural coast: 7→0 in ~4 s)
```
Simpler robust variant: semi-implicit Euler on `v` with `a = clamp_len(K_p*(v_target − v), a_max)` and `K_p = 8–10 /s`. Tune `TAU_ACCEL = 0.18 s` (walk/jog 0.12, sprint 0.35) if wanting distinct feels.

### 2.4 Turning (yaw rate limited by speed)

```
ω_max(v) = ω0 / (1 + (v / v_ref)^p)        // smooth slip-free limit; ω0 = 420 deg/s, v_ref = 3.2 m/s, p = 1.5
```
Gives: v=1.5→300°/s; 3→200°/s; 4.5→130°/s; 6→88°/s; 7.4→66°/s; 8.2→58°/s. Cap yaw change per tick: `Δθ ≤ ω_max(v)·dt` (7°/tick at 420°/s, 1.2°/tick at 70°/s). Also cap lateral acceleration: `a_lat ≤ a_lat_max = 6.5 m/s²` → R_min = v²/a_lat_max (4.6 m/s → 3.3 m; 7.4 m/s → 8.4 m). Allow "plant foot" burst: first 80 ms of a cut gets 1.5× ω_max (feint/agility). When v below 1.0 m/s, allow full 540°/s spin-in-place (with ball facing at 360°/s).

### 2.5 Sprint stamina

| Parameter | Value |
|---|---|
| Stamina pool | 100 pts |
| Drain at sprint | 7 pts/s (≈14 s full sprint to empty) |
| Drain run/jog/walk | 1.2 / 0.3 / 0 (regen 0.8/s) ; standing regen 2.5/s; walk 1.5/s |
| Fatigue factor | f = clamp(0.75 + 0.25·stamina/100, 0.75, 1.0) applied to v_max & a_acc |
| Exhausted lock | stamina < 10 → cannot enter sprint; v_max_sprint ×0.8 |
| GC (sprint cells) | optional: 3–5 burst tokens, refill 1 per 4 s at jog |

---

## 3. Player–Player Collisions

### 3.1 Collision shapes & detection
Capsule radius 0.30 m (shoulder reach 0.35 m for contact check), mass 75 kg. Broadphase: grid; narrowphase: capsule-capsule in XZ, contact normal n from A→B; record relative normal speed `v_n = dot(v_B − v_A, n)`.

### 3.2 Impulse-based resolution (shoulder-to-shoulder, body check)

| Quantity | Formula / value |
|---|---|
| Effective masses | m_A, m_B (75 vs 75 → ratio 1; heavy 85 vs light 65 → 1.31) |
| Impulse (no friction) | J = −(1+e)·v_n / (1/m_A + 1/m_B) |
| Resulting velocities | v_A' = v_A − (J/m_A)·n ; v_B' = v_B + (J/m_B)·n |
| e (player-player) | 0.1 (soft); 0.0 for "push" mode (shoulder), 0.15 for body check |
| Equal masses head-on (e=0) | velocities swap (A stops, B takes v) |
| Equal masses shoulder (30° glancing, v_B−v_A=4 m/s along n) | J = −0.5·4/(2/75) = −75 N·s → Δv each = 1.0 m/s |
| Max legal shove impulse | J ≤ J_cap = 250 N·s (Δv ≤ 3.3 m/s to a 75 kg opponent) |
| Shove via charge (hold push) | A applies F_push = 300–450 N while in contact ≤ 0.25 s → Δv_B = F·t/m ≈ 1.0–1.5 m/s over 0.25 s; A slows by same momentum (Δv_A = −(m_B/m_A)Δv_B) |
| Momentum conservation check | m_A·v_A + m_B·v_B = m_A·v_A' + m_B·v_B' (frictionless normal) |

### 3.3 Shielding & dribble resistance
- Shielding (A between ball and B): effective "hold" = A gains +40% push resistance (masse effective 75/0.6 = 125), B must exceed Δv of 2.5 m/s to displace; A's shield reduces A's turn rate by 35% and sprint by 50%.
- Role weights: weight/mass modifier w = m/75; impulse split inversely by mass: Δv_A = J/m_A, Δv_B = J/m_B.

### 3.4 Ground friction, stumble, recovery
- While in contact, relative tangential velocity damped: `v_t' = v_t·(1 − µ_bb·dt·k)` → µ_bb = 0.4, k=10 → tangential decel ≈ 4 m/s².
- External push reduces traction (foot grip): lateral push impulse J_lat > 60 N·s (Δv 0.8 m/s for 75 kg) starts "off-balance": player enters STUMBLE if J_lat > 120 N·s or v_lat > 1.8 m/s.
  - STUMBLE: duration T_st = clamp(0.25 + 0.12·v_lat, 0.25, 0.9) s; control authority 30% (a_acc ×0.3, ω_max ×0.3); cannot kick/shoot; ball lose chance 60% if in possession.
  - RECOVER: 0.35 s ramp back to full control; if hit again while STUMBLE, duration resets +0.2 s and knock-down (lying 1.2 s) at v_lat>3 m/s.
- Foot grip: µ_ground=0.85 → a_grip_max = 8.3 m/s²; if external force > a_grip_max·m the foot slides (skip-frame alternative: just cap recovery accel to a_grip_max).
- Collisions within team (bumping, jostling): same but e=0 and J_cap 100 N·s; AI avoids team collision.

---

## 4. Dribbling Physics

### 4.1 Ball physical constants

| Property | Value | Notes |
|---|---|---|
| Mass m_b | 0.43 kg (FIFA: 410–450 g) | |
| Radius r_b | 0.11 m | |
| Moment of inertia | I_b = 0.4·m_b·r² ≈ 2.08e−3 kg·m² | thin shell approximation |
| Rolling resistance | C_rr ≈ 0.02–0.04 (grass) → a_roll = C_rr·g ≈ 0.25 m/s² | |
| Air drag | k_d = 0.5·ρ·C_d·A ≈ 0.5·1.225·0.25·0.038 = 5.8e−3 kg/m (A=πr²); a_d = k_d·v²/m_b: 0.6 m/s² @7, 4.1 @16, 12.1 @28 m/s | For shots only; skip in near-field unless needed |
| Spin Magnus | F = 0.5·ρ·A·C_L·v², C_L≈0.2–0.35 with spin parameter S = r·ω/v | optional curve bias, clamp a≤5 m/s² |
| Restitution ground | 0.55–0.65; roll→bounce threshold v_y < 0.5 m/s | |
| Body collision restitution | 0.25 | |

### 4.2 Ball states: attached (close control) vs loose

| Dribble mode | Description | Distance ball→player | Touch distance d_touch(v_p) |
|---|---|---|---|
| ATTACHED (dribble state) | ball glued to a point d_ahead in front of feet, velocity follows player | 0.35–0.55 m ahead, lateral ±0.25 | d = 0.35 + 0.09·v_p (v in m/s) → 0.5 m @ 1.7 m/s (jog ~every 0.6 m touch), 0.85 m @ 6 m/s |

### 4.3 Touch model (knock-on)

Each "touch" (touch timer expires or ball enters touch cone):

| Mode | Input | Ball speed after touch v_b' | Touch interval Δt | Direction |
|---|---|---|---|---|
| Close dribble (ATTACHED) | no sprint | v_b' = v_p·1.0 (ball at feet, d=0.45 m) | continuous (attached) | player facing |
| Knock-on jog | sprint off | v_b' = v_p·1.15 + 0.5 | Δt = 0.28 s | facing ±4° |
| Knock-on sprint | sprint | v_b' = v_p·1.30 + 1.0 | Δt = 0.42 s (touch every ~3.2 m @ 7 m/s) | facing ±6°; d_touch 0.9–1.2 m |
| Heavy push (double tap) | charge 0.3–0.6 | v_b' = v_p + 2.0 .. 4.5 | follow-up reach delay 0.25 s | facing |
| Possession loss | loose ball traveling >8 m/s or angle >80° | not retained | | |

Loose ball friction: a_roll = 0.25 m/s² + drag; roll deceleration on grass typical 0.4–0.8 m/s² (use 0.5 m/s² flat). Ball coming to rest in ≈ v/0.5 s (7 m/s → ~14 s, too slow; use 0.6–0.8 m/s² for gameplay). Recommended: LOOSE_DECEL = 0.7 m/s² (grass, tuned), BOUNCE e=0.55.

### 4.4 Player running into a loose ball (foot collision)

When loose ball (relative speed) overlaps the player's "foot disk" (radius 0.35 m at 0.25 m ahead of feet, height < 0.5 m), it is a touch event (not physical collision):

- If relative speed low (|v_b − v_p·f| < 3 m/s): trap/control (ATTACHED, ball vel → v_p).
- Else: contact with foot (mass_eff 0.5 kg? use m_eff = 1.2 kg foot) → impulse:
  J = (1+e_foot)·m_b·m_eff/(m_b+m_eff)·v_rel_n ; e_foot=0.6; m_eff=1.2 → J = (1.6)(0.43·1.2/1.63)·v_rel = 0.506·v_rel N·s → Δv_b = J/m_b = 1.18·v_rel.
  So v_b' = v_b − 1.18·v_rel_n·n (ball rebounds 18% faster relative than elastic with light foot). Clamp v_b' ≤ 16 m/s.
- Direction: mostly along foot normal = facing direction with ±10° noise; for a crisp first touch, blend 60% to player facing.

Foot-ball contact velocity: player's foot in stride reaches ~1.4–1.6× body speed (leg swing); hitting a stationary ball at 5 m/s sprint → ball leaves ~6–8 m/s after a natural knock-on.

---

## 5. Kicking Mechanics

### 5.1 Leg swing & contact data (literature)

| Parameter | Instep kick (shot) | Inside kick (pass) | Source |
|---|---|---|---|
| Hip (thigh) angular velocity at impact | 700–1000 deg/s (12–17 rad/s); max before impact ~1100 | 500–800 | Bull Andersen; Nunome; Bloomfield |
| Knee angular velocity | 1000–1500 deg/s | 800–1200 | |
| Foot linear speed at impact | 18–26 m/s (elite max ~30–33 m/s: De Witt 2018) | 9–14 m/s | De Witt et al. 2018 (9.6–33 m/s foot speed), Kellis |
| Ball speed after full instep (stationary) | 25–32 m/s (elite ~28–30; max 36) | 12–18 m/s | |
| Contact time | 8–13 ms (8–11 typical) | 10–14 ms | |
| Effective striking mass (foot+shin, rigid) | 1.2–1.6 kg (instep, locked ankle) | 1.0–1.3 | |
| Ball/foot restitution | 0.6–0.8 (locked ankle, composite) | 0.6 | |
| Backswing duration (wind-up) | 0.25–0.45 s (instep full) | 0.15–0.25 s | |
| Forward swing to contact | 0.08–0.12 s | 0.06–0.10 s | |

### 5.2 Collision formula (derivation)

Effective mass m_e=1.4 kg, ball m_b=0.43 kg, restitution e=0.7 → speed ratio to foot speed: v_b = (1+e)·m_e/(m_e+m_b)·u_foot = 1.7·1.4/1.83·u = 1.30·u_foot. u_foot = 22 m/s → v_b ≈ 28.6 m/s ✓ consistent with data.

Impulse on ball: J = m_b·v_b = 0.43·28.6 = 12.3 N·s; contact time 10 ms → avg force 1.23 kN. (Peak force 3–5 kN.) Leg/whole body takes opposite momentum only — the foot/leg is returned by hip muscles, no whole-player recoil needed (unless flight/airborne kick: recoil Δv_player = m_b·v_b/M = 0.43·29/75 = 0.17 m/s, tiny; ignore).

### 5.3 Charge → foot speed → ball speed

Model: `u_foot = u0 + (u_max − u0) · charge^γ`, charge ∈ [0,1], γ = 1.25 for shot (sub-linear start, steep finish). Run-up: `u_foot_eff = u_foot + k_run · v_run`, where a running player transfers body/leg speed: k_run ≈ 0.55 (body speed adds to foot speed via run-up; at run-up 6 m/s adds ~3.3 m/s → +4.3 m/s ball). Cap v_ball at 34 m/s.

SHOT (instep): u0 = 8.0 m/s (light tap), u_max = 26.0 m/s (full power), k_run = 0.55, v_ball = 1.30·u_foot_eff. Accuracy/error: σ_angle = 2° + 6°·(1 − stability) − 3°·charge·skill; power error σ_v = 4%.

| Charge | u_foot (stationary) | v_ball stationary | v_ball @ run-up 4 m/s | v_ball @ run-up 7 m/s |
|---|---|---|---|---|
| 0.0 | 8.0 | 10.4 | 13.3 | 15.4 |
| 0.25 | 11.3 | 14.7 | 17.6 | 19.7 |
| 0.50 | 15.7 | 20.4 | 23.3 | 25.4 |
| 0.75 | 20.5 | 26.7 | 29.5 | 31.7 |
| 1.00 | 26.0 | 33.8→34 | 33.8→34 | 34 (cap) |

Wind-up time: t_wind(charge) = 0.15 + 0.30·charge s (0.15 s tap → 0.45 s full). Contact delay after release: 0.09 s (foot needs to arrive). While winding up, movement speed capped at 65% and turn rate −40%.

PASS (inside foot, ground): u0=6.5, u_max=16.0 m/s, γ=1.0, k_run=0.45, v_ball = 1.30·u_foot_eff, max pass speed 21 m/s. Lofted/lob: add elevation angle 15°–35°, v_plane = v/cos θ, v_y = v·tan θ. Backspin on pass adds roll resistance: decel 0.7 → 1.1 m/s².

Headеr: v_ball = 0.6·u_neck + 0.9·v_jump, typical 8–14 m/s; no charge.

### 5.4 Other kick events

| Event | Ball speed | Spin (ω) |
|---|---|---|
| Shot full instep | 25–34 m/s, launch angle 0–12° | 0–6 rad/s; topspin −10 (dips), side spin ±150 rad/s gives curve |
| Finesse (inside) | 18–24 m/s, angle +8–15° | side spin 150–250 rad/s (Magnus curve) |
| Chip/lob | 12–18 m/s, angle 35–50° | backspin 50–100 rad/s |
| Clearance (safety) | 22–28 m/s, angle 30–40° | |
| Dribble tap | 3–8 m/s, angle 0 | 0 |

---

## 6. Tackling & Sliding

### 6.1 Standing tackle (press + steal)

| Parameter | Value |
|---|---|
| Trigger range | 1.2 m from ball; cone ±50° facing |
| Wind-up (lunge) | 0.12 s; lunge forward 0.5 m (speed +1.5 m/s burst) |
| Success chance (skill check) | base 0.65; +0.10 if attacker speed <1.5 m/s; −0.15 if attacker sprinting; −0.2 if shielding; −0.15 per extra level of dribble skill |
| On success | ball becomes loose (impulse 2–4 m/s away from tackler) or possession swap; player faces ball |
| On fail (dodged) | FEINTED state: tackler stumble 0.45 s (a×0.3), turn restricted → attacker gains 0.6 m separation |
| Cooldown | 0.6 s; unpenalized back-to-back tackles |

### 6.2 Sliding tackle physics

| Parameter | Value | Notes |
|---|---|---|
| Entry speed | v_slide0 = v_player + 1.5..2.0 m/s burst (max 8.8 m/s) | slide goes in facing direction |
| Slide deceleration | a_slide = 4.0–4.5 m/s² (body friction on grass µ≈0.45–0.5) | v(t) = v0 − 4.2·t |
| Slide duration | T_slide = min(v0/4.2, 1.1 s); typical v0=6.5 → 1.55 s physics, but gameplay cut: 0.85–1.0 s (use 0.9 s) | distance ≈ v0²/(2a)=5.5 m @7 m/s |
| Slide height | 0.35 m (legs), 0.5 m body | hits legs of standing player |
| Distance (v0=7) | 5.8 m over 1.0 s (game: 4.5–5.5 m) | |
| Recovery | down-time 0.5 s (lying) + stand-up 0.35–0.45 s (get-up 6-frame anim) → total vulnerable ≈ 0.9 s after slide stop; can't move during; v=0; a_acc ramps 50%→100% in RECOVER 0.3 s | |
| Ball hit | if ball within 0.5 m of slide leg: ball impulse v_b = 1.15·v_slide (+ friction), or tackle-turn (hold: wins ball to feet if success) | |
| Against opponent | contact with standing/tackling player: impulse J = m_eff·|v_rel_n|, e=0.2; opponent Δv ≈ 0.8–1.2 m/s; opponent stumble if J>120 N·s | |

### 6.3 Foul thresholds (simplified)

| Condition | Foul? | Card |
|---|---|---|
| Slide hits ball first, then opponent (within 0.15 s) | No (clean) | — |
| Slide hits opponent's legs before ball (distance leg→ball > 0.35 m) | Foul | Yellow if no motive |
| Slide from behind at speed & no ball contact | Foul | Yellow (30%); Red if hyper-extending leg ("studs up" flag) |
| Slide contact speed > 7.5 m/s with no ball win | Foul + Yellow | |
| Slide makes opponent stumble while opponent has no ball | Foul only if within 1.5 m of play | — |
| Standing tackle: succeeds | No foul | — |
| Standing tackle from behind when opponent shields & ball not touched | Foul 25% | — |
| Free kick: ball placed 0.4 m from spot, players ≥9.15 m (or 2 m for arcade) | — | — |
| Advantage flag: play on if fouled team keeps possession | | |

Foul probability model for slide: P(foul) = clamp(0.05 + 0.25·(1 − d_leg_to_ball/0.8) + 0.15·(attacker_speed>5) + 0.2·(from_behind), 0, 0.9), then foul only if the game's "success roll" says leg contact precedes ball contact.

---

## 7. Goalkeeper

### 7.1 Reaction and dive parameters

| Parameter | Value | Source/Notes |
|---|---|---|
| Visual reaction time (simple) | 0.18–0.22 s | visual RT to ball flight |
| Overall save reaction (ball leaves foot → GK initiates) | 0.25–0.35 s (elite ~0.30) | Knoop 2013: ~0.23–0.30 s; includes anticipation |
| Decision latency (AI) | 90th percentile GK 0.22 s; average 0.30 s; poor 0.40 s | use 0.28 s default |
| Dive lateral speed | 5.5–7.0 m/s peak (step-dive), body COM; hand tip speed 8–10 m/s | Jovanovic: vertical jump 0.55–0.65 m, dive reach 1.8–2.0 m to hand |
| Dive reach (lateral) | 1.8–2.0 m from start (hand tip to nearest post if positioned 1 m off line) | goal width 7.32 m, half 3.66 m |
| Low dive reach | 2.0–2.2 m (full stretch, 0.9–1.1 s to full extension) | |
| High dive reach (top corner, 2.44 m) | 2.4–2.6 m vertical reach; 1.0–1.2 s to apex | |
| Dive duration | 0.6–0.9 s to full extension; recovery 0.5–0.8 s (top-level: get up 0.4 s) | |
| Hand/glove speed in dive | 8–11 m/s horizontal; ball contact window 0.08–0.12 s | |
| Position reaction shift | shuffle 3–4 m/s while set; 0.12 s set-step delay when changing direction | |
| Hand size (catch radius) | 0.25 m around glove point | |

### 7.2 Catch vs parry decision

| Condition | Outcome |
|---|---|
| Ball speed ≤ 18 m/s, within body oval (0.9 m wide, 1.9 m high), clean, not at fingertips | CATCH (hold; ball vel → GK vel; GK slows) |
| Ball speed > 22 m/s or near reach limit (within 0.3 m of max reach) | PARry (deflect: ball vel reflects about hand normal, e=0.35, speed ×0.55–0.7; random ±25°) |
| Ball speed 18–22 m/s | 50/50 → catch if toward body center, else parry; weak hand: parry |
| Fingertip save | ball vel ×0.7, direction deflected ±35° around goal-line, → corner |
| Punch (crosses, high ball) | ball impulse 6–9 N·s → clears 12–18 m |
| 1v1 smother | GK 3–4 m/s rush; contact ball vel ≤ 12 m/s → hold |
| Parry to safety | if parry'd ball would stay in front of goal (within 6 m at <6 m/s) → auto-redirect to corner (arcade) |

Ball–GK collision when ball flies into GK capsule: physical impulse if not caught: v_b' = v_b − (1+e)·v_n·n_b, e=0.3, plus GK Δv = m_b·Δv_b/M (negligible, 0.43·30·0.3/80 ≈ 0.05 m/s).

---

## 8. Simplified 60 Hz Implementation — Consolidated Numbers

### 8.1 Per-tick integrator (pseudocode)

```
// tick: dt = 1/60 = 0.016667 s ; 1 substep for player, 1–2 for ball at high speed
1. input → desired dir (world), stamina state
2. v_max = STATE[state].v_max * fatigue * facing_mod
   a0    = A0[state] * fatigue          // instant accel cap: 6.0 / 5.0 / 4.2 / 3.6 for walk/jog/run/sprint
   a_max = a0 * (1 - |v|/v_max_sprint)  // exponential approach to v_max_sprint
   v_new = v + clamp_len(Kp*(dir*v_max - v), 0, a_max)*dt      // Kp: 8 /s  (or TAU_ACCEL approach)
   if dot(dir, v)<0: v_new = v - v_hat*min(a_dec*dt, |v|)
   v_new *= (1 - C_ROLL*dt)                                    // C_ROLL=0.6/s
3. yaw: dθ = shortest_angle(yaw, target_yaw) ; dθ = clamp(dθ, -ω_max(v)*dt, +ω_max(v)*dt)
   ω_max(v) = 420/(1+(v/3.2)^1.5)  deg/s  [maybe ×1.5 for first 80 ms of cut]
4. position += v_new * dt
5. contacts: player-player impulse J=(1+e)*v_n/(1/mA+1/mB), e=0.1; clamp J ≤ 250 N·s
6. ball: loose → v -= v_hat*(0.7 + drag)*dt ; bounce e=0.55 at y=0
   touch check: |ball - foot| < 0.35 → touch model (§4.4)
   kick: v_b = 1.30*(u0 + (u_max-u0)*charge^1.25 + 0.55*v_run), clamp 34
```

### 8.2 Master number table (recommended defaults)

| # | Parameter | Symbol | Value | Range/Notes |
|---|---|---|---|---|
| 1 | Player mass | M | 75 kg | 65–86 |
| 2 | Collision radius | r | 0.30 m | capsule, shoulder reach 0.35 |
| 2b | Collision radius (плечо) | r_sh | 0.35 m | contact check |
| 3 | Yaw inertia | I_yy | 11 kg·m² | |
| 4 | Walk speed | v_w | 1.3 m/s | |
| 5 | Jog speed | v_j | 2.6 m/s | strafe 0.85, back 0.8 |
| 6 | Run speed | v_r | 4.6 m/s | strafe 0.75, back 0.55 |
| 7 | Sprint speed | v_s | 7.4 m/s | max 8.2 (fatigue 0.75–1.0) |
| 8 | Instant accel cap a0 (walk/jog/run/sprint) | a0 | 6.0 / 5.0 / 4.2 / 3.6 m/s² | curve: a(v)=a0·(1−v/v_max) |
| 8b | Avg accel 0–30 m / 0–90% time | | 2.8 m/s² / 3.15 s | τ=1.37 s |
| 9 | Decel (walk/jog/run/sprint) | a_d | 8 / 7 / 6 / 5.0 m/s² | emergency 8 |
| 10 | 0→90% sprint time | t90 | ≈ 3.2 s | τ≈1.4 s |
| 11 | Turn rate (1.5/3/4.6/6/7.4 m/s) | ω | 300/200/130/88/66 °/s | max 420 @ standstill |
| 12 | Lateral accel / min radius | a_lat | 6.5 m/s² ; R=3.3 m @4.6; 8.4 m @7.4 | v²/a_lat |
| 13 | Ground grip µ | µ | 0.85 | a_grip 8.3 m/s² |
| 14 | Body friction µ_bb / e | | 0.4 / 0.1 | |
| 15 | Shove impulse cap | J_cap | 250 N·s | Δv≤3.3 m/s @75kg |
| 16 | Push force (shoulder) | F | 350 N | ≤0.25 s → Δv 1.2 m/s |
| 17 | Stumble threshold | | J_lat>120 N·s or v_lat>1.8 m/s | T=0.25–0.9 s, control 30% |
| 18 | Ball mass / radius | m_b, r_b | 0.43 kg, 0.11 m | |
| 19 | Ball ground restitution / roll decel | e_bg, a_roll | 0.55 / 0.7 m/s² | grass tuned |
| 20 | Ball-body restitution | e_bp | 0.25 | foot e=0.6 |
| 21 | Dribble reach | d_touch | 0.35 + 0.09·v_p m | 0.45–0.95 m |
| 22 | Knock-on speed | v_b' | 1.15·v_p+0.5 (jog) / 1.30·v_p+1.0 (sprint) | Δt 0.28 / 0.42 s |
| 23 | Foot effective mass / restitution | m_e, e | 1.4 kg, 0.7 | 1.2–1.6 |
| 24 | Shot foot speed (charge 0→1) | u_foot | 8 → 26 m/s (^1.25) | +0.55·v_run |
| 25 | Shot ball speed | v_b | 1.30·u_foot, cap 34 m/s | 10.4–34 |
| 26 | Pass ball speed | v_b | 8.4–20.8 (u 6.5→16, ^1.0, k 0.45) | cap 21 |
| 27 | Wind-up time | t_wind | 0.15 + 0.30·charge s | +0.09 s contact delay |
| 28 | Contact time | t_c | 8–13 ms | impulse 12 N·s avg 1.2 kN |
| 29 | Standing tackle range/cone | | 1.2 m / ±50° | wind-up 0.12 s, lunge 0.5 m, cd 0.6 s |
| 30 | Slide entry speed | v_s0 | v+1.8, ≤8.8 m/s | |
| 31 | Slide decel / game duration | a_sl, T | 4.2 m/s², 0.9 s | distance 4.5–5.5 m @7 m/s |
| 32 | Slide recovery | T_rec | down 0.5 + up 0.4 = 0.9 s | control ramp 0.3 s |
| 33 | Foul: slide no ball, leg→ball >0.35 m | | foul | yellow 30% red if speed>7.5 no ball |
| 34 | GK reaction | t_react | 0.28 s (0.22–0.40) | |
| 35 | GK dive speed / reach | | 6–7 m/s; lateral 2.0 m, high 2.5 m | 0.6–0.9 s full ext. |
| 36 | GK catch limit / parry | | catch ≤18 m/s; parry >22 m/s | e=0.35, ×0.55–0.7 |
| 37 | GK recovery | | 0.5–0.8 s | shuffle 3.5 m/s |
| 38 | Stamina drain sprint/run/jog | | 7 / 1.2 / 0.3 %/s | regen 0.8–2.5 |
| 39 | Speed fatigue factor | f | 0.75 + 0.25·st/100 | no sprint if st<10 |
| 40 | Tick | dt | 16.667 ms | ball substep if v>20 m/s |

### 8.3 Derived check values (sanity)

- Sprint 0→7.4 m/s with a0=6.0, v_max=8.2, a(v)=a0·(1−v/v_max): τ = v_max/a0 = 1.37 s → 90% of 8.2 in 3.15 s, 7.4 m/s at t=τ·ln(8.2/0.8)=3.19 s ✓. 0–30 m ≈ 4.6 s ✓ (soccer data 4.15–4.6 s). Avg accel 0–30 m = 2.8 m/s² ✓. (Old `a0(1−(v/vmax)²)` variant gives 4.7 s — too slow; use the exponential form.)
- Turn 90° at 4.6 m/s: R=v²/a_lat=3.25 m, time = R·π/2/v = 1.11 s ✓ (real cut ~1 s).
- Slide @7 m/s: distance v²/(2a)=5.8 m (a=4.2); game-cut 0.9 s → ~4.6 m ✓.
- Ball 30 m/s: drag+roll negligible per tick; at 60 Hz moves 0.5 m/tick → use 2 substeps.
- Player collision at 4 m/s closing (e=0.1): J = 1.1·4/(2/75) = 165 N·s → Δv 2.2 m/s each ✓ (stumble if >120 → light stumble).

### 8.4 Tuning presets

| Preset | v_sprint | a0 | ω0 | Recovery | Feel |
|---|---|---|---|---|---|
| Arcade (fast) | 8.0 | 7.0 | 480 | 0.6 s stumble | snappy, forgiving |
| Arcade-sim (default) | 7.4–8.2 | 6.0 | 420 | 0.9 s | above tables |
| Simulation | 7.0–7.8 | 5.0 | 360 | 1.2 s | heavy inertia |

---

*End of report. All numbers are recommended defaults for 3v3 arcade-sim; fuse with playtest tuning but keep ratios: sprint ≈ 5.5–6× walk, accel ≈ 5× decel ratio 1.2, cut costs 50%+ speed, slide distance ≈ 4–5 m.*
