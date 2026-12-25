# МУТАНГОЛ — Ball Physics Reference (realistic numbers, arcade-sim 3v3)

> **[DEPRECATED / ARCHIVE — DO NOT USE FOR CODE]**
> Исторический референс; канон чисел и формул — `config/physics.json`, `config/surfaces.json`, `config/gameplay.json` и `mutangol_mvp_controls_plan.md` (§3). Противоречит канону: `I = 0.4·m·r²` (канон — полая сфера `I = (2/3)mR² = 0.00347`), `a_L = k·Cl·(ω × v)` без нормировки (канон — `normalize(ω) × normalize(v)` с `k_aero = 0.053`), `a_roll = 0.7` (канон — сухое трение 0.8 м/с²).

Status: research report for the game core (platform-independent). All values SI unless noted.
Confidence tags: **[M]** measured/literature, **[D]** derived from cited numbers, **[R]** recommended game value (literature-informed, simplified).

---

## 1. Ball (FIFA size 5) physical properties

| Property | Symbol | Value | Notes / source |
|---|---|---|---|
| Circumference | C | 0.685–0.695 m (FIFA) | **IFAB Law 2**: 68–70 cm → mean 0.69 m |
| Radius | R | **0.110 m** (D = 0.22 m) | R = C/2π = 0.1098 m **[M]** |
| Mass | m | 0.410–0.450 kg; **0.430 kg** nominal | IFAB: 410–450 g; Asai & Seo 2013 used 0.428–0.438 kg **[M]** |
| Inflation pressure | p | 0.6–1.1 bar gauge (0.8–1.0 typical) | IFAB **[M]** |
| Cross-section | A = πR² | 0.0380 m² | **[D]** |
| Moment of inertia (solid-sphere approx) | I = ⅔mR² | **3.47×10⁻³ kg·m²** | thin shell would be 5.2e-3; football is between → use 3.5–4.2e-3; **3.6e-3** recommended **[R]** |
| Sphere shell value | I = ⅔mR² | 3.47e-3 (m=0.43) | Goff & Carré 2009/2010 trajectory work uses ⅔mR² **[D]** |
| Air density (15 °C, 101.3 kPa) | ρ | **1.225 kg/m³** (1.20 at 20 °C, 1.29 at 0 °C) | Asai & Seo 2013 used ρ = 1.2; Asai 2020 used 1.2 **[M]** |
| Dynamic viscosity of air | μ | 1.81×10⁻⁵ Pa·s → ν = 1.48×10⁻⁵ m²/s | **[D]** |
| Gravity | g | 9.81 m/s² | |
| Terminal velocity (Cd≈0.18–0.2, supercritical) | v_t = √(2mg/(ρCdA)) | ≈ 31–33 m/s; subcritical (Cd 0.47) ≈ 20 m/s | **[D]** |

### 1.1 Reynolds number

Re = ρ·v·D/μ = v·D/ν  (D = 0.22 m, ν = 1.48e-5 m²/s) → Re ≈ 1.49×10⁴ · v[m/s]

| Speed v (m/s) | 5 | 10 | 15 | 20 | 25 | 30 | 35 |
|---|---|---|---|---|---|---|---|
| Re (×10⁵) | 0.74 | 1.49 | 2.23 | 2.98 | 3.72 | 4.47 | 5.21 |

### 1.2 Drag coefficient Cd vs speed — drag crisis

Subcritical (laminar BL, wide wake): **Cd ≈ 0.44–0.50** (Asai & Seo 2013: avg ≈ 0.47, Jabulani 0.44).
Supercritical (turbulent BL): **Cd ≈ 0.12–0.22**; Asai & Seo 2013: critical Re and Cd at trough: Roteiro 2.2e5 / 0.12, Teamgeist II 2.8e5 / 0.13, Jabulani 3.3e5 / 0.13, Tango 12 2.4e5 / 0.15; post-trough Cd ≈ 0.15–0.18. Smooth-sphere reference: crisis Re ≈ 3.5e5 (Achenbach 1972), Cd 0.47 → 0.10.
Critical speed: v_c = Re_c·ν/D ≈ Re_c/1.49e4 → **Re 2.2e5–3.3e5 ⇒ v_c ≈ 14.8–22 m/s** (ball-dependent; the "knuckle zone").

Kiratidis & Leinweber (arXiv:1710.02784, 2017/18) fit to wind-tunnel Cd(v) (Eq. 5):
Cd(v) = (a − b_min)/(1 + exp[(v − v_c)/v_s]) + b_min + (v − v_min)/(1 + exp[−(v − v_min)/v_s]) · (b_max − b_min)/(v_max − v_min)

| Ball | a | v_c (m/s) | v_s | b_min | b_max | v_min | v_max |
|---|---|---|---|---|---|---|---|
| Tango 12 | 0.5452 | 12.86 | 1.304 | 0.1657 | 0.1953 | 16.22 | 35.0 |
| Teamgeist | 0.4927 | 12.58 | 1.071 | 0.1440 | 0.1540 | 23.17 | 35.0 |
| Jabulani | 0.4839 | 18.69 | 1.377 | 0.1413 | 0.1780 | 23.29 | 35.0 |
| Brazuca | 0.4740 | 12.92 | 1.000 | 0.1657 | 0.2112 | 14.61 | 35.0 |

