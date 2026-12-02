import { PHYS } from '../config.js';
import { formatTime } from '../nucleo/SaveData.js';

export class HUD {
  constructor(onPauseClick, onMuteClick) {
    this.root = document.getElementById('hud');
    this.help = document.getElementById('help');
    this.levelName = document.getElementById('hud-level-name');
    this.cans = document.getElementById('cans');
    this.cansTotal = document.getElementById('cans-total');
    this.score = document.getElementById('score');
    this.time = document.getElementById('time');
    this.lives = document.getElementById('hud-lives');
    this.turbo = document.getElementById('turbo-bar');
    this.turboLabel = document.getElementById('turbo-label');
    this.progress = document.getElementById('progress-bar');
    this.progressLabel = document.getElementById('progress-label');
    this.countdownEl = document.getElementById('countdown');
    this.toastEl = document.getElementById('toast');
    this.speedLines = document.getElementById('speed-lines');
    this.damageFlash = document.getElementById('damage-flash');
    this.muteBtn = document.getElementById('btn-hud-mute');

    this._toastTimer = 0;
    this._flashTimer = 0;

    document.getElementById('btn-hud-pause')?.addEventListener('click', () => {
      onPauseClick?.();
    });
    this.muteBtn?.addEventListener('click', () => {
      onMuteClick?.();
    });
  }

  setMuteIcon(muted) {
    if (this.muteBtn) this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  setVisible(v) {
    this.root.classList.toggle('hidden', !v);
    this.help.classList.toggle('hidden', !v);
    if (!v) this.speedLines.classList.add('hidden');
  }

  setLevelInfo(name, totalCans) {
    this.levelName.textContent = name.split('—')[0].trim().toUpperCase();
    this.cansTotal.textContent = totalCans;
  }

  showCountdown(text) {
    if (this.countdownEl.textContent !== String(text)) {
      this.countdownEl.textContent = text;
      this.countdownEl.style.animation = 'none';
      void this.countdownEl.offsetWidth;
      this.countdownEl.style.animation = '';
    }
    this.countdownEl.classList.remove('hidden');
  }

  hideCountdown() {
    this.countdownEl.classList.add('hidden');
  }

  toast(text, duration = 1.6) {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    this._toastTimer = duration;
  }

  flashDamage(duration = 0.28) {
    this.damageFlash.classList.remove('hidden');
    this._flashTimer = duration;
  }

  update(dt, stats, player) {
    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
    if (this._flashTimer > 0) {
      this._flashTimer -= dt;
      if (this._flashTimer <= 0) this.damageFlash.classList.add('hidden');
    }

    this.cans.textContent = stats.cans;
    this.score.textContent = stats.score;
    this.time.textContent = formatTime(stats.elapsed);
    this.lives.textContent = '❤'.repeat(Math.max(0, stats.lives)) + '♡'.repeat(Math.max(0, 5 - stats.lives));

    const t = player.turboActive ? (player.turboTimer / PHYS.TURBO_DURATION) * 100 : player.turboCharge;
    this.turbo.style.width = `${t}%`;
    const full = player.turboCharge >= 100 || player.turboActive;
    this.turbo.classList.toggle('full', full);
    this.turboLabel.textContent = player.turboActive
      ? '¡TURBO ×2 ACTIVO!'
      : (player.turboCharge >= 100 ? '¡TURBO LISTO! (Shift)' : `TURBO ${Math.floor(player.turboCharge)}%`);

    const pct = Math.round(player.progress * 100);
    this.progress.style.width = `${pct}%`;
    this.progressLabel.textContent = `META ${pct}%`;

    this.speedLines.classList.toggle('hidden', !player.turboActive);
  }
}
