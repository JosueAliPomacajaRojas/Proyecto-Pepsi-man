import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PHYS, GAME, CAMERA } from './config.js';
import { EventBus } from './nucleo/EventBus.js';
import { Input } from './nucleo/Input.js';
import { Loop } from './nucleo/Loop.js';
import { CollisionSystem } from './fisica/CollisionSystem.js';
import { LevelLoader } from './mundo/LevelLoader.js';
import { Player } from './entidades/Player.js';
import { CameraRig } from './camara/CameraRig.js';
import { HUD } from './interfaz/HUD.js';
import { Screens } from './interfaz/Screens.js';
import { loadInkaMan } from './nucleo/AssetLoader.js';
import { computeRank, recordLevelCompletion } from './nucleo/SaveData.js';
import { AudioManager } from './sonido/AudioManager.js';
import { ParticleSystem } from './efectos/Particles.js';
import { FloatingTextManager } from './efectos/FloatingText.js';
import level1 from './niveles/level1.js';
import level2 from './niveles/level2.js';

const ALL_LEVELS = [level1, level2];

// ---------- Renderer / escena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Mapa de reflejos (IBL) para que el traje cromado metálico de pepsiman.glb brille con realismo
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(CAMERA.FOV, innerWidth / innerHeight, 0.1, 400);

scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x6b8f5a, 1.1));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -25; sc.right = 25; sc.top = 25; sc.bottom = -25; sc.near = 1; sc.far = 100;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- Sistemas ----------
const bus = new EventBus();
const input = new Input(window);
const collision = new CollisionSystem();
const level = new LevelLoader(scene, collision, bus);
let currentLevelIndex = 0;
level.load(ALL_LEVELS[currentLevelIndex]);

const inkaModel = await loadInkaMan();
const player = new Player(scene, collision, bus, level, inkaModel);
const rig = new CameraRig(camera, level.track);
const audio = new AudioManager(bus);
const particles = new ParticleSystem(scene);
const floatingTexts = new FloatingTextManager(camera);
const _w = new THREE.Vector3();

// ---------- Estado de partida y pantallas ----------
const stats = { cans: 0, score: 0, lives: GAME.START_LIVES, elapsed: 0 };
// Modos: 'menu' | 'countdown' | 'playing' | 'paused' | 'results' | 'gameover'
let mode = 'menu';
let countdownTimer = 0;
let lastCountdownNum = '';
let goBannerTimer = 0;

function toggleMute() {
  const muted = audio.toggleMute();
  hud.setMuteIcon(muted);
  hud.toast(muted ? '🔇 AUDIO SILENCIADO' : '🔊 AUDIO ACTIVADO', 1.1);
}

const hud = new HUD(() => togglePause(), () => toggleMute());
const screens = new Screens(ALL_LEVELS, {
  onStartLevel: (idx) => startLevel(idx),
  onResume: () => togglePause(),
  onRestart: () => startLevel(currentLevelIndex),
  onMenu: () => goToMenu(),
});

function goToMenu() {
  mode = 'menu';
  loop.paused = false;
  audio.stopMusic();
  hud.setVisible(false);
  hud.hideCountdown();
  player.reset(true);
  rig.menuMode = true;
  rig.chaseMode = false;
  rig.snap(player);
  screens.show('menu');
}

function startLevel(index) {
  if (index !== currentLevelIndex) {
    currentLevelIndex = index;
    level.load(ALL_LEVELS[currentLevelIndex]);
    rig.setTrack(level.track);
  } else {
    level.reset();
  }
  stats.cans = 0;
  stats.score = 0;
  stats.lives = GAME.START_LIVES;
  stats.elapsed = 0;

  player.reset(true);
  rig.menuMode = false;
  rig.chaseMode = false;
  rig.snap(player);

  hud.setLevelInfo(level.data.name, level.totalCans);
  hud.setVisible(true);
  screens.hideAll();

  mode = 'countdown';
  countdownTimer = 2.25; // 3 (0.75s) -> 2 (0.75s) -> 1 (0.75s) -> ¡CORRE!
  lastCountdownNum = '';
  goBannerTimer = 0;
  loop.paused = false;
  audio.stopMusic();
}

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    loop.paused = true;
    screens.showPause(level.data.name);
  } else if (mode === 'paused') {
    mode = 'playing';
    loop.paused = false;
    screens.hideAll();
  }
}

