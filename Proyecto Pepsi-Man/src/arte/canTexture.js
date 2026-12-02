import * as THREE from 'three';

let _cached = null;

// Textura para lata cilíndrica (proporción 512x212 ≈ circunferencia/altura del cilindro 2π*0.25 / 0.65,
// de modo que el círculo rojo se vea perfectamente redondo en 3D y no estirado).
export function getCanTexture() {
  if (_cached) return _cached;

  const W = 512, H = 212;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  // Cuerpo azul metálico con degradado vertical sutil
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0055B8');
  bg.addColorStop(0.5, '#003894');
  bg.addColorStop(1, '#00266B');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Bordes superior e inferior plateados de aluminio
  g.fillStyle = '#DCE4F0';
  g.fillRect(0, 0, W, 12);
  g.fillRect(0, H - 12, W, 12);

  // Dos círculos rojos opuestos (frente y reverso al girar la lata)
  for (const cx of [W * 0.25, W * 0.75]) {
    const cy = H * 0.5;
    // Aro blanco exterior fino para resaltar sobre el azul
    g.beginPath();
    g.arc(cx, cy, 66, 0, Math.PI * 2);
    g.fillStyle = '#FFFFFF';
    g.fill();

    // Círculo rojo principal
    g.beginPath();
    g.arc(cx, cy, 58, 0, Math.PI * 2);
    g.fillStyle = '#E4002B';
    g.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _cached = t;
  return t;
}
