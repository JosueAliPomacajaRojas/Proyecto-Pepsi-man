import { loadSave, unlockAllLevels, formatTime } from '../nucleo/SaveData.js';

export class Screens {
  constructor(levels, callbacks) {
    this.levels = levels;
    this.cb = callbacks; // { onStartLevel(index), onResume(), onRestart(), onMenu() }

    this.panels = {
      menu: document.getElementById('screen-menu'),
      levels: document.getElementById('screen-levels'),
      pause: document.getElementById('screen-pause'),
      results: document.getElementById('screen-results'),
      gameover: document.getElementById('screen-gameover'),
      credits: document.getElementById('screen-credits'),
    };

    document.getElementById('btn-play-now').onclick = () => this.cb.onStartLevel(0);
    document.getElementById('btn-open-levels').onclick = () => this.showLevelSelect();
    document.getElementById('btn-open-credits').onclick = () => this.show('credits');
    document.getElementById('btn-credits-back').onclick = () => this.show('menu');
    document.getElementById('btn-levels-back').onclick = () => this.show('menu');
    document.getElementById('btn-unlock-all').onclick = () => {
      unlockAllLevels();
      this.showLevelSelect();
    };

    document.getElementById('btn-resume').onclick = () => this.cb.onResume();
    document.getElementById('btn-pause-restart').onclick = () => this.cb.onRestart();
    document.getElementById('btn-pause-menu').onclick = () => this.cb.onMenu();

    document.getElementById('btn-results-retry').onclick = () => this.cb.onRestart();
    document.getElementById('btn-results-menu').onclick = () => this.cb.onMenu();

    document.getElementById('btn-gameover-retry').onclick = () => this.cb.onRestart();
    document.getElementById('btn-gameover-menu').onclick = () => this.cb.onMenu();
  }

  show(name) {
    for (const [k, el] of Object.entries(this.panels)) {
      el.classList.toggle('hidden', k !== name);
    }
  }

  hideAll() {
    this.show('none');
  }

  showLevelSelect() {
    const save = loadSave();
    const container = document.getElementById('level-cards');
    container.innerHTML = '';

    this.levels.forEach((lvl, idx) => {
      const unlocked = Boolean(save.unlocked[lvl.id]);
      const rec = save.records[lvl.id];
      const card = document.createElement('div');
      card.className = `level-card ${unlocked ? '' : 'locked'}`;

      const meta = rec
        ? `Rango: <span class="rank-pill">${rec.bestRank}</span> · Récord: <b>${rec.bestScore}</b> pts<br/>Latas: <b>${rec.bestCans}/${rec.totalCans}</b> · Tiempo: <b>${formatTime(rec.bestTime)}</b>`
        : (unlocked ? 'Sin récord aún — ¡Corre a por tu rango S!' : '🔒 Completa el Nivel 1 para desbloquear');

      card.innerHTML = `
        <div>
          <h3>${lvl.name}</h3>
          <p>${lvl.subtitle || ''}</p>
          <div class="level-meta">${meta}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.className = 'btn primary small';
      btn.disabled = !unlocked;
      btn.textContent = unlocked ? '▶ Jugar Nivel' : '🔒 Bloqueado';
      btn.onclick = () => this.cb.onStartLevel(idx);
      card.appendChild(btn);
      container.appendChild(card);
    });

    const unlockBtn = document.getElementById('btn-unlock-all');
    unlockBtn.classList.toggle('hidden', Boolean(save.unlocked.level2));
    this.show('levels');
  }

  showPause(levelName) {
    document.getElementById('pause-level-title').textContent = levelName;
    this.show('pause');
  }

  showResults({ cans, totalCans, elapsed, timeBonus, lifeBonus, totalScore, rank, isNewBest, nextLevelIndex }) {
    document.getElementById('res-rank').textContent = rank;
    document.getElementById('res-cans').textContent = `${cans} / ${totalCans}`;
    document.getElementById('res-time').textContent = formatTime(elapsed);
    document.getElementById('res-time-bonus').textContent = `+${timeBonus}`;
    document.getElementById('res-life-bonus').textContent = `+${lifeBonus}`;
    document.getElementById('res-total').textContent = totalScore;
    document.getElementById('results-new-best').classList.toggle('hidden', !isNewBest);

    const nextBtn = document.getElementById('btn-next-level');
    if (nextLevelIndex !== null && nextLevelIndex < this.levels.length) {
      nextBtn.classList.remove('hidden');
      nextBtn.onclick = () => this.cb.onStartLevel(nextLevelIndex);
    } else {
      nextBtn.classList.add('hidden');
    }
    this.show('results');
  }

  showGameOver({ cans, totalCans, score, progressPct }) {
    document.getElementById('gameover-text').textContent =
      `Llegaste al ${progressPct}% del recorrido\nLatas: ${cans} / ${totalCans}  ·  Puntos: ${score}`;
    this.show('gameover');
  }
}

