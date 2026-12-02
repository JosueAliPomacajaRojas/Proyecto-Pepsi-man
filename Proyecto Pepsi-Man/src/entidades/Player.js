import * as THREE from 'three';
import { PHYS, PLAYER_BOX, GAME } from '../config.js';

export const State = {
  IDLE: 'IDLE',
  RUNNING: 'RUNNING',
  JUMPING: 'JUMPING',
  FALLING: 'FALLING',
  SLIDING: 'SLIDING',
  STUMBLING: 'STUMBLING',
  DEAD: 'DEAD',
  FINISHED: 'FINISHED',
};

export class Player {
  constructor(scene, collision, bus, level, model) {
    this.collision = collision;
    this.bus = bus;
    this.level = level;
    this.pos = new THREE.Vector3();
    this.mesh = new THREE.Group();
    this.mesh.add(model.root);
    scene.add(this.mesh);
    this.mixer = new THREE.AnimationMixer(model.root);
    this.actions = {};
    for (const clip of model.clips) {
      const action = this.mixer.clipAction(clip);
      if (['Jump', 'Slide', 'Stumble'].includes(clip.name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions[clip.name] = action;
    }
    this.currentAnim = null;
    this._box = {};
    bus.on('checkpoint:reached', (e) => { this.checkpointS = e.s; });
    bus.on('can:collected', () => {
      this.turboCharge = Math.min(100, this.turboCharge + GAME.TURBO_PER_CAN);
    });
    bus.on('goldCan:collected', () => {
      this.turboCharge = Math.min(100, this.turboCharge + GAME.TURBO_PER_GOLD_CAN);
    });
    bus.on('turbo:pickup', () => {
      this.turboCharge = 100;
      this.activateTurbo();
    });
    this.reset();
  }

  activateTurbo() {
    this.turboTimer = PHYS.TURBO_DURATION;
    this.turboCharge = 0;
    this._turboWas = true;
    this.bus.emit('turbo:start');
  }

  reset(idle = false) {
    this.checkpointS = 0;
    this.turboCharge = 0;
    this.respawn();
    this.pos.z = 0;
    this.invulnTimer = 0;
    if (idle) this.state = State.IDLE;
  }

  respawn() {
    const cpY = this.level.track ? this.level.track.heightAt(this.checkpointS) : 0;
    this.pos.set(0, cpY, -this.checkpointS);
    this.vx = 0; this.vy = 0;
    this.grounded = true;
    this.state = State.RUNNING;
    this.coyote = 0; this.jumpBuf = 0;
    this.slideTimer = 0; this.stumbleTimer = 0;
    if (this._turboWas) {
      this._turboWas = false;
      this.bus.emit('turbo:end');
    }
    this.turboTimer = 0;
    this.runTime = 0;
    this.finishSpeed = 0;
    this.jumpCut = false;
    this.lastRiseVy = 0;
    this.invulnTimer = PHYS.INVULN_TIME;
    this.phase = 0;
    this.time = 0;
    this.chaseCameraActive = false;
    this.forwardSpeed = this.level.baseSpeed;
  }

  startRun() {
    if (this.state === State.IDLE) {
      this.state = State.RUNNING;
    }
  }

  get sliding() { return this.slideTimer > 0; }
  get invulnerable() { return this.invulnTimer > 0; }
  get turboActive() { return this.turboTimer > 0; }
  get progress() { return Math.min(1, -this.pos.z / this.level.finishS); }

  getBox(out) {
    const h = this.sliding ? PLAYER_BOX.SLIDE_H : PLAYER_BOX.STAND_H;
    const hd = this.sliding ? 0.6 : PLAYER_BOX.HALF_D;
    out.minX = this.pos.x - PLAYER_BOX.HALF_W; out.maxX = this.pos.x + PLAYER_BOX.HALF_W;
    out.minY = this.pos.y; out.maxY = this.pos.y + h;
    out.minZ = this.pos.z - hd; out.maxZ = this.pos.z + hd;
    return out;
  }

  hit(collider) {
    if (this.invulnerable || this.state === State.DEAD || this.state === State.FINISHED) return;
    this.state = State.STUMBLING;
    this.stumbleTimer = PHYS.STUMBLE_TIME;
    this.invulnTimer = PHYS.INVULN_TIME;
    this.runTime = 0;
    this.turboTimer = 0;
    this.slideTimer = 0;
    this.vx = 0;
    this.bus.emit('player:hit', { collider });
  }

  kill() { this.state = State.DEAD; }

  fixedUpdate(dt, input) {
    if (this.state === State.DEAD || this.state === State.IDLE) return;
    this.time += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.turboTimer = Math.max(0, this.turboTimer - dt);
    if (this.turboTimer === 0 && this._turboWas) { this._turboWas = false; this.bus.emit('turbo:end'); }

    const finished = this.state === State.FINISHED;
    const stumbling = this.state === State.STUMBLING;
    const canControl = !finished && !stumbling;

    // --- Entrada ---
    if (canControl) {
      if (input.jumpDown) this.jumpBuf = PHYS.JUMP_BUFFER;
      if (input.slideDown) {
        if (this.grounded) {
          this.slideTimer = PHYS.SLIDE_DURATION;
          this.bus.emit('player:slide');
        } else {
          this.vy = PHYS.FAST_FALL_SPEED;
        }
      }
      if (input.turboDown && this.turboCharge >= 100 && !this.turboActive) {
        this.activateTurbo();
      }
    }
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    // --- Avance ---
    this.runTime += dt;
    let speed = Math.min(this.level.baseSpeed + PHYS.RUN_ACCEL * this.runTime, PHYS.RUN_SPEED_MAX);
    if (this.turboActive) speed *= PHYS.TURBO_MULT;
    if (stumbling) speed = this.level.baseSpeed * 0.4;
    if (finished) { this.finishSpeed *= Math.exp(-2.5 * dt); speed = this.finishSpeed; }
    this.forwardSpeed = speed;
    this.pos.z -= speed * dt;

    // --- Lateral (si la cámara es frontal en la persecución, invierte X para que Izq/Der en pantalla coincidan) ---
    const dirSign = this.chaseCameraActive ? -1 : 1;
    const target = canControl ? (input.x * dirSign) * PHYS.LATERAL_MAX_SPEED : 0;
    const rate = (target !== 0 && Math.sign(target) === Math.sign(this.vx || target)) ? PHYS.LATERAL_ACCEL : PHYS.LATERAL_DECEL;
    const dv = target - this.vx;
    this.vx += Math.sign(dv) * Math.min(Math.abs(dv), rate * dt);
    this.pos.x += this.vx * dt;
    const lim = this.level.halfWidthAt(-this.pos.z) - PLAYER_BOX.HALF_W;
    if (Math.abs(this.pos.x) > lim) { this.pos.x = Math.sign(this.pos.x) * lim; this.vx = 0; }

    // --- Salto ---
    if (canControl && this.jumpBuf > 0 && (this.grounded || this.coyote > 0)) {
      this.vy = PHYS.JUMP_VELOCITY;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuf = 0;
      this.slideTimer = 0;
      this.jumpCut = false;
      this.bus.emit('player:jump');
    }
    if (!input.jumpHeld && this.vy > 0 && !this.jumpCut && canControl) {
      this.vy *= PHYS.JUMP_CUT_MULT;
      this.jumpCut = true;
    }

    // --- Vertical ---
    const wasGrounded = this.grounded;
    const prevY = this.pos.y;
    this.vy += PHYS.GRAVITY * (this.vy < 0 ? PHYS.FALL_MULT : 1) * dt;
    this.pos.y += this.vy * dt;
    const g = this.collision.groundHeight(this.pos.x, this.pos.z, prevY, PLAYER_BOX.HALF_W, PLAYER_BOX.HALF_D, PHYS.STEP_TOLERANCE);
    if (this.pos.y <= g && this.vy <= 0) {
      this.pos.y = g;
      this.vy = 0;
      this.grounded = true;
      this.lastRiseVy = this.level.track.slopeAt(-this.pos.z) * speed;
      if (!wasGrounded) this.bus.emit('player:land');
    } else {
      this.grounded = false;
      if (wasGrounded && this.vy <= 0) {
        this.coyote = PHYS.COYOTE_TIME;
        if (this.lastRiseVy > 0) { this.vy = this.lastRiseVy; this.lastRiseVy = 0; }
      }
    }

    // --- Caída al vacío ---
    if (this.pos.y < PHYS.FALL_LIMIT_Y) {
      this.state = State.DEAD;
      this.bus.emit('player:fell');
      return;
    }

    // --- Colisiones y eventos ---
    if (!finished) this.collision.checkPlayer(this);

    // --- Estado ---
    if (this.state === State.STUMBLING) {
      this.stumbleTimer -= dt;
      if (this.stumbleTimer <= 0) this.state = State.RUNNING;
    }
    if (this.state !== State.STUMBLING && this.state !== State.FINISHED && this.state !== State.DEAD) {
      if (!this.grounded) this.state = this.vy > 0 ? State.JUMPING : State.FALLING;
      else this.state = this.sliding ? State.SLIDING : State.RUNNING;
    }

    // --- Meta ---
    if (this.state !== State.FINISHED && -this.pos.z >= this.level.finishS) {
      this.state = State.FINISHED;
      this.finishSpeed = speed;
      this.bus.emit('level:complete');
    }

    this.phase += speed * 0.9 * dt;
  }

  _play(name, fade = 0.1) {
    const next = this.actions[name];
    if (!next) return;
    const prev = this.currentAnim ? this.actions[this.currentAnim] : null;
    next.reset();
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
    this.currentAnim = name;
  }

  updateVisual(dt) {
    const m = this.mesh;
    const track = this.level.track;
    const trackS = -this.pos.z;
    track.toWorld(trackS, this.pos.x, this.pos.y, m.position);
    m.rotation.y = track.yawAt(trackS);
    m.visible = !(this.invulnTimer > 0 && this.state !== State.STUMBLING && Math.floor(this.time * 20) % 2 === 0);

    let name = 'Run';
    switch (this.state) {
      case State.IDLE: name = 'Idle'; break;
      case State.JUMPING: case State.FALLING: name = 'Jump'; break;
      case State.SLIDING: name = 'Slide'; break;
      case State.STUMBLING: case State.DEAD: name = 'Stumble'; break;
      case State.FINISHED: name = 'Victory'; break;
      default: break;
    }
    if (name !== this.currentAnim) this._play(name, name === 'Stumble' ? 0.05 : 0.1);
    if (name === 'Run') this.actions.Run.timeScale = Math.max(0.7, this.forwardSpeed / this.level.baseSpeed);
    this.mixer.update(dt);
  }
}