Spin raises drag: Cd(Re, Sp) = Cd(Re, 0) + b·Sp, b ≈ 0.514 rad⁻¹ for Teamgeist (Kiratidis; wind-tunnel data of Goff & Carré).

**Simplified Cd table [R]** (single generic ball, 20 °C):

| v (m/s) | 0–8 | 10 | 12 | 14 | 16 | 18 | 20 | 24 | 28 | 32 | 36 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Cd (no spin) | 0.47 | 0.46 | 0.42 | 0.33 | 0.26 | 0.22 | 0.20 | 0.185 | 0.18 | 0.18 | 0.19 |

Smooth alternative: logistic Cd(v) = 0.18 + (0.47 − 0.18)/(1 + exp((v − v_c)/v_s)), v_c = 15 m/s, v_s = 1.5 m/s (tunable "knuckle" zone). For arcade feel, a constant Cd = 0.25 is acceptable for passes; use the table for shots/lobs.
Knuckle/erratic: when 0.9·v_c < v < 1.1·v_c and Sp < 0.05, add small random lateral force (σ ≈ 0.5–1.0 N) — optional.

### 1.3 Magnus lift coefficient Cl vs spin ratio

Spin ratio (spin parameter): **Sp = R·ω / v** (equatorial speed / CM speed). Note: some papers use S = Rω/v with R = radius; others S = ωD/2v — identical.

| Source | Values |
|---|---|
| Kiratidis & Leinweber fit (Teamgeist, turbulent Re) | Cl = α·Sp^β, α = 1.15, β = 0.83 → Cl(0.06)=0.14 (empirical 0.15), Cl(0.19)=0.29, Cl(0.31)=0.33 **[M/D]** (power law: 0.09/0.17/0.30/0.42 at Sp 0.05/0.10/0.20/0.30) |
| Goff & Carré 2010 (trajectory, Teamgeist, Sp up to ~1.0) | Cl rises to a maximum ≈ 0.35–0.45 near Sp ≈ 0.4–0.5, then plateaus/slightly decreases for Sp > 0.6; depends on Re (larger at lower Re) **[M, graphical]** |
| Wind-tunnel typical | Cl ≈ 0.1–0.25 for Sp 0.1–0.3; max ≈ 0.3–0.35 **[M]** |
| Asai et al. 2020 (free-flight curve kick, v0 ≈ 19 m/s, ω0 ≈ 5.8 rev/s = 36.4 rad/s, Sp = 0.11·36.4/19 ≈ 0.21) | sideways force S ≈ 2 N at launch → ≈1 N after 1 s; side-force coeff Cs 0.27 → 0.24; lateral deflection > 0.7 m in 1 s **[M]** |
| Check: S = ½ρA v² Cs at v=19, Cs=0.27 → ½·1.2·0.038·361·0.27 = 2.2 N ✓ | |

**Recommended Cl(Sp) [R]** (Kiratidis: Cl = 1.15·Sp^0.83 in the turbulent regime; use the cap 0.42 beyond the maximum):

| Sp | 0.0 | 0.05 | 0.10 | 0.15 | 0.20 | 0.30 | 0.40 | 0.50 | 0.60 | 0.80 | 1.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Cl | 0 | 0.09 | 0.17 | 0.23 | 0.30 | 0.42 | 0.42 | 0.42 | 0.42 | 0.42 | 0.42 |

Compact form: Cl(Sp) = min(0.42, 1.15·Sp^0.83) (matches the fit points Cl(0.06)=0.14, Cl(0.19)=0.29, Cl(0.31)=0.33... note the power law itself gives 0.33 at 0.31 and 0.42 at ~0.41). For arcade: Cl = 0.42·Sp/(0.16+Sp) is within ~10 % for Sp ≤ 0.6.

Magnus acceleration check (m=0.43, ρ=1.2, A=0.038): a_L = ½ρA v² Cl / m = 0.0530·v²·Cl (m/s²).
v=25, Sp=0.2 → Cl=0.28 → a_L = 9.3 m/s² (≈ 0.95 g lateral — real curve shots bend several metres over 20 m); v=30, Cl=0.30 → 14.3 m/s².
Drag deceleration: a_D = 0.0530·v²·Cd → v=30, Cd=0.18 → 8.6 m/s² (≈ 0.88 g); v=10, Cd=0.46 → 2.4 m/s².

### 1.4 Spin decay

