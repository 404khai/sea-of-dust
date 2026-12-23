---
name: mechanical-3d-craft
description: Build cinema-grade, 100% offline WebGL2 mechanical robots, multi-agent biome sandboxes, and lookdev studios with Nano Banana 3 visual grounding, zero-clip CAD, Dual-UV matte-satin PBR, 0.0000m zero-slip procedural locomotion, grounded physical foley audio, restrained optics UI, and automated visual + GPU memory QA.
---

# Mechanical 3D Craft — Engineering & Visual Standard

You are building offline browser-based mechanical 3D prototypes (robots, industrial walkers, autonomous biome sandboxes, and real-time lookdev studios) in WebGL2 / Three.js. Every output must look and move like multi-ton weathered steel operating in the physical world — never like glossy plastic game toys gliding across flat grey planes.

Follow these seven non-negotiable laws in order. Do not skip verification gates.

---

## Law 1 — Grounding Before Geometry (Multi-View & Mood Lock)

Never open Blender or write a shader until the visual silhouette and lighting mood are locked:
1. **Multi-View Concept Lock**: Generate 2–3 distinct silhouette studies (e.g. via Nano Banana 3) from consistent camera angles before modeling. Favor asymmetric, functional industrial silhouettes (cantilevered booms, exposed hydraulics, heavy intake housings, serviceable bolt flanges) over generic symmetrical sci-fi armor.
2. **Lighting & Mood Anchor**: Lock one high-contrast atmospheric reference frame (2:00 AM pitch-dark coastal storm `0x03070d` where practical halogen beams, torch cones, and beam-lit driving rain carry the entire frame, or wind-swept Arctic spindrift glare) and keep it as the visual north star so lookdev never drifts toward flat ambient fill.
3. **Pixel-Locked Lighting Deltas**: Render the hero rig from fixed views and generate pixel-aligned relighting passes (`amber`, `cyan`, `red`) minus the unlit base. Blend those difference maps in the fragment shader so colored light spills realistically across rivets, seams, and recessed plates without washing out base material contrast.
4. **Cohesive UI Art (Zero Baked Text)**: When building roster portraits (`1:1`) and world cards (`16:9`), match exact in-engine silhouettes and palettes with strictly zero baked UI chrome, text labels, or watermarks in the artwork itself.

---

## Law 2 — Zero-Clip Mechanical CAD & Lossless GLB Budgets

1. **Canonical Coordinate Frame**: Standardize every asset on glTF / Three.js Y-up (`+Y` up, `+Z` forward, `+X` pitch axis, meters). Never silently mix Z-up and Y-up rigs without an explicit transform manifest (`*_rig_spec.json`).
2. **Real Mechanical Mounts & Telescoping Actuators**: Every articulated head, crane, boom, or leg must sit on a physical mount (bolted slew ring, U-yoke, trunnion pin, clevis). Aim every hydraulic cylinder/rod pair live each frame (`aimCylinder`), guaranteeing `min_piston_overlap >= 0.08 m` and positive endcap clearance across the full stroke.
3. **Mandatory 40-Pose BVH Overlap Gate**: Before accepting any rigged `.glb`, sweep at least **40 representative poses** across `stowed`, `idle`, `patrol`, `work`, and `overdrive` through a mesh-pair BVH intersection audit. Require **`0` non-adjacent body overlaps** (`max_reach_err_m == 0.0`, `max_piston_err <= 1e-5`) and emit `*_clip_check.json`.
4. **Lossless Asset Optimization (Zero Destructive Decimation)**: Keep watertight CAD exterior hero panels 100% untouched. Reduce file size cleanly via lossless `KHR_mesh_quantization` normals, deduplicated `UNORM16` UVs, and pruning hidden interior fasteners. Avoid Draco if decode hitches harm first-frame responsiveness on software WebGL; enforce `<= 32 MiB` per file for static hosting compatibility.

---

## Law 3 — Dual-UV Matte-Satin PBR & Contact-Anchored Weathering

Plastic glare is the #1 giveaway of amateur WebGL robots. Enforce a Dual-UV hybrid surface shader:
1. **Dual-UV Separation**:
   - **UV0**: Preserved strictly for crisp decals, hazard stencils, unit numbers, and tiled micro-grain.
   - **UV1 (Smart-UV, Non-Overlapping `2048×2048`)**: Baked Cycles Cavity Ambient Occlusion (R), linear curvature bevel chamfer wear (G), and settled seam grime (B), plus a low-frequency macro tint map to break up uniform paint panels.
