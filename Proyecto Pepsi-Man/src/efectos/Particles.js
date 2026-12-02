import * as THREE from 'three';
import { COLORS } from '../config.js';

const MAX_PARTICLES = 180;

// Sistema de partículas 3D con pooling mediante un único InstancedMesh (1 draw call).
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    this.pool = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      life: 0, maxLife: 0.45,
      scale: 1,
    }));
    this._cursor = 0;
    this._m = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    this._trailTimer = 0;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this._s.setScalar(0);
      this._m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
      this.mesh.setColorAt(i, this._c.setHex(COLORS.YELLOW));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }

  burst(wx, wy, wz, count = 14, colorHex = COLORS.YELLOW, spread = 4.2) {
    for (let i = 0; i < count; i++) {
      const idx = this._cursor;
      this._cursor = (this._cursor + 1) % MAX_PARTICLES;
      const p = this.pool[idx];
      p.active = true;
      p.x = wx; p.y = wy; p.z = wz;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * spread;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.8 + Math.random() * 3.6;
      p.vz = Math.sin(ang) * spd;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.scale = 0.8 + Math.random() * 0.7;
      this.mesh.setColorAt(idx, this._c.setHex(i % 4 === 0 ? 0xffffff : colorHex));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, player) {
    if (player && player.turboActive && dt > 0) {
      this._trailTimer += dt;
      if (this._trailTimer >= 0.03) {
        this._trailTimer = 0;
        const mPos = player.mesh.position;
        this.burst(mPos.x, mPos.y + 0.6, mPos.z, 2, COLORS.YELLOW, 1.8);
      }
    }

    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this._s.setScalar(0);
      } else {
        p.vy -= 12 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const k = p.life / p.maxLife;
        this._p.set(p.x, p.y, p.z);
        this._s.setScalar(p.scale * k);
      }
      this._m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

