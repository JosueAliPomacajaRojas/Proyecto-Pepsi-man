// Bucle con paso fijo de física (acumulador) y render a la frecuencia del monitor.
export class Loop {
  constructor(fixedUpdate, render, step) {
    this.fixedUpdate = fixedUpdate;
    this.render = render;
    this.step = step;
    this.acc = 0;
    this.last = 0;
    this.paused = false;
    this._tick = this._tick.bind(this);
  }
  start() {
    this.last = performance.now();
    requestAnimationFrame(this._tick);
  }
  _tick(now) {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.paused) {
      this.acc += dt;
      while (this.acc >= this.step) {
        this.fixedUpdate(this.step);
        this.acc -= this.step;
      }
    }
    this.render(dt);
    requestAnimationFrame(this._tick);
  }
}

