import * as THREE from 'three';

// Textos flotantes "+10", "+100", "¡TURBO!" proyectados desde la posición 3D a la pantalla.
export class FloatingTextManager {
  constructor(camera) {
    this.camera = camera;
    this.container = document.createElement('div');
    this.container.id = 'floating-texts';
    document.body.appendChild(this.container);
    this.items = [];
    this._v = new THREE.Vector3();
  }

  spawn(wx, wy, wz, text, color = '#FFD100', scale = 1) {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${Math.round(22 * scale)}px`;
    this.container.appendChild(el);
    this.items.push({
      el,
      wx, wy, wz,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      if (it.life <= 0) {
        it.el.remove();
        this.items.splice(i, 1);
        continue;
      }
      it.wy += 1.6 * dt;
      this._v.set(it.wx, it.wy, it.wz).project(this.camera);
      if (this._v.z > 1) {
        it.el.style.display = 'none';
        continue;
      }
      const x = (this._v.x * 0.5 + 0.5) * innerWidth;
      const y = (-this._v.y * 0.5 + 0.5) * innerHeight;
      const alpha = Math.min(1, (it.life / it.maxLife) * 1.4);
      it.el.style.display = 'block';
      it.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
      it.el.style.opacity = alpha.toFixed(2);
    }
  }
}

