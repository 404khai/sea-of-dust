import * as THREE from 'three';

// Shared look: palette, sun, wind direction, the height-fog that every material uses (patched into
// three's fog chunks so ships, rocks and sand all sit in the same golden haze), and the sky dome.

export const PALETTE = {
  sand: 0xe6b97c, sand2: 0xd99f62, sandLee: 0xc0784a, crest: 0xf6dcae,
  rock1: 0xb8582f, rock2: 0x8e3b22, rock3: 0xc97a4c, pale: 0xe8c9a0,
  haze: 0xe9c99a, hazeSun: 0xffe0a8, storm: 0xb7834f, zenith: 0x2468c8, horizon: 0xe8cfa2,
};
export const SUN_DIR = new THREE.Vector3(0.45, 0.55, 0.35).normalize();
export const WIND_DIR = new THREE.Vector3(0.8, 0, -0.6).normalize(); // direction the prevailing wind blows TO
export const WIND_FROM_DEG = THREE.MathUtils.radToDeg(Math.atan2(-WIND_DIR.x, -WIND_DIR.z));

// Height fog: density falls off exponentially with altitude, integrated analytically along the view
// ray; colour warms toward the sun. Uses THREE.Fog's uniforms: near = density at y=0, far = scale height.
let patched = false;
export function patchFog() {
  if (patched) return; patched = true;
  const C = THREE.ShaderChunk, s = SUN_DIR, hs = new THREE.Color(PALETTE.hazeSun);
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogNear; uniform float fogFar;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
    vec3 fRd = vFogW - cameraPosition; float fDist = length(fRd); fRd /= max(fDist, 1e-3);
    float fK = 1.0 / fogFar, fDy = fRd.y * fDist, fH0 = max(cameraPosition.y, 0.0);
    float fInt = abs(fDy) > 0.5 ? (exp(-fK * fH0) - exp(-fK * max(fH0 + fDy, 0.0))) / (fK * fDy) : exp(-fK * fH0);
    float fogFactor = 1.0 - exp(-fogNear * fDist * fInt - fDist * 0.000045);
    float fSun = pow(max(dot(fRd, vec3(${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})), 0.0), 5.0);
    vec3 fCol = mix(fogColor, vec3(${hs.r.toFixed(3)}, ${hs.g.toFixed(3)}, ${hs.b.toFixed(3)}), fSun * 0.55);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fCol, clamp(fogFactor, 0.0, 1.0));
  #endif`;
}

export function makeSky(U) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR }, uStorm: U.storm, uTime: U.time, fogCol: U.fogColor, zenith: { value: new THREE.Color(PALETTE.zenith) }, horizon: { value: new THREE.Color(PALETTE.horizon) }, uSunCol: { value: new THREE.Color(PALETTE.hazeSun) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 sunDir, zenith, horizon, fogCol, uSunCol; uniform float uStorm, uTime; varying vec3 vDir;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(horizon, zenith, pow(clamp(h * 1.6, 0.0, 1.0), 0.6));
        // painterly streaked cloud bands like the concept skies
        vec2 cp = d.xz / max(h + 0.12, 0.05);
        float band = n2(vec2(cp.x * 0.6 + cp.y * 0.25 + uTime * 0.004, cp.y * 3.2 - cp.x * 0.8)) * n2(cp * 1.3 + 4.0);
        c = mix(c, vec3(0.93, 0.95, 0.98), smoothstep(0.4, 0.7, band) * 0.45 * smoothstep(0.02, 0.25, h));
        float s = max(dot(d, sunDir), 0.0);
        c += uSunCol * (pow(s, 1200.0) * 24.0 + pow(s, 14.0) * 0.32 + pow(s, 3.0) * 0.1);
        c = mix(c, fogCol, smoothstep(0.12, -0.02, h) * 0.9);
        c = mix(c, fogCol * (0.9 + 0.1 * s), uStorm);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(5000, 40, 20), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

export function makeLights(scene) {
  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0xc08a58, 0.9);
  const sun = new THREE.DirectionalLight(0xffe4b8, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 900 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6; sun.shadow.radius = 2;
  const bounce = new THREE.DirectionalLight(0xffb070, 0.55); // warm sand bounce from below-ish
  bounce.position.set(-SUN_DIR.x, -0.4, -SUN_DIR.z);
  scene.add(hemi, sun, sun.target, bounce);
  return {
    hemi, sun, bounce,
    follow(p) { sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN_DIR, 400); sun.target.updateMatrixWorld(); },
  };
}
