// Nivel 2 — Barrio en Obras (1200 m).
// Incluye obstáculos móviles (perros, peatones, autos que cruzan), camión plataforma en movimiento
// con rampa trasera transitable (350–600 m) y PERSECUCIÓN con cámara frontal (805–1150 m).
export default {
  id: 'level2',
  name: 'Nivel 2 — Barrio en Obras',
  subtitle: 'Atardecer en construcción · 1200 m',
  baseSpeed: 16,
  targetTime: 78,
  skyColor: 0xf29f5c,
  fog: [0xffbe85, 55, 195],
  chaser: {
    startS: 805,
    endS: 1150,
  },
  segments: [
    { type: 'straight', length: 200, width: 9 },             // 0–200: calle residencial
    { type: 'straight', length: 150, width: 9 },             // 200–350: zona de obra y zanjas
    { type: 'curve', length: 120, width: 9, angle: -40 },    // 350–470: curva S derecha (camión móvil)
    { type: 'curve', length: 130, width: 9, angle: 40 },     // 470–600: curva S izquierda
    { type: 'straight', length: 200, width: 6 },             // 600–800: vía estrecha con barreras alternadas
    { type: 'straight', length: 400, width: 9 },             // 800–1200: PERSECUCIÓN (805–1150) + recta final
  ],
  entities: [
    // ---- 0–200: Calle residencial con perros, peatones y autos que cruzan ----
    { s: 15, type: 'sign', text: 'BARRIO EN OBRAS' },
    { s: 25, x: -2.2, type: 'canLine', count: 7, spacing: 2 },
    { s: 45, type: 'dog', speed: 3.0 },
    { s: 55, x: 2.2, type: 'canLine', count: 7, spacing: 2 },
    { s: 75, type: 'carCrossing', dir: 1, speed: 9.5, triggerAt: 42 },
    { s: 95, x: 0, type: 'fence', width: 9 },
    { s: 95, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 115, type: 'dog', speed: 3.3 },
    { s: 130, x: 0, type: 'bar' },
    { s: 148, type: 'pedestrian', speed: 2.2 },
    { s: 165, type: 'carCrossing', dir: -1, speed: 10, triggerAt: 132 },
    { s: 182, x: 0, type: 'canLine', count: 6, spacing: 1.8 },

    // ---- 200–350: Zona de obra con zanjas ----
    { s: 196, type: 'checkpoint' },
    { s: 205, type: 'sign', text: '¡ZONA DE ZANJAS!' },
    { s: 215, type: 'pit', length: 6.5 },
    { s: 218.25, x: 0, type: 'canArc', count: 5, spacing: 1.1, height: 1.8, startOffset: -2.2 },
    { s: 242, x: 0, type: 'bar' },
    { s: 262, type: 'pit', length: 6.5 },
    { s: 265.25, x: 0, type: 'canArc', count: 5, spacing: 1.1, height: 1.9, startOffset: -2.2 },
    { s: 290, x: 0, type: 'fence', width: 9 },
    { s: 315, type: 'pit', length: 7.0 },
    { s: 318.5, x: 0, y: 2.6, type: 'goldCan' },
    { s: 334, x: 0, y: 1.1, type: 'turboPickup' },
    { s: 350, type: 'checkpoint' },

    // ---- 350–600: Curvas en S + Camión plataforma en movimiento ----
    { s: 362, type: 'sign', text: '¡SUBE AL CAMIÓN!' },
    { s: 382, x: 0, type: 'movingTruck', s0: 382, s1: 540, speed: 8.8, triggerAt: 345 },
    { s: 410, x: -3.0, type: 'canLine', count: 8, spacing: 2 },
    { s: 445, x: 3.0, type: 'canLine', count: 8, spacing: 2 },
    { s: 485, type: 'carCrossing', dir: 1, speed: 9.0, triggerAt: 450 },
    { s: 520, x: -2.8, type: 'cone' },
    { s: 520, x: 2.8, type: 'cone' },
    { s: 555, x: 0, type: 'bar' },
    { s: 575, x: 0, type: 'fence', width: 9 },
    { s: 575, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },

    // ---- 600–800: Vía estrecha (ancho 6 m) con barreras alternadas ----
    { s: 598, type: 'checkpoint' },
    { s: 605, type: 'sign', text: '¡VÍA ESTRECHA!' },
    { s: 625, x: -1.3, type: 'fence', width: 3 },
    { s: 625, x: 1.4, type: 'canLine', count: 4, spacing: 1.5 },
    { s: 645, x: 1.3, type: 'fence', width: 3 },
    { s: 645, x: -1.4, type: 'canLine', count: 4, spacing: 1.5 },
    { s: 668, x: 0, type: 'bar' },
    { s: 690, x: -1.3, type: 'fence', width: 3 },
    { s: 710, x: 1.3, type: 'fence', width: 3 },
    { s: 735, type: 'pit', length: 6.5 },
    { s: 738.25, x: 0, type: 'canArc', count: 5, spacing: 1.1, height: 1.8, startOffset: -2.2 },
    { s: 765, x: 0, type: 'bar' },
    { s: 785, x: 0, y: 1.1, type: 'turboPickup' },
    { s: 800, type: 'checkpoint' },

    // ---- 805–1150: ¡PERSECUCIÓN CON CÁMARA FRONTAL! ----
    { s: 806, type: 'sign', text: '¡CORRE POR TU VIDA!' },
    { s: 830, x: 0, type: 'canLine', count: 8, spacing: 2 },
    { s: 858, x: -2.2, type: 'cone' },
    { s: 858, x: 2.2, type: 'cone' },
    { s: 882, x: 0, type: 'fence', width: 9 },
    { s: 882, x: 0, type: 'canArc', count: 5, spacing: 1.2, height: 1.6, startOffset: -2.4 },
    { s: 912, x: 0, type: 'bar' },
    { s: 935, x: -2.0, type: 'canLine', count: 6, spacing: 2 },
    { s: 958, x: -2.4, type: 'fence', width: 4 },
    { s: 980, x: 2.4, type: 'fence', width: 4 },
    { s: 1005, x: 0, type: 'bar' },
    { s: 1028, x: 0, y: 1.1, type: 'turboPickup' },
    { s: 1045, x: 0, type: 'canLine', count: 8, spacing: 2 },
    { s: 1072, x: 0, type: 'fence', width: 9 },
    { s: 1098, x: 0, type: 'bar' },
    { s: 1122, x: -2.2, type: 'cone' },
    { s: 1122, x: 2.2, type: 'cone' },
    { s: 1138, x: 0, y: 1.3, type: 'goldCan' },

    // ---- 1150–1200: Fin de la persecución + Lluvia de latas a la Meta ----
    { s: 1152, type: 'sign', text: '¡RECTA FINAL!' },
    { s: 1156, x: -3, type: 'canLine', count: 16, spacing: 2.4 },
    { s: 1156, x: -1, type: 'canLine', count: 16, spacing: 2.4 },
    { s: 1156, x: 1, type: 'canLine', count: 16, spacing: 2.4 },
    { s: 1156, x: 3, type: 'canLine', count: 16, spacing: 2.4 },
  ],
};