function checkExtraLife(prevCans, newCans) {
  if (Math.floor(newCans / GAME.CANS_PER_LIFE) > Math.floor(prevCans / GAME.CANS_PER_LIFE)) {
    if (stats.lives < GAME.MAX_LIVES) {
      stats.lives++;
      bus.emit('player:extraLife');
      hud.toast('¡VIDA EXTRA! +1 ❤️');
    }
  }
}

bus.on('can:collected', (e) => {
  const prev = stats.cans;
  stats.cans++;
  const pts = GAME.CAN_POINTS * (player.turboActive ? 2 : 1);
  stats.score += pts;
  const wx = e?.wx ?? player.mesh.position.x;
  const wy = e?.wy ?? (player.mesh.position.y + 1.1);
  const wz = e?.wz ?? player.mesh.position.z;
  particles.burst(wx, wy, wz, 12, 0x1E78FF, 3.8);
  floatingTexts.spawn(wx, wy + 0.3, wz, `+${pts}`, '#66ccff', 1);
  checkExtraLife(prev, stats.cans);
});

bus.on('goldCan:collected', (e) => {
  const prev = stats.cans;
  stats.cans++;
  const pts = GAME.GOLD_CAN_POINTS * (player.turboActive ? 2 : 1);
  stats.score += pts;
  const wx = e?.wx ?? player.mesh.position.x;
  const wy = e?.wy ?? (player.mesh.position.y + 1.4);
  const wz = e?.wz ?? player.mesh.position.z;
  particles.burst(wx, wy, wz, 26, 0xFFE066, 5.5);
  floatingTexts.spawn(wx, wy + 0.4, wz, `+${pts} ★`, '#FFE066', 1.45);
  hud.toast(`¡LATA DORADA! +${pts} PTS`);
  checkExtraLife(prev, stats.cans);
});

bus.on('turbo:pickup', (e) => {
  const wx = e?.wx ?? player.mesh.position.x;
  const wy = e?.wy ?? (player.mesh.position.y + 1.2);
  const wz = e?.wz ?? player.mesh.position.z;
  particles.burst(wx, wy, wz, 24, 0x0066FF, 5.2);
  floatingTexts.spawn(wx, wy + 0.4, wz, '¡TURBO ×2!', '#66ccff', 1.35);
  hud.toast('¡SUPER TURBO! ×2 PUNTOS E IMÁN');
});

bus.on('turbo:start', () => {
  hud.toast('¡TURBO ×2 ACTIVADO!');
});

bus.on('checkpoint:reached', () => {
  hud.toast('✔ CHECKPOINT ALCANZADO');
});

function loseLife() {
  stats.lives--;
  bus.emit('player:lifeLost');
  if (stats.lives <= 0) {
    player.kill();
    audio.stopMusic();
    mode = 'gameover';
    screens.showGameOver({
      cans: stats.cans,
      totalCans: level.totalCans,
      score: stats.score,
      progressPct: Math.round(player.progress * 100),
    });
    return false;
  }
  return true;
}

bus.on('player:hit', () => {
  rig.shake();
  hud.flashDamage();
  const p = player.mesh.position;
  particles.burst(p.x, p.y + 1.0, p.z, 18, 0xE4002B, 4.5);
  loseLife();
});

bus.on('player:fell', () => {
  rig.shake(0.35, 0.35);
  hud.flashDamage();
  rig.chaseMode = false;
  player.chaseCameraActive = false;
  level.chaser?.reset();
  if (loseLife()) {
    level.moving?.reset();
    player.respawn();
    rig.snap(player);
    hud.toast('REAPARECIENDO EN CHECKPOINT');
  }
});

bus.on('chase:start', () => {
  rig.chaseMode = true;
  player.chaseCameraActive = true;
  rig.shake(0.35, 0.4);
  hud.toast('⚠️ ¡PERSECUCIÓN! ¡NO TROPIECES!', 2.4);
});