2. **Matte-Satin Roughness Calibration Floors**:
   - Painted industrial enamel / hull plating: `roughness >= 0.62–0.72`, `metalness <= 0.20`, `envMapIntensity <= 0.45`, **zero clearcoat**.
   - Structural dark steel / frames: `roughness >= 0.50`, `envMapIntensity <= 0.50`.
   - Turned bronze / brass bearings: `roughness 0.38–0.48`, `metalness 0.80–0.92`.
   - Wiped chrome piston rods: `roughness 0.14–0.24`, `metalness >= 0.92`, `envMapIntensity ~1.05` (keep rods cleaner than surrounding mud).
   - Decals & stencils: `roughness >= 0.72`, `metalness <= 0.08`.
   - EPDM hoses, rubber pads & feet: `roughness >= 0.85`, `metalness <= 0.06`.
3. **Object-Space Contact Grime & Environment Adaptation**: Anchor mud, silt, road grime, or Arctic frost (`uSnowDust`) in object space along lower limbs, claws, and upward-facing ledges so weathering never swims during motion and physically raises roughness (killing specular reflections on caked metal).
4. **Volumetric Beams, Environmental Shaders & Nocturnal Rain Physics**:
   - **Zero Flat Primitives & Anti-Tiled Environmental PBR**: Never ship noisy high-frequency procedural fBm snow or cartoon dot-grid tarmac. Generate flat orthographic seamless PBR sets (albedo + derived tangent-space normal + roughness maps) via Nano Banana 3 for large terrain/architectural surfaces (runway tarmac, velvety wind-sculpted snow, corrugated hangar steel, heavy tent canvas) and blend terrain maps with dual-scale rotated non-harmonic UV warping (`16 m` + `43 m` rotated `37°`) so zero tile repetition appears from ground level to high-altitude cameras. Layer subsurface glacial cyan trough scatter and world-normal windward frost (`N.y`) in polar biomes, or rain-soaked glossy top-face roughness (`0.14–0.24`), waterline algae grime (`y < 0.4 m`), and vertical rust drips in nocturnal storm biomes.
   - **Cone-Lit Nocturnal Rain (Never Glowing Global Bars)**: Real night rain is near-invisible against unlit sky (`0.03–0.06` max slate opacity on razor-thin streaks). Compute 3D practical spotlight-cone proximity in the rain shader so ONLY droplets passing through actual floodlight, headlamp, or beacon cones catch discrete delicate specular glints (`0.26–0.42` opacity); sell storm rain primarily through LOS-reducing spray fog, low-lying backlit mist ribbons, glossy wet concrete, and concentric puddle rings.
   - Build soft, edge-feathered dual-layer Tyndall light cones (never hard opaque triangles). Keep active scene lights invariant in the light list (modulate `intensity` to `0` rather than toggling `.visible` or adding/removing lights mid-run) so WebGL never stalls recompiling PBR programs mid-frame.

---

## Law 4 — Grounded Zero-Slip Kinematics & Secondary Physics

Do not ship heavy opaque RL/WASM policies for real-time interactive demos when deterministic mechanics give tighter feel and instant art-direction control:
1. **Zero-Slip Contact Contract (`footSlip == 0.0000 m`)**:
   - Track each foot in an explicit `PLANTED` vs. `STEPPING` state machine.
   - While `PLANTED`, lock the world-space foot anchor strictly to ground height (`maxFootErr <= 0.001 m`, `footSlip == 0.0000 m`).
   - Anchor turning yaw strictly to active stance pushing — **never ice-skate** or spin a chassis on static feet.
2. **Analytical IK & Gait Architectures**:
   - **Heavy Bipeds**: Closed-form 3-link leg IK with lateral center-of-mass shift, boom/cantilever counterbalance, Froude scale-coupled stride cadence (bigger machines step slower and heavier), and delayed upward chassis tremor (`+60–80 ms`) on footfall.
   - **Heavy Quadrupeds**: Multi-gait IK (`Stowed`, `Idle`, `Patrol`, `Overdrive`) with terrain-normal foot alignment, anchor bracing, and spring-damped chassis inertia.
   - **Hexapods**: Phase-locked alternating tripod & wave-gait IK with world-locked foot anchors and articulated multi-claw toes.
3. **Physical Secondary Motion & Distance-Attenuated Seismic Weight**:
   - Soft-catenary hydraulic hoses updated between moving sockets with zero per-frame GC allocations.
   - Gravity-isolated 2-axis spherical pendulums (crane hooks, tow chains) decoupled from high-frequency diesel vibration.
   - Spring-damped whip antennas, tank fluid-slosh inertia, and sub-stepped XPBD soft bodies/cables (`3 substeps × 5 iterations`, awaited texture init so Frame 0 never flashes white).
   - **Proximity-Weighted Seismic Camera Tremor & Landing Sparks**: Couple every multi-ton footfall and touchdown to a spring-damped vertical drop-kick + micro pitch/roll jolt attenuated smoothly by camera distance (`1 / (1 + (d / R)^1.6)`, always clamped above ground), paired with incandescent tarmac/concrete landing sparks.

