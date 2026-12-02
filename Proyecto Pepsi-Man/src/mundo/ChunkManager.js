import * as THREE from 'three';

export const CHUNK_LEN = 40;

// Agrupa la geometría por tramos de 40 m y solo muestra los cercanos al jugador.
export class ChunkManager {
  constructor(scene, ahead = 240, behind = 60) {
    this.scene = scene;
    this.ahead = ahead;
    this.behind = behind;
    this.groups = new Map();
  }

  clear() {
    for (const g of this.groups.values()) {
      this.scene.remove(g);
    }
    this.groups.clear();
  }

  group(k) {
    let g = this.groups.get(k);
    if (!g) { g = new THREE.Group(); this.groups.set(k, g); this.scene.add(g); }
    return g;
  }

  add(obj, s) { this.group(Math.floor(s / CHUNK_LEN)).add(obj); }

  update(playerS) {
    for (const [k, g] of this.groups) {
      const a = k * CHUNK_LEN, b = a + CHUNK_LEN;
      g.visible = b > playerS - this.behind && a < playerS + this.ahead;
    }
  }
}
