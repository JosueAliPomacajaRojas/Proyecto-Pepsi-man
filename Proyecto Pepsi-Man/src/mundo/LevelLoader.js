import * as THREE from 'three';
import { COLORS } from '../config.js';
import { makeBox, makePickup } from '../fisica/CollisionSystem.js';
import { Track } from './Track.js';
import { ChunkManager, CHUNK_LEN } from './ChunkManager.js';
import { MovingObstacleManager } from '../entidades/MovingObstacle.js';
import { Chaser } from '../entidades/Chaser.js';
import { getCanTexture } from '../arte/canTexture.js';

const CAN_RADIUS = 0.6;

function roadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3d44'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  g.fillStyle = '#FFD100'; g.fillRect(8, 0, 6, 256); g.fillRect(242, 0, 6, 256);
  g.fillStyle = '#fff';
  g.fillRect(126, 20, 4, 90); g.fillRect(126, 148, 4, 90);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function signTexture(text, bg = '#0033A0', fg = '#FFD100') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg; g.font = 'bold 52px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

function buildingTexture(hexColor) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + hexColor.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 128, 256);
  for (let row = 14; row < 236; row += 28) {
    for (let col = 14; col < 114; col += 28) {
      const lit = ((row * 7 + col * 13 + hexColor) % 5) !== 0;
      g.fillStyle = lit ? '#dceeff' : '#253347';
      g.fillRect(col, row, 16, 18);
      if (lit) {
        g.fillStyle = 'rgba(255, 240, 170, 0.45)';
        g.fillRect(col + 2, row + 2, 12, 6);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class LevelLoader {
  constructor(scene, collision, bus) {
    this.scene = scene;
    this.collision = collision;
    this.bus = bus;
    this.chunks = new ChunkManager(scene);
    this.debug = new THREE.Group();
    this.debug.visible = false;
    scene.add(this.debug);
    this.cans = [];
    this.specialPickups = [];
    this.triggers = [];
    this.totalCans = 0;
    this._v = new THREE.Vector3();
  }

  clear() {
    this.chunks.clear();
    this.collision.clear();
    while (this.debug.children.length > 0) {
      this.debug.remove(this.debug.children[0]);
    }
    if (this.canMesh) {
      this.scene.remove(this.canMesh);
      this.canMesh = null;
    }
    for (const sp of this.specialPickups) {
      this.scene.remove(sp.mesh);
    }
    this.moving?.clear();
    this.chaser?.destroy();
    this.chaser = null;
    this.cans = [];
    this.specialPickups = [];
    this.triggers = [];
    this.totalCans = 0;
    this._riderCansCount = 0;
  }

  load(data) {
    this.clear();
    this.data = data;
    this.track = new Track(data.segments);
    this.length = this.track.length;
    this.finishS = this.length;
    this.baseSpeed = data.baseSpeed;
    this.targetTime = data.targetTime || Math.round(this.length / (this.baseSpeed * 0.92));
    this.collision.baseHeight = (z) => this.track.heightAt(-z);
    this.moving = new MovingObstacleManager(this.scene, this.track, this.collision, this.bus);
    if (data.chaser) {
      this.chaser = new Chaser(this.scene, this.track, this.bus, {
        ...data.chaser,
        baseSpeed: this.baseSpeed,
      });
    }

    this.scene.background = new THREE.Color(data.skyColor);
    this.scene.fog = new THREE.Fog(...data.fog);

    const pits = data.entities.filter((e) => e.type === 'pit').sort((a, b) => a.s - b.s);
    this._buildRoad(pits);
    this._buildDecor();

    const spawns = [];
    for (const e of data.entities) this._spawn(e, spawns);
    this._buildCans(spawns);
    this._buildFinish();
  }

  halfWidthAt(s) { return this.track.widthAt(s) / 2; }

  reset() {
    for (const c of this.cans) c.collider.active = true;
    for (const sp of this.specialPickups) {
      sp.collider.active = true;
      sp.mesh.visible = true;
    }
    for (const t of this.triggers) t.active = true;
    this.moving?.reset();
    this.chaser?.reset();
  }

  update(time, playerS, dt = 0, player = null) {
    this.chunks.update(playerS);
    this.moving?.update(dt, time, playerS);
    if (dt > 0 && player) {
      this.chaser?.update(dt, player);
    }
    if (this.canMesh) {
      const m = this._m, q = this._q, p = this._p, s = this._s, e = this._e;
      for (const c of this.cans) {
        const on = c.collider.active && Math.abs(c.s - playerS) < 250;
        p.set(c.wx, c.wy + Math.sin(time * 4 + c.s) * 0.15 + 0.3, c.wz);
        e.set(0, time * 3 + c.s, 0);
        q.setFromEuler(e);
        s.setScalar(on ? (c.scale || 1) : 0);
        m.compose(p, q, s);
        this.canMesh.setMatrixAt(c.index, m);
      }
      this.canMesh.instanceMatrix.needsUpdate = true;
    }
    for (const sp of this.specialPickups) {
      sp.mesh.visible = sp.collider.active && Math.abs(sp.s - playerS) < 250;
      if (sp.mesh.visible) {
        sp.mesh.position.y = sp.wy + Math.sin(time * 5 + sp.s) * 0.18 + 0.35;
        sp.mesh.rotation.y = time * 4 + sp.s;
      }
    }
  }

  setDebug(v) { this.debug.visible = v; }

  // ---------- helpers ----------
  _mat(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra }); }

  _place(mesh, x, y, z) {
    const s = -z;
    this.track.toWorld(s, x, y, this._v);
    mesh.position.copy(this._v);
    mesh.rotation.y = this.track.yawAt(s);
    return s;
  }

  _addMesh(geo, mat, x, y, z, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    const s = this._place(m, x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    this.chunks.add(m, s);
    return m;
  }

  _collider(type, cx, y0, cz, w, h, d, extra) {
    const c = this.collision.add(makeBox(type, cx, y0, cz, w, h, d, extra));
    const colors = { SOLID: 0xff0000, LOW: 0xff8800, HIGH: 0xff00ff, PLATFORM: 0x00ffff, PIT: 0x000000, TRIGGER: 0x00ff00 };
    const w3 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: colors[type] || 0xffffff, wireframe: true }));
    this._place(w3, cx, y0 + h / 2, cz);
    this.debug.add(w3);
    return c;
  }

  // ---------- pista ----------
  _samples(a, b) {
    const set = new Set([a, b]);
    for (let s = Math.ceil(a / 2) * 2; s < b; s += 2) set.add(s);
    for (const seg of this.track.segments) {
      for (const e of [seg.s0, seg.s1]) {
        if (e > a && e < b) { set.add(e); set.add(e - 0.001); }
      }
    }
    return [...set].sort((x, y) => x - y);
  }

  _ribbon(a, b, xl, xr, yf, mat) {
    const all = this._samples(a, b);
    for (let k = Math.floor(a / CHUNK_LEN); k <= Math.floor((b - 1e-6) / CHUNK_LEN); k++) {
      const lo = Math.max(a, k * CHUNK_LEN), hi = Math.min(b, (k + 1) * CHUNK_LEN);
      const samples = all.filter((s) => s > lo && s < hi);
      samples.unshift(lo); samples.push(hi);
      const n = samples.length;
      const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
      const v = this._v;
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        for (let j = 0; j < 2; j++) {
          this.track.toWorld(s, j ? xr(s) : xl(s), yf(s), v);
          pos.set([v.x, v.y, v.z], (i * 2 + j) * 3);
          uv.set([j, s / 8], (i * 2 + j) * 2);
        }
        if (i < n - 1) {
          const a0 = i * 2;
          idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.chunks.add(mesh, lo + 0.01);
    }
  }

  _buildRoad(pits) {
    const t = this.track;
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.9, side: THREE.DoubleSide });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.DoubleSide });
    const walkMat = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.9, side: THREE.DoubleSide });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x5a9e4b, roughness: 1, side: THREE.DoubleSide });
    const START = -20, END = this.length + 80;

    const intervals = [];
    let cursor = START;
    for (const p of pits) { intervals.push([cursor, p.s]); cursor = p.s + p.length; }
    intervals.push([cursor, END]);
    for (const [a, b] of intervals) {
      if (b > a) this._ribbon(a, b, (s) => -t.widthAt(s) / 2, (s) => t.widthAt(s) / 2, (s) => t.heightAt(s), roadMat);
    }
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.95, side: THREE.DoubleSide });
    for (const p of pits) {
      const wPit = t.widthAt(p.s);
      this._ribbon(p.s, p.s + p.length, (s) => -t.widthAt(s) / 2, (s) => t.widthAt(s) / 2, () => -3.6, darkMat);
      // Paredes verticales internas de la zanja
      this._addMesh(new THREE.PlaneGeometry(wPit, 3.6), wallMat, 0, -1.8, -p.s, false);
      this._addMesh(new THREE.PlaneGeometry(wPit, 3.6), wallMat, 0, -1.8, -(p.s + p.length), false);
      this._collider('PIT', 0, -4, -(p.s + p.length / 2), wPit, 4, p.length);
    }
    for (const side of [-1, 1]) {
      this._ribbon(START, END, (s) => side > 0 ? t.widthAt(s) / 2 : -t.widthAt(s) / 2 - 3,
        (s) => side > 0 ? t.widthAt(s) / 2 + 3 : -t.widthAt(s) / 2, () => 0.03, walkMat);
      this._ribbon(START, END, (s) => side > 0 ? t.widthAt(s) / 2 + 3 : -t.widthAt(s) / 2 - 63,
        (s) => side > 0 ? t.widthAt(s) / 2 + 63 : -t.widthAt(s) / 2 - 3, () => -0.1, grassMat);
    }
  }

  _buildDecor() {
    const r = rng(42);
    const palette = [0xe8c39e, 0xd9d9d9, 0xc96a5a, 0x7fa6c9, 0xe3d27a, 0xa88fc7];
    const bMats = palette.map((col) => new THREE.MeshStandardMaterial({ map: buildingTexture(col), roughness: 0.75 }));
    const poleMat = this._mat(0x3a404a, { metalness: 0.6, roughness: 0.35 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff4b8 });

    for (let s = 0; s < this.length + 80; s += 10 + r() * 6) {
      const half = this.track.widthAt(s) / 2;
      for (const side of [-1, 1]) {
        const w = 6 + r() * 5, h = 6 + r() * 20, d = 8 + r() * 4;
        const x = side * (half + 3.5 + w / 2 + r() * 3);
        const mat = bMats[Math.floor(r() * bMats.length)];
        this._addMesh(new THREE.BoxGeometry(w, h, d), mat, x, h / 2, -s);
      }
    }
    // Farolas urbanas a ambos lados de la vereda cada 36 m
    for (let s = 18; s < this.length; s += 36) {
      const half = this.track.widthAt(s) / 2;
      for (const side of [-1, 1]) {
        const lx = side * (half + 1.1);
        this._addMesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 8), poleMat, lx, 2.3, -s);
        this._addMesh(new THREE.SphereGeometry(0.24, 10, 8), bulbMat, lx - side * 0.3, 4.65, -s, false);
      }
    }
  }

  _spawn(e, spawns) {
    const z = -e.s;
    const W = this.track.widthAt(e.s ?? 0);
    const hw = W / 2;
    switch (e.type) {
      case 'canLine':
        for (let i = 0; i < e.count; i++) spawns.push({ x: e.x, y: e.y ?? 0.9, z: z - i * e.spacing, scale: 1 });
        break;
      case 'canArc':
        for (let i = 0; i < e.count; i++) {
          const t = e.count > 1 ? i / (e.count - 1) : 0.5;
          spawns.push({ x: e.x, y: 0.9 + Math.sin(t * Math.PI) * e.height, z: z - ((e.startOffset ?? 0) + i * e.spacing), scale: 1 });
        }
        break;
      case 'goldCan': {
        // Lata gigante especial de 100 pts (azul con círculo rojo + halo brillante)
        const s = e.s;
        const y = e.y ?? 1.1;
        this.track.toWorld(s, e.x, y, this._v);
        const grp = new THREE.Group();
        const canTex = getCanTexture();
        const capMat = new THREE.MeshStandardMaterial({ color: 0xdce4f0, roughness: 0.2, metalness: 0.85 });
        const sideMat = new THREE.MeshStandardMaterial({ map: canTex, roughness: 0.2, metalness: 0.65, emissive: 0x001a44 });
        const ringMat = new THREE.MeshStandardMaterial({ color: 0xff2a4b, roughness: 0.15, metalness: 0.9, emissive: 0x660015 });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 20), [sideMat, capMat, capMat]);
        cyl.castShadow = true;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 24), ringMat);
        halo.rotation.x = Math.PI / 2;
        grp.add(cyl, halo);
        grp.position.copy(this._v);
        this.scene.add(grp);
        const wx = this._v.x, wy = this._v.y, wz = this._v.z;
        const collider = this.collision.add(makePickup(e.x, y + 0.35, z, 0.95, {
          onCollect: () => this.bus.emit('goldCan:collected', { x: e.x, y, z, wx, wy: wy + 0.5, wz }),
        }));
        this.specialPickups.push({ s, x: e.x, y, z, wx, wy, wz, mesh: grp, collider, isCan: true });
        break;
      }
      case 'turboPickup': {
        // Pickup de Turbo (llena y activa el turbo)
        const s = e.s;
        const y = e.y ?? 1.1;
        this.track.toWorld(s, e.x, y, this._v);
        const grp = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.48, 0),
          new THREE.MeshStandardMaterial({ color: COLORS.YELLOW, emissive: 0xaa6600, roughness: 0.15, metalness: 0.9 })
        );
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.65, 0.06, 10, 24),
          new THREE.MeshStandardMaterial({ color: COLORS.BLUE, emissive: 0x0033aa, roughness: 0.2, metalness: 0.8 })
        );
        grp.add(core, ring);
        grp.position.copy(this._v);
        this.scene.add(grp);
        const wx = this._v.x, wy = this._v.y, wz = this._v.z;
        const collider = this.collision.add(makePickup(e.x, y + 0.35, z, 0.95, {
          onCollect: () => this.bus.emit('turbo:pickup', { x: e.x, y, z, wx, wy: wy + 0.5, wz }),
        }));
        this.specialPickups.push({ s, x: e.x, y, z, wx, wy, wz, mesh: grp, collider, isCan: false });
        break;
      }
      case 'cone':
        this._addMesh(new THREE.ConeGeometry(0.35, 0.8, 12), this._mat(0xff6a00), e.x, 0.4, z);
        this._addMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), this._mat(0xffffff), e.x, 0.45, z, false);
        this._collider('LOW', e.x, 0, z, 0.6, 0.8, 0.6);
        break;
      case 'fence': {
        const w = e.width ?? 3;
        this._addMesh(new THREE.BoxGeometry(w, 0.15, 0.2), this._mat(COLORS.RED), e.x, 0.8, z);
        this._addMesh(new THREE.BoxGeometry(w, 0.15, 0.2), this._mat(0xffffff), e.x, 0.55, z);
        for (const px of [-w / 2 + 0.1, w / 2 - 0.1]) this._addMesh(new THREE.BoxGeometry(0.15, 0.9, 0.15), this._mat(0x444444), e.x + px, 0.45, z);
        this._collider('LOW', e.x, 0, z, w, 0.9, 0.4);
        break;
      }
      case 'bar':
        this._addMesh(new THREE.BoxGeometry(W, 0.45, 0.3), this._mat(COLORS.BLUE), 0, 1.25, z);
        this._addMesh(new THREE.BoxGeometry(W - 0.4, 0.08, 0.32), this._mat(COLORS.YELLOW), 0, 1.25, z, false);
        for (const px of [-hw - 0.15, hw + 0.15]) this._addMesh(new THREE.BoxGeometry(0.3, 2.5, 0.3), this._mat(0x555555), px, 1.25, z);
        this._collider('HIGH', 0, 1.0, z, W, 0.5, 0.4);
        break;
      case 'car': {
        const mat = this._mat([0xc0392b, 0x2980b9, 0x27ae60][Math.floor(e.s) % 3], { metalness: 0.4, roughness: 0.4 });
        this._addMesh(new THREE.BoxGeometry(2, 0.8, 4.2), mat, e.x, 0.65, z);
        this._addMesh(new THREE.BoxGeometry(1.8, 0.6, 2.2), this._mat(0x222a33, { metalness: 0.6, roughness: 0.2 }), e.x, 1.3, z);
        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12);
        wheelGeo.rotateZ(Math.PI / 2);
        for (const wx of [-1, 1]) for (const wz of [-1.4, 1.4]) {
          this._addMesh(wheelGeo, this._mat(0x111111), e.x + wx * 1.0, 0.35, z + wz);
        }
        this._collider('SOLID', e.x, 0, z, 2, 1.5, 4.2);
        break;
      }
      case 'truck':
        this._addMesh(new THREE.BoxGeometry(2.6, 2.0, 6), this._mat(0xeeeeee), e.x, 1.0, z);
        this._addMesh(new THREE.BoxGeometry(2.62, 0.5, 6.02), this._mat(COLORS.BLUE), e.x, 0.9, z, false);
        this._addMesh(new THREE.BoxGeometry(2.6, 1.7, 1.6), this._mat(COLORS.YELLOW), e.x, 0.85, z - 3.8);
        this._collider('SOLID', e.x, 0, z, 2.6, 2.0, 6);
        break;
      case 'sign': {
        const mat = new THREE.MeshBasicMaterial({ map: signTexture(e.text) });
        this._addMesh(new THREE.PlaneGeometry(Math.min(W - 1, 7), 1.5), mat, 0, 5, z, false);
        for (const px of [-hw - 0.3, hw + 0.3]) this._addMesh(new THREE.BoxGeometry(0.3, 5.7, 0.3), this._mat(0x555555), px, 2.85, z);
        break;
      }
      case 'checkpoint': {
        const blue = this._mat(COLORS.BLUE);
        for (const px of [-hw - 0.3, hw + 0.3]) this._addMesh(new THREE.BoxGeometry(0.5, 5, 0.5), blue, px, 2.5, z);
        this._addMesh(new THREE.PlaneGeometry(W + 0.5, 1.2), new THREE.MeshBasicMaterial({ map: signTexture('CHECKPOINT', '#FFD100', '#0033A0') }), 0, 5, z, false);
        const tr = this._collider('TRIGGER', 0, 0, z, W, 6, 1, {
          onEnter: () => this.bus.emit('checkpoint:reached', { s: e.s }),
        });
        this.triggers.push(tr);
        break;
      }
      case 'carCrossing':
      case 'pedestrian':
      case 'dog':
      case 'movingTruck':
        this.moving.spawn(e);
        if (e.type === 'movingTruck') this._riderCansCount = (this._riderCansCount || 0) + 4;
        break;
      default: break;
    }
  }

  _buildCans(spawns) {
    const geo = new THREE.CylinderGeometry(0.25, 0.25, 0.65, 20);
    const sideMat = new THREE.MeshStandardMaterial({ map: getCanTexture(), roughness: 0.25, metalness: 0.55 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xdce4f0, roughness: 0.25, metalness: 0.8 });
    this.canMesh = new THREE.InstancedMesh(geo, [sideMat, capMat, capMat], Math.max(1, spawns.length));
    this.canMesh.castShadow = true;
    this.canMesh.frustumCulled = false;
    this.scene.add(this.canMesh);
    const v = this._v;
    spawns.forEach((sp, i) => {
      const s = -sp.z;
      this.track.toWorld(s, sp.x, sp.y, v);
      const wx = v.x, wy = v.y, wz = v.z;
      const collider = this.collision.add(makePickup(sp.x, sp.y + 0.3, sp.z, CAN_RADIUS, {
        onCollect: () => this.bus.emit('can:collected', { x: sp.x, y: sp.y, z: sp.z, wx, wy: wy + 0.4, wz }),
      }));
      this.cans.push({ ...sp, s, wx, wy, wz, index: i, collider });
    });
    const goldCount = this.specialPickups.filter((p) => p.isCan).length;
    this.totalCans = spawns.length + goldCount + (this._riderCansCount || 0);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
    this.update(0, 0);
  }

  _buildFinish() {
    const z = -this.finishS;
    const W = this.track.widthAt(this.finishS - 1), hw = W / 2;
    const blue = this._mat(COLORS.BLUE);
    const yel = this._mat(COLORS.YELLOW, { roughness: 0.25, metalness: 0.3 });
    for (const px of [-hw - 0.4, hw + 0.4]) this._addMesh(new THREE.BoxGeometry(0.8, 8, 0.8), blue, px, 4, z);
    this._addMesh(new THREE.PlaneGeometry(W + 1.6, 1.8), new THREE.MeshBasicMaterial({ map: signTexture('META', '#FFD100', '#0033A0') }), 0, 8, z, false);
    // Globos festivos amarillos y azules en el arco de meta (GAME_DESIGN.md §7)
    const balloonGeo = new THREE.SphereGeometry(0.42, 12, 10);
    for (let i = 0; i <= 8; i++) {
      const bx = -hw + (i / 8) * W;
      const by = 9.2 + Math.sin((i / 8) * Math.PI) * 0.7;
      this._addMesh(balloonGeo, i % 2 === 0 ? yel : blue, bx, by, z, false);
    }
    const dark = this._mat(0x111111), light = this._mat(0xffffff);
    for (let i = 0; i < 9; i++) {
      this._addMesh(new THREE.BoxGeometry(W / 9, 0.02, 1), i % 2 ? light : dark, -hw + (i + 0.5) * (W / 9), 0.01, z, false);
    }
  }
}
