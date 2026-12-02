// Nivel 1 — Avenida Principal (900 m). Formato data-driven (GAME_DESIGN.md §7).
// s = distancia desde la salida. x = lateral (0 = centro, ± hasta ancho/2).
// Nota: los obstáculos con colisión van en tramos planos (no sobre la rampa).
// Los autos que cruzan y peatones móviles llegan en la Fase 6.
export default {
  id: 'level1',
  name: 'Nivel 1 — Avenida Principal',
  subtitle: 'Mediodía en el centro · 900 m',
  baseSpeed: 14,
  targetTime: 65,
  skyColor: 0x87ceeb,
  fog: [0xbfe3ff, 60, 200],
  segments: [
    { type: 'straight', length: 300, width: 9 },            // 0–300
    { type: 'curve', length: 150, width: 9, angle: 45 },     // 300–450 (izquierda)
    { type: 'straight', length: 70, width: 9 },              // 450–520
    { type: 'ramp', length: 12, width: 9, height: 2.4 },     // 520–532
    { type: 'straight', length: 68, width: 9 },              // 532–600
    { type: 'curve', length: 100, width: 9, angle: -30 },    // 600–700 (derecha)
    { type: 'straight', length: 200, width: 9 },             // 700–900
  ],
  entities: [
    // ---- 0–80: tutorial ----
    { s: 15, type: 'sign', text: '← →  MOVER' },
    { s: 25, x: 0, type: 'canLine', count: 8, spacing: 2 },
    { s: 40, x: -2.5, type: 'canLine', count: 6, spacing: 2 },
    { s: 50, type: 'sign', text: 'ESPACIO = SALTAR' },
    { s: 55, x: 2.5, type: 'canLine', count: 6, spacing: 2 },

    // ---- 80–200: saltos ----
    { s: 85, x: -2, type: 'cone' },
    { s: 85, x: 2, type: 'cone' },
    { s: 100, x: 0, type: 'fence', width: 9 },
    { s: 100, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 120, x: 0, type: 'fence', width: 9 },
    { s: 120, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 140, x: 0, type: 'cone' },
    { s: 150, x: -3, type: 'cone' },
    { s: 150, x: 3, type: 'cone' },
    { s: 160, x: 0, type: 'fence', width: 9 },
    { s: 160, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 180, type: 'sign', text: 'S = DESLIZAR' },

    // ---- 200–300: deslizar ----
    { s: 197, x: 0, type: 'canLine', count: 5, spacing: 1.5, y: 0.6 },
    { s: 205, x: 0, type: 'bar' },
    { s: 230, x: 0, type: 'bar' },
    { s: 252, x: 0, type: 'canLine', count: 5, spacing: 1.5, y: 0.6 },
    { s: 260, x: 0, type: 'bar' },
    { s: 280, x: 0, type: 'bar' },
    { s: 288, x: 0, type: 'fence', width: 9 },
    { s: 300, type: 'checkpoint' },

    // ---- 300–450: curva a la izquierda con autos estacionados ----
    { s: 310, x: 0, type: 'canLine', count: 8, spacing: 2 },
    { s: 325, x: -3.3, type: 'car' },
    { s: 345, x: 3.3, type: 'car' },
    { s: 345, x: -1, type: 'canLine', count: 6, spacing: 2 },
    { s: 356, type: 'pedestrian', speed: 1.8 },
    { s: 365, x: -3.3, type: 'car' },
    { s: 385, x: 3.3, type: 'car' },
    { s: 385, x: 0, type: 'canLine', count: 6, spacing: 2 },
    { s: 398, type: 'pedestrian', speed: 2.0 },
    { s: 410, x: 0, type: 'cone' },
    { s: 420, x: -2.5, type: 'cone' },
    { s: 420, x: 2.5, type: 'cone' },
    { s: 430, x: 0, type: 'canLine', count: 8, spacing: 1.5 },

    // ---- 450–600: autos que cruzan, rampa y camión ----
    { s: 462, x: 0, type: 'fence', width: 9 },
    { s: 462, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 480, type: 'carCrossing', dir: 1, speed: 9, triggerAt: 450 },
    { s: 495, x: 2.6, type: 'car' },
    { s: 506, type: 'carCrossing', dir: -1, speed: 9.5, triggerAt: 476 },
    { s: 509, x: 0, type: 'canLine', count: 5, spacing: 1.5, y: 0.9 },
    // rampa 520–532: lanza al jugador; latas en el aire + Lata Dorada
    { s: 533, x: 0, type: 'canLine', count: 3, spacing: 1.2, y: 3.3 },
    { s: 537, x: 0, y: 3.5, type: 'goldCan' },
    { s: 565, x: 0, type: 'truck' },
    { s: 562, x: 0, type: 'canLine', count: 3, spacing: 1.5, y: 2.95 },
    { s: 566.5, x: 0, y: 3.1, type: 'goldCan' },
    { s: 585, x: 0, type: 'fence', width: 9 },
    { s: 600, type: 'checkpoint' },

    // ---- 600–700: curva a la derecha ----
    { s: 615, x: 0, type: 'fence', width: 9 },
    { s: 630, x: -2, type: 'cone' },
    { s: 640, x: 2, type: 'cone' },
    { s: 646, x: 0, y: 1.1, type: 'turboPickup' },
    { s: 650, x: 0, type: 'canLine', count: 6, spacing: 1.5 },
    { s: 665, x: 0, type: 'bar' },
    { s: 685, x: 0, type: 'fence', width: 9 },
    { s: 685, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },

    // ---- 700–900: combinado final ----
    { s: 720, type: 'pit', length: 6.5 },
    { s: 723.25, x: 0, type: 'canArc', count: 5, spacing: 1.1, height: 1.8, startOffset: -2.2 },
    { s: 745, x: -2.5, type: 'cone' },
    { s: 745, x: 2.5, type: 'cone' },
    { s: 762, x: 0, type: 'bar' },
    { s: 780, x: 0, type: 'fence', width: 9 },
    { s: 790, x: 0, type: 'canLine', count: 4, spacing: 1.5, y: 0.6 },
    { s: 800, type: 'pit', length: 7.0 },
    { s: 803.5, x: 0, type: 'canArc', count: 6, spacing: 1.1, height: 1.8, startOffset: -2.75 },
    { s: 825, x: 0, type: 'bar' },
    { s: 836, x: 0, y: 1.1, type: 'turboPickup' },
    // lluvia de latas hacia la meta
    { s: 845, x: -3, type: 'canLine', count: 18, spacing: 2.5 },
    { s: 845, x: -1, type: 'canLine', count: 18, spacing: 2.5 },
    { s: 845, x: 1, type: 'canLine', count: 18, spacing: 2.5 },
    { s: 845, x: 3, type: 'canLine', count: 18, spacing: 2.5 },
  ],
};