Aerodynamic torque on a spinning sphere: M = ½ ρ A R v² · C_M, with torque coefficient C_M ≈ 0.02–0.05 (friction drag on surface; typical sports-ball values; James & McPhee 2008 "spin decay of sports balls in flight" model as dω/dt = −k·ω·v or ω(t)=ω0·exp(−t/τ)).
Observed: football spin decays ~10–30 % over a 1–2 s flight → τ ≈ 3–8 s; typical spin loss ≈ **5–15 % per second** (slower than tennis ~4–8 %/s? tennis is faster). **[R]** dω/dt = −(ω/τ_ω)·(v/v_ref), τ_ω = 5 s, v_ref = 20 m/s (ω ∝ v → constant Sp; pure exponential alternative: ω *= exp(−dt/6)).
James, D. & McPhee, J. (2008) "The spin decay of sports balls in flight", Engineering of Sport 7 — spin decays roughly exponentially; soccer ball τ ≈ several seconds (tennis/baseball shorter) **[M, approx.]**.
Wind-tunnel measurement: at v = 30 m/s, ω = 100 rad/s: M = ½·1.2·0.038·0.11·900·C_M = 2.26·C_M → with C_M = 0.03, M = 0.068 N·m → dω/dt = M/I = 0.068/0.0036 = 19 rad/s² → 0.6 rad/s per 60 Hz step; relative decay 19/100 = 19 %/s. So k ≈ 0.19 /s at 30 m/s ⇒ C_M ≈ 0.03 is consistent with 15–20 %/s. Recommended: **dω/dt = −k_ω·ω·(v/20)**, k_ω = 0.15 s⁻¹ (≈ 10 %/s at v = 20 m/s). **[R]**

---

## 2. Ball flight model

State: position **r**, velocity **v**, angular velocity **ω** (spin axis unit **ŝ** = ω/|ω|).

F_drag = −½ ρ Cd(Re, Sp) A |v| **v**
F_magnus = ½ ρ Cl(Sp) A |v|² (**ŝ** × **v̂**)   ← direction: backspin (ŝ × v̂ up) gives lift; topspin gives downward force; sidespin curves in the (ŝ × v̂) direction.
F_g = m **g**

a = g + (F_drag + F_magnus)/m = **g** − (ρCdA/2m)|v|**v** + (ρClA/2m)|v|²(ŝ × v̂) = **g** − k·Cd·|v|·**v** + k·Cl·(ω × **v**), with k = ρA/(2m) = **0.0530 m⁻¹** (since |v|²(ŝ×v̂) = |v|(ω×v)/ω·... = (ω × v) and |ω × v| = ω|v| when ω ⟂ v; exact vector form F_L = ½ρA·Cl·(ω × v) when ω is the full angular-velocity vector and Cl is defined per unit Sp — for spin about an axis not perpendicular to v, scale Cl by the perpendicular component |ω_⊥|/ω).
dω/dt = −k_ω ω (v/20)  (or torque form with C_M)
ρA/(2m) = 1.2·0.0380/(2·0.43) = **0.0530 m⁻¹**.

Optional: wind → use v_rel = v − v_wind; buoyancy negligible (<0.2 %).

**Integration.** Semi-implicit (symplectic) Euler at fixed 60 Hz (dt = 1/60 s) is adequate for gameplay: error in drag ~O(dt) ≈ 0.5 % per step; RK4 or 2–4 substeps recommended for long shots/lobs (>25 m). Recommended: 2 substeps of 1/120 s semi-implicit Euler per frame (cost negligible) or velocity-Verlet with drag evaluated at mid-step. Stability: drag time constant τ_D = 2m/(ρCdA v) — at v = 35, Cd = 0.19: τ_D = 0.86/0.303 = 2.8 s ≫ dt ✓. If a substep is needed for collision detection, sweep the ball (sphere cast) between old and new positions.

Launch conditions — typical values (m/s; literature: pro instep shot 25–35 m/s ≈ 90–125 km/h, record ≈ 38–44 m/s; max instep ball/foot velocity ratio ≈ 1.2–1.3; foot speed 20–28 m/s):

| Kick | Speed (m/s) | Elevation (°) | Spin (rev/s) | ω (rad/s) | Sp at launch | Notes |
|---|---|---|---|---|---|---|
| Short pass (push, inside foot) | 8–14 | 0–8 (ground) | 0.5–1.5 (backspin) | 3–10 | 0.03–0.1 | roll-like, low spin |
| Driven pass / through-ball | 15–22 | 5–12 | 1–3 back | 6–20 | 0.05–0.12 | |
| Cross (driven, curled) | 20–26 | 15–25 | 3–6 side/back | 20–38 | 0.1–0.2 | sidespin 2–4 rev/s |
| Shot (instep, driven) | 24–34 | 5–15 | 2–6 (back/top mix) | 12–38 | 0.05–0.25 | pro avg ≈ 28 m/s |
| Curled shot / free kick | 20–30 | 12–22 | 4–9 side | 25–57 | 0.15–0.3 | Asai 2020: 19 m/s, 5.8 rev/s |
| Lob / chip | 14–20 | 30–45 | 3–8 back | 20–50 | 0.15–0.35 | steep, high backspin |
| Knuckleball | 25–30 | 8–15 | 0–0.5 | 0–3 | <0.02 | erratic, Cd in crisis zone |

Example: 25 m/s at 15° with 5 rev/s sidespin (ω = 31.4, Sp = 0.14, Cl ≈ 0.22, Cs≈0.22): lateral accel = 0.053·625·0.22 = 7.3 m/s²; time to travel 20 m ≈ 0.9 s → lateral deflection ≈ ½·7.3·0.81 ≈ 3 m. Realistic (bends 2–3 m).

---

## 3. Bounce on ground surfaces

