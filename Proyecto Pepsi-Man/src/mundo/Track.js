// Pista: define la línea central (con curvas), el ancho y el relieve (rampas) en función de s.
// La lógica del juego usa coordenadas de pista (s = distancia, x = lateral, y = altura; z = -s).
// Solo el render convierte a mundo con toWorld().
//
// Segmentos: { type:'straight'|'curve'|'ramp', length, width, angle (curve, grados, + = izquierda), height (ramp) }
// Ramp: rampa de lanzamiento: sube linealmente `height` y cae de golpe al terminar.
export class Track {
  constructor(segments) {
    this.segments = [];
    let s = 0;
    for (const seg of segments) {
      this.segments.push({ width: 9, ...seg, s0: s, s1: s + seg.length });
      s += seg.length;
    }
    this.length = s;
    this.ds = 0.5;
    const N = Math.ceil(s / this.ds);
    this.N = N;
    this.X = new Float64Array(N + 1);
    this.Z = new Float64Array(N + 1);
    this.TH = new Float64Array(N + 1);
    let x = 0, z = 0, th = 0;
    for (let i = 0; i < N; i++) {
      const seg = this.segmentAt((i + 0.5) * this.ds);
      const rate = seg.type === 'curve' ? (seg.angle * Math.PI / 180) / seg.length : 0;
      const mid = th + rate * this.ds / 2;
      x += -Math.sin(mid) * this.ds;
      z += -Math.cos(mid) * this.ds;
      th += rate * this.ds;
      this.X[i + 1] = x; this.Z[i + 1] = z; this.TH[i + 1] = th;
    }
  }

  segmentAt(s) {
    const segs = this.segments;
    if (s < 0) return segs[0];
    for (const seg of segs) if (s >= seg.s0 && s < seg.s1) return seg;
    return segs[segs.length - 1];
  }

  widthAt(s) { return this.segmentAt(s).width; }

  heightAt(s) {
    if (s < 0 || s >= this.length) return 0;
    const seg = this.segmentAt(s);
    return seg.type === 'ramp' ? seg.height * (s - seg.s0) / seg.length : 0;
  }

  slopeAt(s) {
    if (s < 0 || s >= this.length) return 0;
    const seg = this.segmentAt(s);
    return seg.type === 'ramp' ? seg.height / seg.length : 0;
  }

  // Posición y rumbo de la línea central
  frame(s, out = {}) {
    if (s <= 0) { out.x = 0; out.z = -s; out.yaw = 0; return out; }
    const end = this.N * this.ds;
    if (s >= end) {
      const th = this.TH[this.N], d = s - end;
      out.x = this.X[this.N] - Math.sin(th) * d;
      out.z = this.Z[this.N] - Math.cos(th) * d;
      out.yaw = th;
      return out;
    }
    const f = s / this.ds, i = Math.floor(f), t = f - i;
    out.x = this.X[i] + (this.X[i + 1] - this.X[i]) * t;
    out.z = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * t;
    out.yaw = this.TH[i] + (this.TH[i + 1] - this.TH[i]) * t;
    return out;
  }

  yawAt(s) { return this.frame(s, this._f || (this._f = {})).yaw; }

  // (s, lateral x, altura y) → mundo. `out` debe tener .set(x,y,z) (p. ej. THREE.Vector3)
  toWorld(s, x, y, out) {
    const f = this.frame(s, this._f || (this._f = {}));
    return out.set(f.x + Math.cos(f.yaw) * x, y, f.z - Math.sin(f.yaw) * x);
  }
}

