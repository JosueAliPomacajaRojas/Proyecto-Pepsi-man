import { PHYS, PLAYER_BOX } from '../config.js';

// Colisiones AABB con broadphase por chunks de 20 m + lista dinámica para móviles (GAME_DESIGN.md §5).
// Tipos: SOLID, LOW, HIGH, PLATFORM, RAMP, PIT, PICKUP, TRIGGER
export const CHUNK = 20;

export function makeBox(type, cx, y0, cz, w, h, d, extra = {}) {
  return {
    type,
    cx, y0, cz, w, h, d,
    min: { x: cx - w / 2, y: y0, z: cz - d / 2 },
    max: { x: cx + w / 2, y: y0 + h, z: cz + d / 2 },
    active: true,
    ...extra,
  };
}

export function updateBox(box, cx, y0, cz) {
  box.cx = cx; box.y0 = y0; box.cz = cz;
  box.min.x = cx - box.w / 2; box.max.x = cx + box.w / 2;
  box.min.y = y0;             box.max.y = y0 + box.h;
  box.min.z = cz - box.d / 2; box.max.z = cz + box.d / 2;
}

export function makePickup(x, y, z, radius, extra = {}) {
  return {
    type: 'PICKUP',
    center: { x, y, z },
    radius,
    min: { x: x - radius, y: y - radius, z: z - radius },
    max: { x: x + radius, y: y + radius, z: z + radius },
    active: true,
    ...extra,
  };
}

export function updatePickup(p, x, y, z) {
  p.center.x = x; p.center.y = y; p.center.z = z;
  p.min.x = x - p.radius; p.max.x = x + p.radius;
  p.min.y = y - p.radius; p.max.y = y + p.radius;
  p.min.z = z - p.radius; p.max.z = z + p.radius;
}

export class CollisionSystem {
  constructor() {
    this.chunks = new Map();
    this.all = [];
    this.dynamic = [];
    this._stamp = 0;
    this._out = [];
    this._box = {};
    this.baseHeight = () => 0;
  }

  clear() {
    this.chunks.clear();
    this.all.length = 0;
    this.dynamic.length = 0;
    this._stamp = 0;
  }

  add(c) {
    c._stamp = 0;
    const a = Math.floor(-c.max.z / CHUNK);
    const b = Math.floor(-c.min.z / CHUNK);
    for (let k = a; k <= b; k++) {
      if (!this.chunks.has(k)) this.chunks.set(k, []);
      this.chunks.get(k).push(c);
    }
    this.all.push(c);
    return c;
  }

  addDynamic(c) {
    c._stamp = 0;
    this.dynamic.push(c);
    this.all.push(c);
    return c;
  }

  nearby(z) {
    const k = Math.floor(-z / CHUNK);
    const out = this._out;
    out.length = 0;
    this._stamp++;
    for (let kk = k - 1; kk <= k + 1; kk++) {
      const list = this.chunks.get(kk);
      if (!list) continue;
      for (const c of list) {
        if (c._stamp !== this._stamp) { c._stamp = this._stamp; out.push(c); }
      }
    }
    for (const c of this.dynamic) {
      if (c._stamp !== this._stamp && Math.abs(c.cz !== undefined ? c.cz - z : c.center.z - z) < 35) {
        c._stamp = this._stamp;
        out.push(c);
      }
    }
    return out;
  }

  // Altura del suelo bajo el jugador. -Infinity si está sobre un hueco o si ya cayó por debajo de la calzada.
  groundHeight(x, z, prevY, hw, hd, tolerance) {
    let inPit = false;
    let best = -Infinity;
    for (const c of this.nearby(z)) {
      if (!c.active) continue;
      if (c.type === 'PIT') {
        if (z > c.min.z && z < c.max.z) inPit = true;
        continue;
      }
      if (c.type === 'RAMP') {
        if (x + hw > c.min.x && x - hw < c.max.x && z + hd > c.min.z && z - hd < c.max.z) {
          const ry = c.heightAt ? c.heightAt(z) : c.max.y;
          if (ry <= prevY + 0.55 && ry > best) best = ry;
        }
        continue;
      }
      if (c.type !== 'SOLID' && c.type !== 'PLATFORM') continue;
      if (x + hw > c.min.x && x - hw < c.max.x && z + hd > c.min.z && z - hd < c.max.z) {
        if (c.max.y <= prevY + tolerance && c.max.y > best) best = c.max.y;
      }
    }
    if (!inPit) {
      const roadY = this.baseHeight(z);
      // Solo puede apoyar los pies en la calzada si venía por encima/al ras de ella.
      // Si ya cayó dentro de un hueco (prevY < roadY - tolerance), NO sube de golpe de vuelta a la calle.
      if (prevY + tolerance >= roadY && roadY > best) {
        best = roadY;
      }
    }
    return best;
  }

  // Resuelve interacciones del jugador con pickups, triggers y obstáculos.
  checkPlayer(player) {
    const b = player.getBox(this._box);
    const magnetR = player.turboActive ? PHYS.TURBO_MAGNET_RADIUS : 0;
    for (const c of this.nearby(player.pos.z)) {
      if (!c.active) continue;
      switch (c.type) {
        case 'PICKUP': {
          const r = Math.max(c.radius, magnetR);
          const cx = Math.max(b.minX, Math.min(c.center.x, b.maxX));
          const cy = Math.max(b.minY, Math.min(c.center.y, b.maxY));
          const cz = Math.max(b.minZ, Math.min(c.center.z, b.maxZ));
          const dx = cx - c.center.x, dy = cy - c.center.y, dz = cz - c.center.z;
          if (dx * dx + dy * dy + dz * dz <= r * r) {
            c.active = false;
            c.onCollect?.(c);
          }
          break;
        }
        case 'TRIGGER':
          if (overlap(b, c, 0)) { c.active = false; c.onEnter?.(c); }
          break;
        case 'SOLID':
        case 'LOW':
        case 'HIGH': {
          if (player.invulnerable) break;
          if (!overlap(b, c, 0.08)) break;
          const px = Math.min(b.maxX, c.max.x) - Math.max(b.minX, c.min.x);
          const pz = Math.min(b.maxZ, c.max.z) - Math.max(b.minZ, c.min.z);
          if (px < pz) {
            const dir = player.pos.x < (c.min.x + c.max.x) / 2 ? -1 : 1;
            player.pos.x += dir * px;
            player.vx = 0;
          } else {
            player.hit(c);
          }
          break;
        }
        case 'PIT': {
          // Si ya cayó bajo el borde del hueco, la pared frontal de la zanja frena su avance en Z
          // para que caiga dentro del hueco sin atravesar la pared subterránea.
          const roadY = this.baseHeight(c.min.z);
          if (
            player.pos.y < roadY - 0.25 &&
            player.pos.z - PLAYER_BOX.HALF_D < c.min.z &&
            player.pos.z + PLAYER_BOX.HALF_D > c.min.z - 2.5
          ) {
            player.pos.z = c.min.z + PLAYER_BOX.HALF_D;
            player.forwardSpeed = 0;
          }
          break;
        }
        default: break; // PLATFORM, RAMP: solo afectan al suelo
      }
    }
  }
}

function overlap(b, c, topMargin) {
  return b.minX < c.max.x && b.maxX > c.min.x &&
         b.minZ < c.max.z && b.maxZ > c.min.z &&
         b.minY < c.max.y - topMargin && b.maxY > c.min.y;
}
