import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Optional film passes that reuse the GTAO pass's depth buffer (no extra scene render).
// ContactShadowPass: screen-space ray march toward the sun over the last ~0.7 m, darkening pixels
// whose short sun ray is blocked: the plank laps, rivets, plate edges and fittings the 4k shadow map
// is too coarse to catch. DofPass: subtle gather depth of field focused on the orbit target.

const common = /* glsl */`
  uniform sampler2D tDiffuse; uniform sampler2D tDepth;
  uniform mat4 projInv; uniform mat4 proj; uniform vec2 resolution;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv, float d) { vec4 v = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
`;
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export function makeContactPass(depthOf, normalOf) {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tNormal: { value: null }, projInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, resolution: { value: new THREE.Vector2(1, 1) }, lightDir: { value: new THREE.Vector3(0, 1, 0) }, strength: { value: 0.5 }, rayLength: { value: 1.25 }, thickness: { value: 0.55 } },
    vertexShader,
    fragmentShader: common + /* glsl */`
      uniform vec3 lightDir; uniform float strength; uniform float rayLength; uniform float thickness; uniform sampler2D tNormal;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec4 col = texture2D(tDiffuse, vUv);
        float d = texture2D(tDepth, vUv).x;
        if (d >= 0.9999) { gl_FragColor = col; return; }
        // only sunlit faces can lose sun; skip emissive/glowing pixels
        float ndl = dot(normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0), lightDir);
        if (ndl < 0.08 || max(col.r, max(col.g, col.b)) > 1.6) { gl_FragColor = col; return; }
        vec3 p = viewPos(vUv, d);
        float bias = 0.02 + 0.004 * -p.z, jitter = hash(vUv * resolution), occ = 0.0;
        for (int i = 1; i <= 18; i++) {
          vec3 q = p + lightDir * (bias + rayLength * (float(i) - jitter) / 18.0);
          vec4 c = proj * vec4(q, 1.0);
          vec2 uv = c.xy / c.w * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
          float dz = viewPos(uv, texture2D(tDepth, uv).x).z - q.z;
          if (dz > 0.01 && dz < thickness) { occ = 1.0 - float(i) / 20.0; break; }
        }
        col.rgb *= 1.0 - strength * occ * smoothstep(0.08, 0.35, ndl);
        gl_FragColor = col;
      }`,
  });
  pass.update = (camera, sunDirWorld, w, h) => {
    const u = pass.material.uniforms;
    u.tDepth.value = depthOf(); u.tNormal.value = normalOf();
    u.proj.value.copy(camera.projectionMatrix); u.projInv.value.copy(camera.projectionMatrixInverse);
    u.lightDir.value.copy(sunDirWorld).transformDirection(camera.matrixWorldInverse);
    u.resolution.value.set(w, h);
  };
  return pass;
}

export function makeDofPass(depthOf) {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, resolution: { value: new THREE.Vector2(1, 1) }, focus: { value: 60 }, range: { value: 40 }, maxBlur: { value: 4 } },
    vertexShader,
    fragmentShader: common + /* glsl */`
      uniform float focus; uniform float range; uniform float maxBlur;
      float coc(vec2 uv) { float z = -viewPos(uv, texture2D(tDepth, uv).x).z; return clamp((abs(z - focus) - range * 0.6) / (range * 0.8), 0.0, 1.0) * maxBlur; }
      void main() {
        float c0 = coc(vUv) * (0.85 + 0.3 * fract(sin(dot(vUv * resolution, vec2(12.9898, 78.233))) * 43758.5453));
        vec4 acc = texture2D(tDiffuse, vUv); float wsum = 1.0;
        if (c0 > 0.35) {
          for (int i = 0; i < 28; i++) {
            float r = sqrt((float(i) + 0.5) / 28.0) * c0, a = float(i) * 2.39996;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r / resolution;
            float w = smoothstep(0.0, 1.0, coc(uv) / max(r, 1e-3));
            acc += texture2D(tDiffuse, uv) * w; wsum += w;
          }
        }
        gl_FragColor = acc / wsum;
      }`,
  });
  pass.update = (camera, focusDist, w, h) => {
    const u = pass.material.uniforms;
    u.tDepth.value = depthOf();
    u.proj.value.copy(camera.projectionMatrix); u.projInv.value.copy(camera.projectionMatrixInverse);
    u.focus.value = focusDist; u.range.value = Math.max(16, focusDist * 0.8);
    u.resolution.value.set(w, h);
  };
  return pass;
}