Normal bounce: v_z' = −e_n·v_z; COR e_n = v_out/v_in = √(h_out/h_in). For a ball on a heavy fixed surface.

Literature anchors:
- FIFA Quality Programme ball test: drop from 2 m onto steel plate: COR **0.82–0.88 at 20 °C**, 0.79–0.88 at 5 °C (Wiart et al. 2011) **[M]** — that is the *ball* property on a rigid plate (impact speed 6.3 m/s).
- Mencke et al. 2020 (Am. J. Phys. 88, 934): soccer ball on **wet and dry grass: e_z ≈ 0.6**; wet grass glides (little friction, tangential restitution e_x ≈ 0.75, i.e. ball keeps sliding/rolling velocity); dry grass close to no-slip model (ball grips, spin exchange). **[M]**
- HKU "Science of Soccer" (Wesson): soccer ball on hard floor e ≈ 0.8.
- Football on concrete/wood (hard, rigid): COR ≈ 0.75–0.82 at low speed (≈ FIFA plate value minus small wood/concrete compliance). **[D]**
- Speed dependence: for inflated balls COR decreases with impact speed (viscoelastic + membrane) — typical drop of ~0.03–0.08 from 5 to 20 m/s; grass/turf decrease faster (energy absorbed by soil/turf deformation and blade friction). **[M, generic]**

Recommended COR tables [R] (football):

| Surface | e_n at v_z=5 m/s | 10 m/s | 15 m/s | 20 m/s | 25 m/s | model |
|---|---|---|---|---|---|---|
| Natural grass, dry, firm | 0.68 | 0.62 | 0.57 | 0.53 | 0.50 | e_n(v) = 0.68·(1 − 0.012·(v−5)) clipped 0.45 |
| Natural grass, wet/soft | 0.60 | 0.54 | 0.49 | 0.45 | 0.42 | (Mencke: ~0.6 at moderate speed) |
| Artificial turf (3G, rubber infill) | 0.75 | 0.70 | 0.66 | 0.62 | 0.59 | turf bounces ~5–15 % higher than grass |
| Dirt / hard-packed ground / gravel | 0.62 | 0.57 | 0.53 | 0.50 | 0.47 | intermediate |
| Concrete / asphalt | 0.80 | 0.78 | 0.76 | 0.74 | 0.72 | rigid |
| Wooden floor (indoor futsal parquet) | 0.80 | 0.78 | 0.75 | 0.72 | 0.70 | rigid, slightly damped |
| Steel plate (FIFA test) | 0.84 | 0.83 | 0.82 | 0.81 | 0.80 | rigid |
| Goalpost / crossbar (steel tube) | 0.75–0.80 | | | | | plus post vibration loss → 0.70 at 30 m/s |
| Arena side boards (wood/plexiglass/hoarding) | 0.65–0.75 | | | | | per-board e_n |
| Net (goal net) | 0.05–0.15 | | | | | mostly absorbs, ball drops |

Compact speed law: e_n(v) = e_5·(1 − c·(v − 5)), with c ≈ 0.012 s/m for grass/turf/dirt, c ≈ 0.004 for concrete/wood; clamp to [0.40, e_5]. Below v_z < 0.3 m/s: set e_n = 0 and let the ball roll (avoids micro-bounce jitter).

