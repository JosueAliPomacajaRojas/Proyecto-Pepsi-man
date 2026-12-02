import * as THREE from 'three';
import { COLORS } from '../config.js';
import { makeBox, updateBox, makePickup, updatePickup } from '../fisica/CollisionSystem.js';
import { getCanTexture } from '../arte/canTexture.js';

export class MovingObstacleManager {
  constructor(scene, track, collision, bus) {
    this.scene = scene;
    this.track = track;
    this.collision = collision;
    this.bus = bus;
    this.items = [];
    this._v = new THREE.Vector3();
  }

  clear() {
    for (const it of this.items) {
      this.scene.remove(it.group);
    }
    this.items.length = 0;
  }

  reset() {
    for (const it of this.items) {
      it.reset?.();
    }
  }

  spawn(e) {
    switch (e.type) {
      case 'carCrossing': this._spawnCarCrossing(e); break;
      case 'pedestrian':  this._spawnPedestrian(e); break;
      case 'dog':         this._spawnDog(e); break;
      case 'movingTruck': this._spawnMovingTruck(e); break;
      default: break;
    }
  }

  _mat(color, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
  }

  // 1. Auto que cruza la calle cuando el jugador se acerca
  _spawnCarCrossing(e) {
    const group = new THREE.Group();
    const bodyColor = [0xe74c3c, 0xf39c12, 0x2ecc71, 0x9b59b6][Math.floor(e.s) % 4];
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 2.0), this._mat(bodyColor, { metalness: 0.45, roughness: 0.35 }));
    body.position.y = 0.65;
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 1.8), this._mat(0x1f2833, { metalness: 0.7, roughness: 0.2 }));
    cabin.position.y = 1.32;
    cabin.castShadow = true;
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3a1 });
    const dir = e.dir ?? 1;
    for (const lz of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.32), lightMat);
      hl.position.set(dir * 2.12, 0.68, lz);
      group.add(hl);
    }
    group.add(body, cabin);
    this.scene.add(group);

    const halfW = this.track.widthAt(e.s) / 2;
    const startX = -dir * (halfW + 3.2);
    const speed = e.speed ?? 8.5;
    const triggerAt = e.triggerAt ?? (e.s - 36);
    const collider = this.collision.addDynamic(makeBox('SOLID', startX, 0, -e.s, 4.0, 1.5, 2.0));

    const syncTransform = (playerS = 0) => {
      updateBox(collider, item.x, 0, -item.s);
      this.track.toWorld(item.s, item.x, this.track.heightAt(item.s), group.position);
      group.rotation.y = this.track.yawAt(item.s);
      group.visible = Math.abs(item.s - playerS) < 220;
    };

    const item = {
      group,
      s: e.s,
      x: startX,
      dir,
      speed,
      triggerAt,
      triggered: false,
      halfW,
      collider,
      reset() {
        this.x = startX;
        this.triggered = false;
        syncTransform(0);
      },
      update: (dt, time, playerS) => {
        if (dt > 0) {
          if (!item.triggered && playerS >= item.triggerAt) {
            item.triggered = true;
          }
          if (item.triggered) {
            item.x += item.dir * item.speed * dt;
            const limit = item.halfW + 4.5;
            if (item.dir > 0 && item.x > limit) item.x = -limit;
            if (item.dir < 0 && item.x < -limit) item.x = limit;
          }
        }
        syncTransform(playerS);
      },
    };
    item.reset();
    this.items.push(item);
  }

  // 2. Peatón que camina de lado a lado de la calzada
  _spawnPedestrian(e) {
    const group = new THREE.Group();
    const shirtColor = [0x3498db, 0xe67e22, 0x1abc9c, 0x9b59b6][Math.floor(e.s) % 4];
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 6, 12), this._mat(shirtColor));
    torso.position.y = 1.05;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 12), this._mat(0xf1c27d));
    head.position.y = 1.62;
    head.castShadow = true;
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.45, 4, 8), this._mat(0x2c3e50));
    const legR = legL.clone();
    legL.position.set(-0.1, 0.42, 0);
    legR.position.set(0.1, 0.42, 0);
    group.add(torso, head, legL, legR);
    this.scene.add(group);

    const amp = e.range ?? (this.track.widthAt(e.s) / 2 - 1.0);
    const speed = e.speed ?? 1.8;
    const phase = e.phase ?? (e.s * 0.15);
    const collider = this.collision.addDynamic(makeBox('SOLID', 0, 0, -e.s, 0.7, 1.7, 0.7));

    const item = {
      group,
      s: e.s,
      collider,
      reset() {
        this.update(0, 0, 0);
      },
      update: (dt, time, playerS) => {
        const arg = time * speed + phase;
        const x = Math.sin(arg) * amp;
        const dir = Math.cos(arg) >= 0 ? 1 : -1;
        updateBox(collider, x, 0, -e.s);
        this.track.toWorld(e.s, x, this.track.heightAt(e.s), group.position);
        group.rotation.y = this.track.yawAt(e.s) + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        legL.rotation.x = Math.sin(time * 9) * 0.55;
        legR.rotation.x = -legL.rotation.x;
        group.visible = Math.abs(e.s - playerS) < 200;
      },
    };
    item.reset();
    this.items.push(item);
  }

  // 3. Perro que corre de lado a lado (se puede saltar por encima)
  _spawnDog(e) {
    const group = new THREE.Group();
    const fur = this._mat(0xb87333);
    const dark = this._mat(0x3b2314);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.38), fur);
    body.position.y = 0.44;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.34), fur);
    head.position.set(0.45, 0.64, 0);
    head.castShadow = true;
    const ears = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.42), dark);
    ears.position.set(0.42, 0.78, 0);
    const legs = [];
    for (const lx of [-0.3, 0.3]) {
      for (const lz of [-0.13, 0.13]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.11), dark);
        l.position.set(lx, 0.18, lz);
        group.add(l);
        legs.push(l);
      }
    }
    group.add(body, head, ears);
    this.scene.add(group);

    const amp = e.range ?? (this.track.widthAt(e.s) / 2 - 1.1);
    const speed = e.speed ?? 2.8;
    const phase = e.phase ?? (e.s * 0.2);
    const collider = this.collision.addDynamic(makeBox('LOW', 0, 0, -e.s, 0.9, 0.75, 0.7));

    const item = {
      group,
      s: e.s,
      collider,
      reset() {
        this.update(0, 0, 0);
      },
      update: (dt, time, playerS) => {
        const arg = time * speed + phase;
        const x = Math.sin(arg) * amp;
        const dir = Math.cos(arg) >= 0 ? 1 : -1;
        updateBox(collider, x, 0, -e.s);
        this.track.toWorld(e.s, x, this.track.heightAt(e.s), group.position);
        group.rotation.y = this.track.yawAt(e.s) + (dir > 0 ? 0 : Math.PI);
        legs.forEach((l, i) => { l.rotation.z = Math.sin(time * 14 + i * Math.PI * 0.5) * 0.5; });
        group.visible = Math.abs(e.s - playerS) < 200;
      },
    };
    item.reset();
    this.items.push(item);
  }

  // 4. Camión plataforma en movimiento con rampa trasera transitable
  _spawnMovingTruck(e) {
    const group = new THREE.Group();
    const W = 2.8, H = 1.9, BED_L = 7.0, RAMP_L = 4.2;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(W, H, BED_L), this._mat(0xecf0f1));
    bed.position.set(0, H / 2, 0);
    bed.castShadow = true;
    bed.receiveShadow = true;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.45, BED_L + 0.04), this._mat(COLORS.BLUE));
    stripe.position.set(0, 1.1, 0);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(W, 1.75, 1.8), this._mat(COLORS.YELLOW));
    cab.position.set(0, 0.88, -(BED_L / 2 + 0.95));
    cab.castShadow = true;

    const rampGeo = new THREE.BufferGeometry();
    const hw = W / 2, z0 = BED_L / 2, z1 = BED_L / 2 + RAMP_L;
    const verts = new Float32Array([
      -hw, H, z0,   hw, H, z0,   hw, 0.05, z1,
      -hw, H, z0,   hw, 0.05, z1, -hw, 0.05, z1,
    ]);
    rampGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    rampGeo.computeVertexNormals();
    const rampMesh = new THREE.Mesh(
      rampGeo,
      this._mat(COLORS.YELLOW, { side: THREE.DoubleSide, roughness: 0.4 })
    );
    rampMesh.receiveShadow = true;

    const riderPickups = [];
    const canSideMat = this._mat(0xffffff, { map: getCanTexture(), metalness: 0.55, roughness: 0.25 });
    const canCapMat = this._mat(0xdce4f0, { metalness: 0.8, roughness: 0.25 });
    for (let i = 0; i < 4; i++) {
      const localZ = 2.2 - i * 1.4;
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 18), [canSideMat, canCapMat, canCapMat]);
      cm.position.set(0, H + 0.65, localZ);
      group.add(cm);
      const col = this.collision.addDynamic(makePickup(e.x ?? 0, H + 0.65, -e.s0 + localZ, 0.75, {
        onCollect: () => {
          cm.visible = false;
          this.bus.emit(i === 3 ? 'goldCan:collected' : 'can:collected', {});
        },
      }));
      riderPickups.push({ mesh: cm, localZ, collider: col });
    }

    group.add(bed, stripe, cab, rampMesh);
    this.scene.add(group);

    const x = e.x ?? 0;
    const s0 = e.s0 ?? e.s;
    const s1 = e.s1 ?? (s0 + 180);
    const speed = e.speed ?? 9.2;
    const triggerAt = e.triggerAt ?? (s0 - 40);

    const bedCollider = this.collision.addDynamic(makeBox('SOLID', x, 0, -s0, W, H, BED_L));
    const rampCollider = this.collision.addDynamic(makeBox('RAMP', x, 0, -(s0 - (BED_L / 2 + RAMP_L / 2)), W, H, RAMP_L, {
      heightAt: (z) => {
        const zFront = -item.s + BED_L / 2;
        const t = 1 - Math.max(0, Math.min(1, (z - zFront) / RAMP_L));
        return t * H;
      },
    }));

    const item = {
      group,
      s: s0,
      x,
      moving: false,
      reset() {
        this.s = s0;
        this.moving = false;
        for (const rp of riderPickups) {
          rp.mesh.visible = true;
          rp.collider.active = true;
        }
        this._sync(0, 0);
      },
      _sync: (time, playerS = 0) => {
        updateBox(bedCollider, x, 0, -item.s);
        updateBox(rampCollider, x, 0, -(item.s - (BED_L / 2 + RAMP_L / 2)));
        for (const rp of riderPickups) {
          rp.mesh.rotation.y = time * 3.5;
          updatePickup(rp.collider, x, H + 0.65, -item.s + rp.localZ);
        }
        this.track.toWorld(item.s, x, this.track.heightAt(item.s), group.position);
        group.rotation.y = this.track.yawAt(item.s);
        group.visible = Math.abs(item.s - playerS) < 240;
      },
      update: (dt, time, playerS) => {
        if (dt > 0) {
          if (!item.moving && playerS >= triggerAt) item.moving = true;
          if (item.moving && item.s < s1) {
            item.s = Math.min(s1, item.s + speed * dt);
          }
        }
        item._sync(time, playerS);
      },
    };
    item.reset();
    this.items.push(item);
  }

  update(dt, time, playerS) {
    for (const it of this.items) {
      it.update(dt, time, playerS);
    }
  }
}
