import * as THREE from 'three';

// Sand spray: grains kicked up where the hull carves the dunes (and a rooster tail at speed).
export class SandSpray {
  constructor(scene, n = 1500) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float life; varying float vL; void main(){ vL = life; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (2.0 + (1.0 - life) * 9.0) * 300.0 / -mv.z; }',
      fragmentShader: 'varying float vL; void main(){ if (vL <= 0.0) discard; float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vL * 0.6; gl_FragColor = vec4(0.86, 0.66, 0.42, a);\n#include <colorspace_fragment>\n}',
    }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  update(dt, craft, terrain) {
    const sp = craft.speed;
    if (craft.contact > 0 && sp > 4) {
      const k = Math.min(40, Math.floor(sp * 0.5));
      const back = new THREE.Vector3(0, 0, -1).applyQuaternion(craft.quat), right = new THREE.Vector3(1, 0, 0).applyQuaternion(craft.quat);
      for (let j = 0; j < k; j++) {
        const cp = craft.contactPts[j % craft.contactPts.length]; if (!cp) break;
        const o = this.i * 3, s = Math.random() < 0.5 ? -1 : 1;
        this.p[o] = cp.x + (Math.random() - 0.5) * 3; this.p[o + 1] = terrain.heightAt(cp.x, cp.z) + 0.5; this.p[o + 2] = cp.z + (Math.random() - 0.5) * 3;
        const side = s * (0.3 + Math.random() * 0.4) * sp;
        this.v[o] = back.x * sp * 0.2 + right.x * side + craft.vel.x * 0.6; this.v[o + 1] = 3 + Math.random() * sp * 0.25; this.v[o + 2] = back.z * sp * 0.2 + right.z * side + craft.vel.z * 0.6;
        this.life[this.i] = 1; this.i = (this.i + 1) % this.n;
      }
    }
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      const o = i * 3;
      this.v[o + 1] -= 9.8 * dt; this.v[o] *= 1 - dt * 1.5; this.v[o + 2] *= 1 - dt * 1.5;
      this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt;
      this.life[i] -= dt * 0.9;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.life.needsUpdate = true;
  }
}

// Speed streaks: thin lines rushing past the camera, scaled by how far past cruise the ship is.
// They live in camera space so they read as air tearing past, and stay faint until the ship is fast.
export class SpeedStreaks {
  constructor(camera, n = 90) {
    const pos = new Float32Array(n * 6), attr = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 7 + Math.random() * 26, z0 = -Math.random() * 220;
      attr[i * 4] = a; attr[i * 4 + 1] = r; attr[i * 4 + 2] = z0; attr[i * 4 + 3] = 0.5 + Math.random();
      pos.set([Math.cos(a) * r, Math.sin(a) * r * 0.62, z0, Math.cos(a) * r, Math.sin(a) * r * 0.62, z0 - 1], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('line', new THREE.BufferAttribute(attr, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uAmt: { value: 0 }, uTime: { value: 0 }, uLen: { value: 1 } },
      vertexShader: `attribute vec4 line; uniform float uAmt, uTime, uLen; varying float vA;
        void main() {
          float sp = 60.0 + 260.0 * uAmt;
          float z = mod(line.z + uTime * sp, 240.0) - 240.0;
          float tail = uLen * (6.0 + 16.0 * uAmt) * line.w;
          vec3 p = vec3(cos(line.x) * line.y, sin(line.x) * line.y * 0.62, z);
          p.z -= position.z - line.z; // second vertex trails the first
          vA = uAmt * smoothstep(-240.0, -60.0, z) * (1.0 - abs(p.x) / 60.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; uniform float uAmt; void main() { if (vA <= 0.001) discard; gl_FragColor = vec4(1.0, 0.94, 0.82, vA * 0.16); }`,
    });
    this.mesh = new THREE.LineSegments(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
    camera.add(this.mesh);
  }
  update(dt, speed, cruise) {
    const amt = Math.max(0, Math.min(1, (speed - cruise * 0.75) / (cruise * 0.75)));
    this.mat.uniforms.uAmt.value += (amt - this.mat.uniforms.uAmt.value) * Math.min(1, dt * 3);
    this.mat.uniforms.uTime.value += dt;
  }
}
