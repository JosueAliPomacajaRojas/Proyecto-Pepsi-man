import * as THREE from 'three';
import { CAMERA } from '../config.js';

// La cámara se calcula en coordenadas de pista y se convierte a mundo (sigue las curvas).
// Incluye modo menú (órbita), modo normal (chase trasera) y modo persecución (cámara frontal mirando hacia atrás).
export class CameraRig {
  constructor(camera, track) {
    this.camera = camera;
    this.track = track;
    this.look = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this._shakeMax = 0.3;
    this.menuMode = false;
    this.chaseMode = false;
    this.orbitAngle = 0;
  }

  setTrack(track) {
    this.track = track;
  }

  snap(player) {
    this._targets(player);
    this.camera.position.copy(this.target);
    this.look.copy(this.lookTarget);
    this.camera.lookAt(this.look);
  }

  shake(amp = 0.3, time = 0.3) { this.shakeAmp = amp; this.shakeTime = time; this._shakeMax = time; }

  _targets(p) {
    const s = -p.pos.z;
    if (this.menuMode) {
      const r = 3.6;
      const ox = Math.sin(this.orbitAngle) * r;
      const oz = Math.cos(this.orbitAngle) * r;
      this.track.toWorld(s + oz, p.pos.x + ox, p.pos.y + 1.55, this.target);
      this.track.toWorld(s, p.pos.x, p.pos.y + 1.15, this.lookTarget);
      return;
    }
    if (this.chaseMode) {
      // Cámara frontal clásica estilo Pepsiman: delante del jugador mirando hacia él y al perseguidor detrás
      this.track.toWorld(s + 6.8, p.pos.x * 0.55, p.pos.y * 0.4 + 2.55, this.target);
      this.track.toWorld(s - 5.5, p.pos.x * 0.35, 1.45, this.lookTarget);
      return;
    }
    const [ox, oy, oz] = CAMERA.OFFSET;
    this.track.toWorld(s - oz, p.pos.x * 0.7 + ox, p.pos.y * 0.5 + oy, this.target);
    this.track.toWorld(s + CAMERA.LOOK_AHEAD, p.pos.x * 0.9, p.pos.y * 0.5 + 1, this.lookTarget);
  }

  update(dt, player) {
    if (this.menuMode) {
      this.orbitAngle += dt * 0.45;
    }
    this._targets(player);
    const k = 1 - Math.exp(-CAMERA.SMOOTH * dt);
    const cam = this.camera;
    cam.position.lerp(this.target, k);
    this.look.lerp(this.lookTarget, k);

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeTime / this._shakeMax);
      cam.position.x += (Math.random() - 0.5) * a;
      cam.position.y += (Math.random() - 0.5) * a;
    }
    cam.lookAt(this.look);

    const fov = player.turboActive ? CAMERA.FOV_TURBO : (this.chaseMode ? 70 : CAMERA.FOV);
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-5 * dt));
    cam.updateProjectionMatrix();
  }
}
