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
