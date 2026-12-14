# Aerodynamics, cloth and rigging: the maths behind `templates/engine/`

This is the reference for steps 4 and 7 of SKILL.md. It describes what the engine actually does, so
you can tune it or extend it without guessing. All quantities are SI. The frame is Y-up, +Z bow, +X
starboard.

## 1. Wind field (`wind.js`)

$$\mathbf W(\mathbf x,t)=e(t)\,\mathbf W_0+\mathbf W_{\text{turb}}(\mathbf x-\mathbf W_0t)+\sum_k \mathbf W_{\text{front},k}(\mathbf x,t)+\mathbf W_{\text{blower}}(\mathbf x)$$

- **Mean wind.** $\mathbf W_0 = -s\,(\sin\theta, 0, \cos\theta)$, where $\theta$ is the direction the wind blows *from*
  (0° = from the bow, 90° = from starboard) and $s$ is its speed (0–35 m/s).
- **Gust envelope.** $e(t)$ is $1 + g\,(0.22\sin 0.61t + 0.16\sin(1.37t+1.3) + 0.09\sin(3.1t+0.4))$,
  which gives slow lulls and puffs.
- **Frozen turbulence.** Three value-noise channels with eddy size 26 m are advected with the mean
  wind (Taylor's hypothesis), so gust patches visibly travel across the ship. Their amplitude is
  $g\,s\,(0.55, 0.28, 0.55)$.
- **Gust fronts.** `burst()` launches a Gaussian slab of width 9 m that travels downwind at 1.1 s
  with amplitude 0.9 s.
- **Air blower.** A cone along the pointer ray with radius $r = 4.5 + 0.12\,d$ and a Gaussian
  cross-section, falling off as $(r_0/r)^2$ and capped at the blower speed (26 m/s).
- **Determinism.** The field is driven by simulation time only, never wall-clock time.

## 2. Apparent wind at a cloth particle (`ship.js`)

$$\mathbf V_{\text{app}} = R^{-1}\big(\mathbf W(\mathbf x_w) - (\mathbf v + \boldsymbol\omega \times \mathbf r)\big) - \dot{\mathbf x}_{\text{cloth}}$$

The hull terms are removed in `windAt`. The cloth's own velocity is removed per cell inside
`computeAero`, so a sail that is already flapping downwind feels less air.

## 3. Lift and drag per cell (`membrane.js`)

For each grid cell, take its area $A$ (scaled by the mask coverage), its unit normal $\hat n$, and
the mean apparent wind $\mathbf V$ over its four corners. Then:

- $\alpha = \arcsin|\hat n\cdot\hat V|$ is the incidence of the flow on the cell.
- $\hat n_f = \hat n\,\mathrm{sign}(\hat n\cdot\hat V)$ is the normal on the downwind side.
- $\hat L = \text{normalize}(\hat n_f - (\hat n_f\cdot\hat V)\hat V)$ and $\hat D = \hat V$.
- $q = \tfrac12\rho|\mathbf V|^2A$, with $\rho = 1.12$ kg/m³ for hot desert air.
- $C_L(\alpha) = 1.25\sin 2\alpha$, softened by 25% past 24° to approximate stall.
- $C_D(\alpha) = 0.05 + 1.25\sin^2\alpha$.
- Luff flutter: $F_{\text{luff}} = q\,f\,e^{-(\alpha/0.14)^2}\sin\!\big(t(6+0.9|V|) - 1.3i - 0.4j\big)$ along $\hat n$.
  This is a wave that travels from the luff (i = 0) to the leech. Pennants use $f = 1.2$, sails 0.35.
- $\mathbf F = qC_L\hat L + qC_D\hat D + F_{\text{luff}}\hat n$, split equally over the cell's four
  corners.
- The torque about the centre of mass, $\boldsymbol\tau = \sum(\mathbf r_c - \mathbf r_{\text{CoM}})\times\mathbf F_c$,
  goes to the hull.

Telemetry for each membrane includes lift, drag, the lift and drag vectors, the centre of effort
(the force-weighted centroid), the area-weighted normal, and billow (the largest particle distance
from rest).

## 3b. Sail-to-sail wind shading (`ship.js`)

The wind shadow is computed after every particle's air is sampled and before aerodynamics. Let
$\hat w$ be the apparent wind at the CoM. Each sail $j$, with centroid $c_j$, unit normal $n_j$ and
area $A_j$, casts a wake onto particle $p$ of any other membrane:

- $a = (p - c_j)\cdot\hat w$ is the distance downwind. Only $a > 0.5$ m counts.
- $\ell^2 = |p - c_j|^2 - a^2$ is the squared lateral offset from the wake axis.
- $r_j = 0.55\sqrt{A_j}$ is the source sail's characteristic radius.
- $R = r_j(1 + 0.25\,a/r_j)$ is the wake radius, which widens downstream.
- $b_j = 0.1 + 0.55\,|n_j\cdot\hat w|$ is the wake strength; a face-on sail blocks the most.
- $f = \sum_j b_j\,e^{-\ell^2/R^2}\,e^{-a/(4r_j)}$.

The particle's air is scaled by $1 - \min(0.75, f)$. Cost is about $O(N_{\text{particles}} \cdot N_{\text{sails}})$, roughly 0.2 ms per step.

## 4. Cloth integration (`membrane.js`)

- **Integrator.** Verlet with damping 0.985, 4 substeps × 4 Gauss-Seidel iterations per 60 Hz frame.
- **Constraints.**
  - Structural links (stiffness 0.9).
  - Shear diagonals (0.54).
  - Bend links that skip one particle (0.12, pennants 0.05). These are stored last and solved
    only on the first iteration of each substep.
  - Inverse masses are precomputed (0 for pinned particles), and the solver uses
    `Math.sqrt(x*x + y*y + z*z)`, never `Math.hypot`. Together these cut the cloth cost from
    about 4.2 to 2.2 ms per step for 900 particles.
  - Every rest length is multiplied by `slack` (1.02–1.035), so the cloth is a little bigger than
    its frame and can belly out.
- **Shape retention.** After integration each particle is pulled toward its rest pose by
  $k_{\text{anchor}}\cdot(1 - 10^{-3/\text{substeps}})$, which keeps the anchor feel the same at any
  substep count.
  - `k = 1` pins the particle to its spar.
  - 0.4–0.6 is a batten or rib.
  - Below 0.02 is free canvas.
  - Wing leading edges are graded from 1 at the root to `flex` at the tip.
- **Gravity.** Rotated into the local frame every frame. Sails use 3 m/s² of the visual mass and
  pennants use 7.
- **Safety.** A non-finite particle is reset to its rest pose and counted in `clothNaN`.
- **Mask coverage.** Each cell's coverage is a 4×4 sub-sample of the mask. Cells with zero
  coverage are dropped from the mesh; partly covered cells are kept and the alpha-tested texture
  cuts the true outline.

## 4b. Sail translucency (`kit.translucent`)

A thin-sheet transmission term is injected after `lights_fragment_end`. For each directional light:

$$L_{\text{trans}} = \text{albedo}\cdot C_{\text{light}}\cdot b\,(0.55 + 0.45b)\cdot t, \qquad b = \max(0, -\hat n\cdot\hat l)$$

$\hat n$ is the face normal flipped toward the viewer, and $t$ is the translucency (0.45 by default).
Indirect diffuse is also lifted by $1 + 0.35t$. Darker texels (battens, stencils, patches,
double-layer seams) transmit less, so they read as shadows inside a backlit sail. Shadows are not
applied to the transmitted term.

## 5. Hull response (`hullbody.js`)

The hull is a hovering rigid body held on station by spring-dampers. Translation is integrated in
the world frame; attitude uses small angles (pitch x, yaw y, roll z) in the body frame:

$$m\ddot{\mathbf p} = \mathbf F - k_p\mathbf p - c_p\dot{\mathbf p}, \qquad I_a\ddot\theta_a = \tau_a - k_a\theta_a - c_a\dot\theta_a$$

**Calibration** comes from the ship itself, not from hand-tuning. With the reference force
$F_{\text{ref}} = \tfrac12\rho\,(15\,\text{m/s})^2 A_{\text{sail}}\cdot 0.9$, the centre-of-effort
height $h$ and the hull length $L$:

- Roll spring: $k_{\text{roll}} = F_{\text{ref}}\,h / 0.13$ rad.
- Pitch spring: $k_{\text{pitch}} = F_{\text{ref}}\,L/4 / 0.07$.
- Yaw spring: $k_{\text{yaw}} = F_{\text{ref}}\,L/4 / 0.1$.
- Translation spring: $k_p = F_{\text{ref}}/1.4$ m.
- Inertia comes from a 4.2 s rotational period and mass from a 5.5 s translational period.
- Damping ratio $\zeta$ is 0.22.

The result is a 7–15° heel at 15 m/s on every ship, with a slow, heavy sway. Override any of these
per ship with `calibration: { heelRad, drift, periodRot, ... }`.

## 6. Rigging (`kit.js`)

- **Ropes** run between local points or membrane particles. When the anchors are pulled farther
  apart than the rest length, the rope is drawn straight and taut; when they are closer, it sags
  as a parabola with depth $\tfrac12\sqrt{L_0^2 - L^2}$. Rope tension is reported in telemetry.
- **Spars that ride on cloth** (battens, ribs, wing leading edges) are instanced cylinders whose
  segments are rebuilt each frame from the particles they follow, so they bend with the cloth.
- **Ratlines** are two shrouds plus rungs. **Lantern strings** are a rope plus emissive bulbs.

## 7. Airflow visualisation (`flow.js`)

About 1,500 particles are sampled from the same `WindField`. Near each hull ellipsoid the inward
normal component of their velocity is removed and they speed up by as much as 35% (attached flow
around the body). Near each sail, the component along the sail normal is removed (the flow turns
along the sail) and they slow by as much as 45% in the lee. Particles respawn on the upwind faces of
a 110 × 46 × 110 m box. Trails are 9 points sampled every 3 ticks, fade along their length, and are
coloured from sand to cyan-white with speed.

## Appendices added in round 3

**Cloth texture and tearing.** `sailCloth` is a 512² canvas per sail. Tearing draws a charred, frayed
band inside the mask edge using a two-pass chamfer distance transform (`R = 6` texels): it is O(wh),
not the O(R²wh) of a per-texel neighbourhood scan, which matters at load time. Bolt ropes are
`sparsOn` lines on the membrane's own edge particles (i and j indices), so they follow the cloth
exactly and cost one instanced mesh per sail.

**Contact shadows.** Screen-space, marching the GTAO depth buffer: for each pixel, step 14 times along
the sun direction in view space between `bias + 0.02·|z|` and 0.7 m, project each sample, and record
the first sample whose stored depth is in front of it by 0.01–0.35 m. Darkening is scaled by
`smoothstep(0.08, 0.35, N·L)` so faces that don't see the sun and emissive pixels are untouched.
Cost is 14 texture fetches at the composer's resolution; at dpr 2 with GTAO already running it is
under 0.4 ms of the frame budget on an M-series mobile GPU.

**Depth of field.** Single-pass 28-tap golden-angle gather; the circle of confusion is
`clamp((|z − focus| − 0.35·range)/range) · maxBlur` with `range = 0.45·focus`, and each tap is
weighted by its own CoC so in-focus foreground doesn't bleed. Off by default because it softens the
contact shadow and rivet detail that the whole round is about.

**Sculpt geometry.** Surface nets, not marching cubes: one vertex per sign-changing cell, placed at
the mean of its edge crossings, then Newton-projected onto the SDF along the gradient. Quads are
emitted per axis-aligned edge crossing and split into two triangles; this gives 2 triangles per
crossing instead of marching cubes' up to 5, with smoother normals from the analytic gradient.
Narrow band: the grid is evaluated coarsely at 4-cell stride, and only coarse cells with |d| < 7.6
cells are refined, which is about 3× fewer evaluations at the same silhouette. Cavity occlusion is a
two-sample SDF cone sample along the normal (cheap, exact, and independent of the viewing angle).
