// Teclado + mouse/táctil. Los "edges" de jugador se limpian tras cada paso de física;
// los de juego (pausa, reinicio, debug) los consume el render.
export class Input {
  constructor(target = window) {
    this.keys = new Set();
    this.pointerX = 0;
    this.jumpDown = false;
    this.slideDown = false;
    this.turboDown = false;
    this.pauseDown = false;
    this.restartDown = false;
    this.debugDown = false;
    this.muteDown = false;

    target.addEventListener('keydown', (e) => this._key(e, true));
    target.addEventListener('keyup', (e) => this._key(e, false));
    target.addEventListener('blur', () => this.keys.clear());

    // Puntero: arrastre horizontal = mover; swipe vertical = saltar/deslizar
    let start = null;
    target.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY, done: false }; });
    target.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      this.pointerX = Math.max(-1, Math.min(1, dx / 60));
      if (!start.done && dy < -40) { this.jumpDown = true; start.done = true; }
      if (!start.done && dy > 40) { this.slideDown = true; start.done = true; }
    });
    const end = () => { start = null; this.pointerX = 0; };
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  _key(e, down) {
    const k = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].includes(k)) e.preventDefault();
    if (down) {
      if (!e.repeat) {
        if (k === 'Space' || k === 'KeyW' || k === 'ArrowUp') this.jumpDown = true;
        if (k === 'KeyS' || k === 'ArrowDown') this.slideDown = true;
        if (k === 'ShiftLeft' || k === 'ShiftRight') this.turboDown = true;
        if (k === 'Escape' || k === 'KeyP') this.pauseDown = true;
        if (k === 'KeyR') this.restartDown = true;
        if (k === 'F1') this.debugDown = true;
        if (k === 'KeyM') this.muteDown = true;
      }
      this.keys.add(k);
    } else {
      this.keys.delete(k);
    }
  }

  get x() {
    const k = this.keys;
    const kb = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    return kb !== 0 ? kb : this.pointerX;
  }
  get jumpHeld() { const k = this.keys; return k.has('Space') || k.has('KeyW') || k.has('ArrowUp'); }

  clearPlayerEdges() { this.jumpDown = this.slideDown = this.turboDown = false; }
  clearGameEdges() { this.pauseDown = this.restartDown = this.debugDown = this.muteDown = false; }
}