Friction / tangential response:
- Coulomb friction coefficient ball–surface: grass dry **μ ≈ 0.6–0.9** (blades, high grip); grass wet **μ ≈ 0.3–0.5** (lubricated, slides); artificial turf **μ ≈ 0.5–0.7**; dirt **μ ≈ 0.5–0.7**; concrete/asphalt **μ ≈ 0.4–0.6**; wood floor **μ ≈ 0.3–0.4**; steel plate **μ ≈ 0.2–0.3**. **[M/R, typical range]**
- Tangential restitution (used by Mencke et al. 2020, "flight and bounce of spinning sports balls", model: v_x' = e_x·v_x + (1+e_x)·R·ω_z etc.): wet grass e_x ≈ 0.75 (glide, v_x barely reduced, little spin exchange) → equivalently low friction; dry grass e_x ≈ 0.2–0.4 (close to no-slip, strong spin↔velocity exchange); wood/concrete e_x ≈ 0.3–0.5. In the Coulomb (sliding) model e_x is not independent: it follows from μ and whether the contact sticks.

Rolling resistance (rolling ball, v = 2–8 m/s): deceleration a_rr = μ_r·g with
| Surface | μ_r | a_rr (m/s²) | remark |
|---|---|---|---|
| Grass, dry (short) | 0.06–0.10 | 0.6–1.0 | turf/grass standards: ball decel 0.45–1.5 m/s² (Baker 1990, BS 7044) **[M]** |
| Grass, wet/long | 0.10–0.18 | 1.0–1.8 | |
| Artificial turf | 0.04–0.08 | 0.4–0.8 | rolls farther, faster |
| Dirt | 0.06–0.12 | 0.6–1.2 | |
| Concrete / wood floor | 0.01–0.02 | 0.1–0.2 | ball roll test ~6–10 m from 0.4–0.75 m/s change; nearly free |
Use a_rr as constant deceleration while rolling; when speed < 0.15 m/s stop.

---

## 4. Collisions with objects

General rigid-body collision (ball mass m, radius R, inertia I = ⅔mR²; object mass M, inertia I_o, contact normal **n** from object to ball, contact point offset **r_c** from ball center):

Contact point velocity: **u_p** = **v** + **ω** × **r_c** (ball), **u_o** = **V_o** + **Ω_o** × **r_oc** (object)
Relative normal velocity: u_n = (u_p − u_o)·**n**
Impulse normal (restitution e): J_n = −(1 + e)·u_n / [1/m + 1/M_eff + ((r_c × n) × r_c)·n / I ...] — for the ball against a body of effective mass M_eff along **n**: J_n = −(1 + e)·u_n / (1/m + 1/M_eff + R²/I · (1 − (r_c·n)²/R²)) → for contact through center (r_c ∥ n): J_n = −(1+e)·u_n/(1/m + 1/M_eff).
Tangential: relative tangential velocity **u_t** = (u_p − u_o) − u_n**n**; required impulse to stick: J_t,stick = −|u_t| / (1/m + 1/M_eff + R²/I) = −|u_t| / (1/m + 1/M_eff + 1.5/m) (since R²/I = 1.5/m for ⅔mR²; term for ball spin: |r_c × t|²/I = R²/I = 1.5/m for tangential t). Apply Coulomb clamp |J_t| ≤ μ·J_n: if |J_t,stick| ≤ μJ_n the contact **sticks** (ball rolls out, J_t = J_t,stick), else it **slides** with J_t = μ·J_n·(−**t̂**).
Update: **v** += J/m; **ω** += (r_c × J)/I; object: **V_o** −= J/M, **Ω_o** −= (r_oc × J)/I_o (or object fixed → infinite mass).
Combine e for two deformable bodies: e_eff = e_ball · e_object (ball COR on rigid plate ≈ 0.8; multiply by surface's e).

Table of interactions [R] (e = normal COR; μ = friction; M_eff = effective mass along normal):

| Interaction | e | μ | M_eff | Notes / source |
|---|---|---|---|---|
| Foot/leg — kick (instep, inside) | 0.46–0.68 (effective kick COR, Bull-Andersen et al. 1999; Dörge et al. 2002); use **0.55** | 0.5–0.7 (grip for spin) | foot ≈ 1.0 kg, shank ≈ 3–5 kg, whole leg ≈ 8–12 kg; **recommended M_eff = 4·m_ball ≈ 1.7 kg** (Lees & Nolan 1998 via real-world-physics) | v_ball' = (1+e)·M_eff/(M_eff+m)·v_foot → with M_eff = 4m, e = 0.55: v_ball = 1.24·v_foot (foot 20 m/s → 25 m/s ✓; max ratio ~1.2–1.3) |
| Foot — soft touch/dribble/pass (inside foot, low speed) | 0.5–0.7 | 0.6 | 1.5–2 kg | ball leaves at ~1.1–1.2× foot speed |
| Shin / calf / knee (block) | 0.55–0.65 | 0.5 | 2–4 kg | |
| Torso / chest / back / thigh | **0.5–0.6** | 0.5–0.7 | 8–20 kg (body part follows through) | chest trap: e ≈ 0.3–0.4 with "give" (damp) |
| Head (header) | **0.5–0.65** (effective, ball vs head form; Babbs 2001 uses effective body mass 24 ± 10 kg, min 3 kg for head alone) | 0.5 | 3–5 kg (snapping header), 20–24 kg (whole-body lean) | v_ball' = (1+e)·M/(M+m)·v_head − e·v_ball: e=0.6, M=4 kg, v_head=6 m/s, ball in 15 m/s toward head → out = 1.2·4/4.43·6 + 0.6·15 = 6.5+9 = 15.5 m/s; passive header (v_head 0): out ≈ 0.6·v_in |
| Goalkeeper hands — catch | **0.1–0.3** (soft hands, damping) | 0.6–0.8 (glove) | hands 1–2 kg, arms 3–4 kg | "catch" if relative speed < ~18 m/s and within reach: ball velocity → keeper; parry (punch/fist): e ≈ 0.4–0.5, M_eff ≈ 2 kg |
| Goalkeeper glove — parry / deflect | 0.4–0.5 | 0.7 | 1.5–2.5 kg | |
| Goalpost / crossbar (steel tube Ø 12 cm, heavy, anchored) | **0.70–0.80** at 15–25 m/s (ball's own COR on steel ≈ 0.82–0.88 at 6 m/s, drops at high speed) | 0.2–0.3 | ∞ (fixed) or M ≈ 30–60 kg tube with damping | v_n' = −e·v_n; tangential mostly unchanged (little spin exchange). Post can ring: small post vibration optional |
| Side boards / arena barrier (wood/plywood/glass, M ≈ 20–50 kg, e_board ≈ 0.6–0.7) | 0.65–0.75 | 0.3–0.5 | ∞ (recommended) | flat: v_n' = −e·v_n, v_t' = v_t (spin preserved unless slipping) |
| Plexiglass / acrylic barrier | 0.70–0.80 | 0.2–0.3 | ∞ | |
| Goal net | **0.05–0.15** | 0.5–0.8 | — | kill velocity: v' = −e·v_n with e 0.1, strong tangential drag; ball drops to ground quickly; net "catches" |
| Ground (see §3) | 0.5–0.85 | see §3 | ∞ | |
| Player–player (not ball) | 0.1–0.3 | 0.5 | | for completeness |

Kick formula summary: for foot velocity **u** (velocity of the striking surface at contact), contact normal **n**: v_n' = u_n·(1+e)·M/(M+m) − e·v_n (1-D); vector: **v'** = **v** − (1+e)·((**v**−**u**)·**n**)/(1 + m/M)·**n** + tangential friction impulse that spins the ball: spin from off-center kick **ω** = (r_c × J)/I, with r_c offset up to ~0.05–0.08 m below center for lifted shots and lateral offset ~0.04–0.06 m for curl → with J ≈ m·Δv ≈ 0.43·25 = 10.8 N·s, r = 0.05 → ω = 0.05·10.8·(1/0.0036) = 150 rad/s (24 rev/s) — real kicks give 20–60 rad/s, so effective lever/impulse is smaller (impulse ~ m·Δv is right: 0.43·25 = 10.75; real spin 5 rev/s = 31 rad/s requires r_eff ≈ 0.01 m or partial grip: use spin factor 0.2–0.4 of that formula). Recommended: curl spin ω_side = k_spin · (J/m) · offset/R with k_spin ≈ 0.3, offset up to 0.6R → ω up to 0.3·25·0.6/0.11 = 41 rad/s ✓.

---

## 5. Spin effects on bounce (tangential contact)

Notation: surface horizontal, normal **n** = up, tangential direction **t** = direction of ball horizontal motion, ω about axis perpendicular to motion: **backspin** ω_b > 0 (top of ball moves opposite to motion → Magnus lift), **topspin** < 0.

Contact point velocity: v_c = v_t − R·ω_b (backspin: v_c > v_t; topspin: v_c < v_t; pure rolling: v_c = 0, ω = v_t/R).
Impulse-based bounce (fixed ground): J_n = m(1+e_n)v_z; stick impulse J_t* = −(m·v_c)/(1 + mR²/I) = −m·v_c/2.5 (⅔mR²) → sticking needs μ ≥ |J_t*|/J_n = v_c/(2.5·(1+e_n)·v_z).
If slipping (μ < that): J_t = −μ·J_n·sign(v_c) → v_t' = v_t − μ(1+e_n)v_z·sign(v_c); ω_b' = ω_b + (R/I)·μ(1+e_n)v_z·sign(v_c) = ω_b + 3.0·μ(1+e_n)v_z/R·sign(v_c) (since R/(⅔mR²)·m = 3/(2R) = 13.6 1/m; e.g. μ=0.6, (1+e)v_z = 1.6·8 = 12.8 → Δω = 105 rad/s).
If sticking: J_t = −m·v_c/2.5. Then Δv_t = J_t/m = −0.4·v_c and the friction (acting at the bottom, opposite to v_c) applies a torque that reduces backspin: Δω_b = −(R/I)·|J_t| = −(1.5/(mR))·m|v_c|/2.5 = −0.6·|v_c|/R. With v_c = v_t − R·ω_b:
**Stick result**: v_t' = v_t − 0.4·v_c = 0.6·v_t + 0.4·R·ω_b;  ω_b' = ω_b − 0.6·v_c/R = 0.6·v_t/R + 0.4·ω_b. Check: v_t' − R·ω_b' = 0 ✓ (pure rolling leaves the bounce). Note J_t* = −m·v_c/2.5 where 2.5 = 1 + mR²/I (= 1 + 1.5 for ⅔mR²).
**Slip**: v_t' = v_t − μ(1+e_n)v_z·s; ω_b' = ω_b + 0.6·(v_t/R − ω_b)·s·(fraction) → exact: Δω_b = 3μ(1+e_n)v_z/(2R)·s, s = sign(v_t − Rω_b). Slip condition: μ(1+e_n)v_z < (v_t − Rω_b)/2.5 → μ < v_c/(2.5(1+e_n)v_z).

Worked examples (v_t = 8 m/s, v_z = 6 m/s downward, e_n = 0.6, dry grass μ = 0.6; R = 0.11; (1+e)v_z = 9.6; μ(1+e)v_z = 5.76):
- **Backspin** ω_b = 50 rad/s (Rω = 5.5 m/s): v_c = 2.5; stick threshold μ* = 2.5/(2.5·9.6) = 0.104 → μ = 0.6 > μ* → sticks: v_t' = 0.6·8 + 0.4·5.5 = 7.0 m/s (slower forward, ball "sits up"/holds), ω_b' = 0.6·8/0.11 + 0.4·50 = 43.6+20 = 63.6 rad/s (backspin increases → ball floats up on next hops, eventually reverses); bounce angle atan(v_z'/v_t') = atan(3.6/7.0) = 27° (vs 24° no-spin).
- **Backspin on wet grass** μ = 0.3: μ* = 0.104 < 0.3 → still sticks (v_t' = 7.0). Strong backspin ω_b = 120 (Rω = 13.2): v_c = −5.2 (contact slides backward) → slips: J_t = +5.76·... v_t' = 8 + 0.3·9.6 = 10.9 m/s — the ball **accelerates forward** (backspin grabs and kicks it on), ω_b' = 120 − 3·0.3·9.6/(2·0.11) = 120 − 39 = 81 rad/s.
- **Topspin** ω_b = −60 rad/s (Rω = −6.6): v_c = 14.6; μ* = 0.61 → with μ = 0.6 borderline slip: v_t' = 8 − 5.76 = 2.2 m/s, ω_b' = −60 + 3·0.6·9.6/(0.22) = −60 + 78.5 = +18.5 rad/s (topspin killed/reversed to slight backspin after the bounce); ball bounces low and forward-short: angle atan(3.6/2.2) = 59°. On turf/concrete (μ=0.5, stick): v_t' = 0.6·8 + 0.4·(−6.6) = 2.16 m/s, ω_b' = 0.6·8/0.11 + 0.4·(−60) = 43.6 − 24 = 19.6 → after one bounce nearly rolling.
- Pure rolling into bounce: ω_b = v_t/R: v_t' = v_t, spin unchanged (rolling preserved; with e<1 the ball re-bounces in a "superball" rolling state — actually after bounce the contact velocity v_c = v_t − Rω = 0 so no tangential impulse → rolling continues with same v_t).
- High backspin + low speed: STICK v_t' = 0.6v_t + 0.4Rω_b < 0 requires Rω_b < −1.5·v_t (ω_b < 0 in the b = n×t̂ convention); with strong backspin (ω_b > 0 → v_c < 0 → s = −1) SLIP instead sends the ball FORWARD: v_t' = v_t + mu(1+e)|v_n| ("under-spin hop", §3.3). [H7 fix]

Summary rules of thumb: topspin → lower bounce, less horizontal speed, steeper exit angle, spin reduced/reversed; backspin → higher/flatter bounce, retains or gains horizontal speed (or reverses at high spin), spin persists (float). Wet/soft surface = low μ = more sliding = less spin coupling; dry grass/turf = high μ = grip = stronger coupling.

---

## 6. Recommended simplified model for 60 Hz game

Timestep dt = 1/60 s; do 2 physics substeps (1/120 s) for the ball (semi-implicit Euler). Ball: m = 0.43, R = 0.11, I = ⅔mR² = 3.47e-3 (or 3.6e-3), ρ = 1.2, g = 9.81, k_aero = ρA/(2m) = 0.0530.

### 6.1 Ground types

| Surface | e_n(5 m/s) | speed coeff c (1/m·s) | μ (friction) | μ_r (rolling) | a_roll (m/s²) | use |
|---|---|---|---|---|---|---|
| Grass dry | 0.68 | 0.012 | 0.70 | 0.08 | 0.8 | outdoor default |
| Grass wet | 0.60 | 0.012 | 0.35 | 0.13 | 1.3 | rain |
| Artificial turf | 0.75 | 0.012 | 0.60 | 0.06 | 0.6 | faster, higher bounce |
| Dirt / hard ground | 0.62 | 0.012 | 0.60 | 0.09 | 0.9 | street / wasteland |
| Concrete | 0.80 | 0.004 | 0.50 | 0.015 | 0.15 | |
| Wooden floor (futsal) | 0.80 | 0.004 | 0.35 | 0.015 | 0.15 | indoor |
| Steel (plate/post) | 0.84 | 0.004 | 0.25 | — | — | goal frame |

e_n(v) = clamp(e5·(1 − c·(v − 5)), 0.40, e5); if v_z < 0.3 → e_n = 0 (ball settles into rolling).

### 6.2 Interaction types (e, μ, M_eff)

| Interaction | e | μ | M_eff (kg) | Extra |
|---|---|---|---|---|
| Kick — instep shot | 0.55 | 0.6 | 1.7 (= 4m) | spin: ω = k_spin·(J/m)·offset/R, k_spin = 0.3; offset up to 0.6R |
| Kick — pass / dribble (inside) | 0.60 | 0.7 | 1.7 | low spin |
| Kick — lob (under ball) | 0.55 | 0.6 | 1.7 | offset 0.5–0.6R below center → backspin 30–50 rad/s |
| Block — leg/shin | 0.60 | 0.5 | 3.0 | |
| Body — torso/chest | 0.55 | 0.6 | 12 | chest control (damp): e → 0.35 |
| Head — header | 0.60 | 0.5 | 4.0 (snap) / 20 (lean-in) | active: add v_head along normal (3–8 m/s) |
| GK hands — catch | 0.15 | 0.7 | 2.0 | if |v_rel| < 18 m/s → ball held; else parry e 0.45 |
| GK glove — parry/punch | 0.45 | 0.7 | 2.0 | |
| Goalpost / crossbar | 0.75 | 0.25 | ∞ | |
| Side boards (wood/hoarding) | 0.70 | 0.4 | ∞ | |
| Plexiglass barrier | 0.75 | 0.25 | ∞ | |
| Goal net | 0.10 | 0.7 | ∞ | plus tangential damping ×0.3 per hit |
| Ground | table 6.1 | table 6.1 | ∞ | tangential model §5 |

### 6.3 Per-step algorithm (ball)
1. Aerodynamics (per substep): compute v = |v|, Re, Sp = R·ω/v; Cd from table (interp) + 0.5·Sp; Cl = min(0.42, 1.15·Sp^0.83); **a = g − k·Cd·|v|·v + k·Cl·(ω × v)**; v += a·dt; ω *= (1 − 0.15·(|v|/20)·dt) (decay).
2. r += v·dt (sweep-test against planes/spheres/capsules: ground y = R, posts (capsule radius 0.06 + R), boards, players as capsules/boxes).
3. On contact with plane normal n (from surface toward ball):
   - v_n = v·n; if v_n < 0: v_n' = −e·v_n; tangential: t = v − v_n n; contact slip velocity v_c = |t| − R·ω_b (ω_b = spin about axis b = n × t̂, positive = backspin); if μ·(1+e)·|v_n| ≥ |v_c|/2.5 → stick: t' = t·(1 − 0.4) + 0.4·R·ω_b·t̂... (use formulas in §5: v_t' = 0.6v_t + 0.4Rω_b, ω_b' = 0.6v_t/R + 0.4ω_b); else slip: v_t' = v_t − μ(1+e)|v_n|·sign(v_c), ω_b' = ω_b + 3μ(1+e)|v_n|·sign(v_c)/(2R). Set v = t' + v_n' n.
   - ground contact: position.y = R; add rolling resistance when in rolling state (|v_c| < 0.05·|t| and v_n ≈ 0): a_rr = μ_r·g opposing v; stop if |v| < 0.15.
4. Object collision (capsule/box/sphere): J_n = −(1+e)(v_rel·n)/(1/m + 1/M_eff) (ignore ball rotation lever for normal); apply Coulomb tangential with μ; update ω from r_c × J / I.

Performance: ~30 flops/ball/substep — trivial for 60 Hz.

---

## Sources
- IFAB Laws of the Game, Law 2 (The Ball): circumference 68–70 cm, mass 410–450 g, pressure 0.6–1.1 atm.
- Asai, T., Seo, K. (2013) "Aerodynamic drag of modern soccer balls", SpringerPlus 2:171, doi:10.1186/2193-1801-2-171 (PMC3657093).
- Asai, T. et al. (2020) "Measurements of the Flight Trajectory of a Spinning Soccer Ball and the Magnus Force Acting on It", Proceedings 49(1):88, doi:10.3390/proceedings2020049088.
- Kiratidis, A. L., Leinweber, D. B. (2017/2018) "An Aerodynamic Analysis of Recent FIFA World Cup Balls", arXiv:1710.02784 (Cd(v) fit Table 1; Cl = 1.15·Sp^0.83; Cd = Cd0 + b·Sp).
- Goff, J. E., Carré, M. J. (2009) "Trajectory analysis of a soccer ball", Am. J. Phys. 77, 1020; (2010) "Soccer ball lift coefficients via trajectory analysis", Eur. J. Phys. 31, 775.
- Bush, J. W. M. (2013) "The aerodynamics of the beautiful game", in Sports Physics.
- Achenbach, E. (1972) J. Fluid Mech. 54, 565 (sphere drag crisis Re ≈ 3.5e5).
- Mencke, J. E., Salewski, M., Trinhammer, O. L., Adler, A. T. (2020) "Flight and bounce of spinning sports balls", Am. J. Phys. 88, 934, doi:10.1119/10.0001659 (soccer ball on wet/dry grass e_z ≈ 0.6; e_x ≈ 0.75 wet; impulse-momentum bounce model).
- Wiart, N., Kelley, J., James, D., Allen, T. (2011) "Effect of temperature on the dynamic properties of soccer balls", Proc. IMechE Part P 225(4), 189–198 (FIFA COR 0.82–0.88 @20 °C; 0.79–0.88 @5 °C, 2 m drop).
- Bull-Andersen, T., Dörge, H. C., Thomsen, F. (1999) "Collisions in soccer kicking", Sports Eng. 2, 121–125; Dörge et al. (2002) J. Sports Sci. 20, 293–299 (kick e ≈ 0.46–0.68); Lees, A., Nolan, L. (1998) "The biomechanics of soccer: a review", J. Sports Sci. 16, 211–234.
- Babbs, C. F. (2001) "Biomechanics of heading a soccer ball", TheScientificWorld 1, 281–322 (effective mass 24 ± 10 kg).
- Cross, R. (1999) "The bounce of a ball", Am. J. Phys. 67, 222; Cross, R. (2002) "Grip-slip behavior of a bouncing ball", Am. J. Phys. 70, 1093.
- James, D. M., McPhee, J. (2008) "The spin decay of sports balls in flight", Engineering of Sport 7.
- Baker, S. W. (1990) "Standards for the playing quality of artificial turf", ASTM STP 1073 (ball deceleration 0.45–1.5 m/s²).
- Wesson, J. (2002) "The Science of Soccer", IOP (soccer ball on hard floor e ≈ 0.8).