---

## Law 5 — Grounded World Storytelling & Physical Audio

1. **Zero Arcade Crutches & Zero Invisible Walls**: Strictly **no** floating HUD clutter, arcade overlays, or invisible walk-boundary walls. Communicate every state and spatial boundary physically in-world:
   - Industrial units communicate status ecologically (low evacuation foghorn, amber/cyan warning strobes, sweeping floodlights, billowing pressurized steam plumes, stamped snow footprints, and expanding GPU wave-equation puddles).
   - Terminate playable corridors with unmistakable, practically lit physical structures (glacial ridges, concrete barriers, hangar aprons, or flooded causeways) clamped flush to the physical geometry.
2. **Hard-Mute-Safe Physical Foley Audio Bus**:
   - Never use raw synth oscillators, shrill whistles, or high-Q resonant filters (`Q <= 0.70` strictly).
   - Layer offline `.ogg` foley banks (sub-bass diesel idle, surface-specific concrete/mud/snow footfalls, low-passed pneumatic steam vents `< 980 Hz`, reverberating foghorns) through a single shared `AudioBus`.
   - Muting must **immediately** zero master gain and suspend `AudioContext` — zero audio leakage when muted or in headless QA (`?manual=1`).

---

## Law 6 — Restrained Lookdev UI & Zero Shape-Shifting Continuity

Never let an interface morph, jump sideways, or switch visual languages when toggling lighting or optics modes. Lock **consistent Obsidian Glass anchors** across every world and mode:
1. **Top-Left — Fixed Scene Switcher**: Always keep the same full-size world cards (`STUDIO | BIOME`). Never shrink or shift them horizontally in optics modes.
2. **Top-Right — Visual Mode Thumbnails + Permanent `288 px` Control Dock**: Place visual mode thumbnails (`STUDIO | ATMOSPHERE` in Studio; `DAY | TV | FLIR` in Biomes) directly above one permanent `288 px` Obsidian Glass dock (`[Title] [Reset] [Mute] [Collapse]`):
   - In `DAY` / Studio: expanded robot or biome controls.
   - In `TV` / `FLIR`: neatly collapsed to its `42 px` header so matching `288 px`-wide rounded Obsidian Glass `MAST` / `SHOULDER` PiPs dock directly underneath with zero collision.
3. **Bottom-Left — Full-Size Portrait Roster Bar**: Keep the same full-size portrait cards across every mode — never shrink or morph.
4. **Diegetic Optics Discipline**: Keep WebGL2 `DAY / TV / FLIR` post-passes, airy unboxed top-center compass tape, and subtle corner brackets clean and uncluttered on every view.

---

## Law 7 — Automated Visual QA, Security & Offline Hosting

Never declare a 3D build complete from static code inspection or a single hero frame.

### Mandatory Security & Offline Hygiene
- **Zero Raw HTML-String DOM Sinks**: Strictly `0` raw HTML-string injection or document stream-write calls anywhere in HTML or JS. Build every element and inline SVG strictly via `document.createElement` / `document.createElementNS` + `textContent`.
- **100% Offline & Self-Contained**: Strictly `0` external CDN links (no remote HTTP/HTTPS fonts, scripts, textures, or models). Vendor Three.js locally via an ES `<script type="importmap">`, keep all paths strictly `./`-relative, and include an inline `data:image/svg+xml` favicon so static hosts never log `/favicon.ico` 404s.
- **Path-Traversal Guard**: Local preview servers bind `127.0.0.1` by default and return HTTP `403` on `..` or realpath escapes.

### Mandatory Deterministic QA Harness & Gates
Expose `?manual=1`, `window.__ready`, `window.__tick(n, dt)`, and `window.__hub.getTelemetry()` so headless browser QA (`1440×900`) verifies:
1. **Visual Render Gates**: Capture and *visually inspect* multi-angle contact sheets across `Studio`, `Atmosphere`, `Clay`, every locomotion state, and `DAY / TV / FLIR` — checking for floor clip, bad framing, blown-out backlights, plastic sheen, or HUD overlaps.
2. **Kinematic Telemetry Assertions**:
   ```json
   {
     "maxFootErr": 0.0000,
     "footSlip": 0.0000,
     "actErr": 0.0000,
     "bvhPoseOverlaps": 0,
     "jsErrors": 0,
     "networkErrors": 0
   }
   ```
3. **WebGL Memory Zero-Leak Disposal Gate**: Programmatically cycle between worlds at least **6 times** and assert that `renderer.info.memory.geometries` and `renderer.info.memory.textures` return to exact baseline (`+0` leak) after every `unmount()` / `dispose()`.
