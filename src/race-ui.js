import { HEROES } from './characters.js';
import { createRaceScene } from './race-scene.js';

const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function assetBase() {
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
  return base.endsWith('/') ? base : `${base}/`;
}

function heroPortraitUrl(heroId, index) {
  const hero = HEROES.find(h => h.id === heroId) || HEROES[index % HEROES.length];
  return `${assetBase()}${hero.portrait}`;
}

export function createRaceView(players, myUserId, onAnswer, onReturn, reducedMotion = false, practiceMode = false, onExit = null) {
  const base = assetBase();
  const root = document.createElement('section');
  root.id = 'race-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '校園搞笑障礙賽');
  root.innerHTML = `
    <header class="race-head">
      <div class="race-title-wrap">
        <small class="race-eyebrow">${practiceMode ? '✦ 小遊戲練習場・成績不入帳' : '✦ 大溪校園嘉年華・全員搶答障礙賽'}</small>
        <h2>香蕉皮亂入！校慶搞笑障礙賽</h2>
      </div>
      ${practiceMode ? '<button type="button" id="practice-exit">返回練習場</button>' : onExit ? '<button type="button" id="battle-return-board">先看棋盤</button>' : ''}
      <strong id="race-state-label">${practiceMode ? '答對前進 2 格・先衝線完成練習' : '答對前進 2 格・先衝線奪 60 金幣'}</strong>
    </header>
    <div class="race-stage">
      <img class="race-bg-art" src="${base}art/race-arena-bg.jpg" alt="" aria-hidden="true">
      <canvas id="race-canvas" aria-label="3D 搞笑障礙賽跑道"></canvas>
    </div>
    <div class="race-panel">
      <div class="race-standings-wrap">
        <div class="race-section-cap">即時跑道名次</div>
        <div id="race-standings" class="race-standings"></div>
      </div>
      <div class="race-question">
        <h3 id="race-prompt">準備好挑戰數學快問快答！</h3>
        <div id="race-choices" class="race-choices"></div>
        <div id="race-feedback" class="race-feedback" role="status" aria-live="polite"></div>
      </div>
    </div>
  `;
  document.body.append(root);
  root.querySelector('#practice-exit')?.addEventListener('click', () => onExit?.());

  const scene = createRaceScene(root.querySelector('canvas'), players, reducedMotion, myUserId);
  let currentQuestion = null;
  let finished = false;
  let feedbackTimer = null;
  root.querySelector('#battle-return-board')?.addEventListener('click', () => finished ? onReturn?.() : onExit?.());

  root.querySelector('#race-choices').addEventListener('click', event => {
    const button = event.target.closest('[data-race-choice]');
    if (!button || !currentQuestion || finished) return;
    root.querySelectorAll('[data-race-choice]').forEach(b => { b.disabled = true; });
    onAnswer(currentQuestion.id, Number(button.dataset.raceChoice));
  });

  return {
    update(state) {
      scene.update(state.progress, state.status);
      const ranked = players
        .map((p, idx) => ({
          ...p,
          idx,
          step: Number(state.progress?.[p.userId]?.step) || 0,
        }))
        .sort((a, b) => b.step - a.step || a.idx - b.idx);

      root.querySelector('#race-standings').innerHTML = ranked.map((p, rank) => `
        <span class="race-chip ${p.userId === myUserId ? 'is-me' : ''}">
          <span class="race-rank">${rank + 1}</span>
          <img class="race-chip-avatar" src="${escapeHtml(heroPortraitUrl(p.heroId, p.idx))}" alt="" aria-hidden="true">
          <span class="race-chip-name">${escapeHtml(p.nickname)}</span>
          <b>${p.step}／10</b>
        </span>
      `).join('');

      if (state.status === 'finished' && !finished) {
        finished = true;
        if (root.querySelector('#battle-return-board')) root.querySelector('#battle-return-board').textContent = '返回棋盤';
        currentQuestion = null;
        const winner = players.find(p => p.userId === state.winner);
        const award = myUserId === state.winner ? 60 : myUserId === state.runnerUp ? 30 : state.roster?.includes(myUserId) ? 20 : 0;
        root.querySelector('#race-state-label').textContent = `${winner?.nickname || '選手'} 率先衝線！`;
        root.querySelector('#race-prompt').textContent = '頒獎時間！香蕉皮與全校一起鼓掌！';
        root.querySelector('#race-feedback').textContent = practiceMode
          ? '本次障礙賽練習完成；成績不加入對戰金幣或排行榜。'
          : award
          ? `你獲得 ${award} 金幣！冠軍 60、第二名 30、其他參賽者 20。`
          : '本場以觀眾身分替大家加油，等待下一場戰況！';
        root.querySelector('#race-choices').innerHTML = `<button type="button" class="race-return">${practiceMode ? '返回練習場' : '回到校園棋盤'}</button>`;
        root.querySelector('.race-return').onclick = onReturn;
      }
    },
    showQuestion(question) {
      if (finished) return;
      currentQuestion = question;
      root.querySelector('#race-prompt').textContent = question.prompt;
      root.querySelector('#race-prompt').dataset.questionId = String(question.id);
      root.querySelector('#race-choices').innerHTML = question.choices
        .map((choice, i) => `<button type="button" data-race-choice="${i}"><i>${i + 1}</i><span>${escapeHtml(choice)}</span></button>`)
        .join('');
    },
    feedback(message, tone = 'info') {
      const el = root.querySelector('#race-feedback');
      el.textContent = message;
      el.dataset.tone = tone;
      clearTimeout(feedbackTimer);
      el.classList.remove('is-pop');
      void el.offsetWidth;
      el.classList.add('is-pop');
      feedbackTimer = setTimeout(() => el.classList.remove('is-pop'), 500);
    },
    stumble() {
      scene.stumble(myUserId);
    },
    dispose() {
      clearTimeout(feedbackTimer);
      scene.dispose();
      root.remove();
    },
  };
}