bus.on('chase:end', () => {
  rig.chaseMode = false;
  player.chaseCameraActive = false;
  rig.shake(0.45, 0.45);
  hud.toast('✔ ¡PERSEGUIDOR DETENIDO!', 2.0);
});

bus.on('player:crushed', () => {
  rig.shake(0.55, 0.5);
  hud.flashDamage(0.45);
  rig.chaseMode = false;
  player.chaseCameraActive = false;
  level.chaser?.reset();
  if (loseLife()) {
    player.respawn();
    hud.toast('¡APLASTADO! REINTENTANDO DESDE CHECKPOINT', 2.2);
  }
});

bus.on('level:complete', () => {
  mode = 'results';
  audio.stopMusic();
  const p = player.mesh.position;
  particles.burst(p.x, p.y + 1.5, p.z, 36, 0xFFD100, 6.0);
  const timeBonus = Math.max(0, Math.round((level.targetTime - stats.elapsed) * GAME.TIME_BONUS_PER_SEC));
  const lifeBonus = stats.lives * GAME.LIFE_BONUS;
  stats.score += timeBonus + lifeBonus;
  const rank = computeRank(stats.cans, level.totalCans, stats.lives);
  const nextIdx = currentLevelIndex + 1 < ALL_LEVELS.length ? currentLevelIndex + 1 : null;
  const nextId = nextIdx !== null ? ALL_LEVELS[nextIdx].id : null;

  const { isNewBest } = recordLevelCompletion(
    level.data.id,
    { score: stats.score, cans: stats.cans, totalCans: level.totalCans, time: stats.elapsed, rank },
    nextId,
  );

  screens.showResults({
    cans: stats.cans,
    totalCans: level.totalCans,
    elapsed: stats.elapsed,
    timeBonus,
    lifeBonus,
    totalScore: stats.score,
    rank,
    isNewBest,
    nextLevelIndex: nextIdx,
  });
});

// ---------- Bucle ----------
let time = 0;
const loop = new Loop(
  (dt) => {
    if (mode !== 'playing' && mode !== 'results') return;
    if (mode === 'playing') stats.elapsed += dt;
    player.fixedUpdate(dt, input);
    input.clearPlayerEdges();
  },
  (dt) => {
    if (input.restartDown && (mode === 'gameover' || mode === 'results' || mode === 'paused' || mode === 'playing')) {
      startLevel(currentLevelIndex);
    }
    if (input.pauseDown && (mode === 'playing' || mode === 'paused')) {
      togglePause();
    }
    if (input.muteDown) toggleMute();
    if (input.debugDown) level.debug.visible = !level.debug.visible;
    input.clearGameEdges();

    if (mode === 'countdown') {
      countdownTimer -= dt;
      const num = countdownTimer > 1.5 ? '3' : (countdownTimer > 0.75 ? '2' : (countdownTimer > 0 ? '1' : '¡CORRE!'));
      if (num !== lastCountdownNum) {
        lastCountdownNum = num;
        hud.showCountdown(num);
        audio.playCountdown(num === '¡CORRE!');
      }
      if (countdownTimer <= 0) {
        goBannerTimer = 0.55;
        player.startRun();
        audio.startMusic();
        mode = 'playing';
      }
    } else if (goBannerTimer > 0) {
      goBannerTimer -= dt;
      if (goBannerTimer <= 0) hud.hideCountdown();
    }

    time += dt;
    const simDt = (loop.paused || mode !== 'playing') ? 0 : dt;
    level.update(time, -player.pos.z, simDt, player);
    player.updateVisual(loop.paused ? 0 : dt);
    particles.update(loop.paused ? 0 : dt, player);
    floatingTexts.update(loop.paused ? 0 : dt);
    rig.update(dt, player);

    level.track.toWorld(-player.pos.z, 0, 0, _w);
    sun.target.position.copy(_w);
    sun.position.set(_w.x + 15, 30, _w.z + 10);

    if (mode !== 'menu') hud.update(dt, stats, player);
    renderer.render(scene, camera);
  },
  PHYS.FIXED_DT,
);

goToMenu();
loop.start();

// Útil para depurar desde la consola
window.__game = { player, level, collision, stats, bus, startLevel, goToMenu };
