import * as THREE from 'three';
import { COLORS } from '../config.js';
import { State } from './Player.js';

function rollerTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4a4e54';
  g.fillRect(0, 0, 512, 256);
  // Franjas diagonales amarillas y negras de peligro
  g.fillStyle = '#FFD100';
  for (let i = -256; i < 512; i += 48) {
    g.beginPath();
    g.moveTo(i, 0); g.lineTo(i + 24, 0); g.lineTo(i + 120, 64); g.lineTo(i + 96, 64);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(i, 192); g.lineTo(i + 24, 192); g.lineTo(i + 120, 256); g.lineTo(i + 96, 256);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#0033A0';
  g.fillRect(0, 96, 512, 64);
  g.fillStyle = '#FFD100';
  g.font = 'bold 42px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('PELIGRO · OBRA', 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Chaser {
  constructor(scene, track, bus, config) {
    this.scene = scene;
    this.track = track;
    this.bus = bus;
    this.startS = config.startS ?? 805;
    this.endS = config.endS ?? 1150;
    this.baseSpeed = config.baseSpeed ?? 16;

    this.group = new THREE.Group();
    this.drum = new THREE.Group();
    this.group.add(this.drum);

    // Tambor gigante mezclador/rodillo de cemento (7.2 m de ancho, 2.2 m de radio)
    const cylGeo = new THREE.CylinderGeometry(2.15, 2.15, 7.2, 24);
    cylGeo.rotateZ(Math.PI / 2);
    const cylMat = new THREE.MeshStandardMaterial({
      map: rollerTexture(),
      roughness: 0.45,
      metalness: 0.55,
    });
    const drumMesh = new THREE.Mesh(cylGeo, cylMat);
    drumMesh.castShadow = true;
    this.drum.add(drumMesh);

    // Anillos de acero sobresalientes
    const ringGeo = new THREE.TorusGeometry(2.22, 0.14, 10, 24);
    ringGeo.rotateY(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({ color: COLORS.YELLOW, metalness: 0.8, roughness: 0.25 });
    for (const rx of [-2.8, 0, 2.8]) {
      const r = new THREE.Mesh(ringGeo, ringMat);
      r.position.x = rx;
      this.drum.add(r);
    }

    this.drum.position.y = 2.2;
    this.scene.add(this.group);
    this.reset();
  }

  destroy() {
    this.scene.remove(this.group);
  }

  reset() {
    this.active = false;
    this.finished = false;
    this.s = this.startS - 12;
    this.group.visible = false;
  }

  update(dt, player) {
    const playerS = -player.pos.z;

    if (!this.active && !this.finished && playerS >= this.startS && playerS < this.endS) {
      this.active = true;
      this.s = playerS - 7.8;
      this.group.visible = true;
      this.bus.emit('chase:start');
    }

    if (!this.active) return;

    if (playerS >= this.endS) {
      this.active = false;
      this.finished = true;
      this.s = this.endS - 2;
      this.track.toWorld(this.s, 0, this.track.heightAt(this.s), this.group.position);
      this.group.rotation.y = this.track.yawAt(this.s);
      this.bus.emit('chase:end');
      return;
    }

    // Avance del perseguidor: mantiene la tensión detrás del jugador y se acerca si tropieza
    const gap = playerS - this.s;
    let speed;
    if (player.state === State.STUMBLING) {
      speed = this.baseSpeed * 0.88; // se acerca rápido cuando tropiezas
    } else if (player.turboActive) {
      speed = player.forwardSpeed * 0.82; // el turbo te da ventaja
    } else {
      const targetGap = 7.2;
      speed = player.forwardSpeed + (gap - targetGap) * 1.8;
    }

    this.s += speed * dt;
    this.drum.rotation.x -= (speed / 2.15) * dt;

    this.track.toWorld(this.s, 0, this.track.heightAt(this.s), this.group.position);
    this.group.rotation.y = this.track.yawAt(this.s);

    // Si alcanza al jugador, lo aplasta
    if (this.s >= playerS - 1.35 && player.state !== State.DEAD && player.state !== State.FINISHED) {
      this.bus.emit('player:crushed');
    }
  }
}

