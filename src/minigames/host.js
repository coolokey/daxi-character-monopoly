import { playMinigameCue } from './sfx.js';

const esc = s => String(s).replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[ch]));

export function mountBoothMinigame({
  adapter,
  playerName = '玩家',
  hero = { color: '#f47935', accent: '#fff4df', name: '溪羽' },
  question = null,
  hasBoardShield = false,
  hasUmbrellaItem = false,
  seed = 1,
  reducedMotion = false,
  practiceMode = false,
  onSound = null,
  onActivateUmbrella = null,
  onComplete = null,
  onExit = null,
} = {}) {
  if (!adapter || typeof adapter.mount !== 'function') {
    throw new Error('缺少有效的小遊戲轉接器');
  }

  const root = document.createElement('section');
  root.id = 'minigame-host';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', adapter.title || '校園嘉年華攤位小遊戲');
  if (reducedMotion) root.classList.add('reduce-motion');

  const appEl = document.getElementById('app');
  const prevInert = Boolean(appEl?.inert);
  if (appEl) appEl.inert = true;

  const base = (
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL)
    || './'
  ).replace(/\/?$/, '/');

  let shielded = Boolean(hasBoardShield);
  let umbrellaAvailable = Boolean(hasUmbrellaItem && !shielded);
  let questionDone = !question || shielded;
  let solvedQuestionId = null;
  let firstTryCorrect = false;
  let started = false;
  let settled = false;
  let destroyed = false;
  let activeInstance = null;

  const sfx = cue => playMinigameCue(onSound, undefined, cue);

  const bgSrc = `${base}${String(adapter.stageBgPath || 'art/minigames/k13-stage.jpg').replace(/^\/+/, '')}`;
  root.innerHTML = `
    <header class="mg-head">
      <div>
        <small class="mg-eyebrow">${practiceMode ? '✦ 小遊戲練習場・成績不入帳' : esc(adapter.eyebrow || '✦ 大溪校慶嘉年華・探索攤位')}</small>
        <h2>${esc(adapter.title || '校園嘉年華小遊戲')}</h2>
      </div>
      ${practiceMode ? '<button type="button" id="practice-exit">返回練習場</button>' : onExit ? '<button type="button" id="battle-return-board">先看棋盤</button>' : ''}
      <div class="mg-head-meta">
        <span id="mg-shield-pill" class="mg-shield-pill ${shielded ? 'is-active' : ''}">${shielded ? '🛡️ 金品護盾：已啟動（＋10 🪙）' : '🛡️ 金品護盾：未啟動'}</span>
        <strong class="mg-player-tag">${esc(playerName)}・${esc(hero.name)}</strong>
      </div>
    </header>
    <div class="mg-stage">
      <img class="mg-bg-art" src="${bgSrc}" alt="" aria-hidden="true">
      <div id="mg-stage-body" class="mg-stage-body"></div>
    </div>
    <div class="mg-panel">
      <div id="mg-info-col" class="mg-info-col">
        <div class="mg-cap">${esc(adapter.controlsHint || '攤位說明與獎勵')}</div>
        ${adapter.legendHtml ? `<div class="mg-legend-row">${adapter.legendHtml}</div>` : ''}
        <div id="mg-ticker" class="mg-ticker" role="status" aria-live="polite">準備就緒，啟動挑戰贏取校慶金幣！</div>
      </div>
      <div id="mg-action-col" class="mg-action-col"></div>
    </div>
  `;
  document.body.append(root);
  root.querySelector('#practice-exit')?.addEventListener('click', () => onExit?.());
  root.querySelector('#battle-return-board')?.addEventListener('click', () => onExit?.());

  const stageEl = root.querySelector('#mg-stage-body');
  const infoEl = root.querySelector('#mg-info-col');
  const actionEl = root.querySelector('#mg-action-col');
  const preventContext = ev => ev.preventDefault();
  stageEl?.addEventListener('contextmenu', preventContext);

  const setTicker = (text, tone = 'info') => {
    const ticker = root.querySelector('#mg-ticker');
    if (!ticker) return;
    ticker.textContent = text;
    ticker.dataset.tone = tone;
  };

  const setShieldActive = active => {
    shielded = Boolean(active);
    if (shielded) umbrellaAvailable = false;
    const pill = root.querySelector('#mg-shield-pill');
    if (!pill) return;
    pill.classList.toggle('is-active', shielded);
    pill.textContent = shielded ? '🛡️ 金品護盾：已啟動（＋10 🪙）' : '🛡️ 金品護盾：未啟動';
    activeInstance?.onShieldChange?.(shielded);
  };

  const showResult = (result = {}) => {
    if (settled || destroyed) return;
    settled = true;
    const coins = Math.max(0, Number(result.coins) || 15);
    const shieldBonus = Math.max(0, Number(result.shieldBonus) || 0);
    const headline = result.label || '攤位挑戰完成！';
    const summary = practiceMode ? `本次取得 ${coins} 練習分；不加入對戰金幣、道具或排行榜。` : result.summary || (
      result.grantItem
        ? `獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''} ＋ 🎁 隨機道具 ×1！`
        : `獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''}！`
    );
    sfx(coins >= 35 || result.grantItem ? 'upgrade' : 'correct');
    setTicker(`🎉 ${headline}`, 'good');
    if (!actionEl) return;
    actionEl.innerHTML = `
      <div class="mg-card is-done">
        <div class="mg-cap">頒獎結算</div>
        <h3>${esc(headline)}</h3>
        <p class="mg-prize-text">${esc(summary)}</p>
        <button type="button" id="mg-collect-btn" class="mg-collect-btn">${practiceMode ? '完成練習，返回練習場' : '收下獎勵，繼續校園旅程！'}</button>
      </div>
    `;
    const collectBtn = actionEl.querySelector('#mg-collect-btn');
    collectBtn.onclick = () => {
      if (collectBtn.disabled) return;
      collectBtn.disabled = true;
      onComplete?.({
        ...result,
        coins,
        shieldBonus,
        shielded,
        solvedQuestionId,
        firstTryCorrect,
      });
    };
  };

  const showFallback = reason => {
    if (settled || destroyed) return;
    console.warn('Minigame stage fallback activated:', reason);
    let preSolved = null;
    try {
      preSolved = activeInstance?.fastSolve?.() || null;
    } catch {
      preSolved = null;
    }
    try {
      activeInstance?.dispose?.();
    } catch { /* ignore */ }
    activeInstance = null;
    setTicker('已切換為無障礙快速結算模式，仍可領取攤位獎勵！', 'oops');
    if (stageEl) {
      stageEl.innerHTML = `
        <div class="mg-fallback-box">
          <h3>🎪 ${esc(adapter.title || '校園攤位')}・快速結算</h3>
          <p>這台裝置目前無法啟動即時動態舞台（或瀏覽器重置了繪圖環境），已安全切換為直接抽選領獎模式。</p>
          <button type="button" id="mg-fallback-resolve-btn" class="mg-primary-btn">🎁 立即抽選並領取攤位獎勵</button>
        </div>
      `;
      stageEl.querySelector('#mg-fallback-resolve-btn').onclick = () => {
        const res = preSolved || {
          tier: 'silver',
          coins: shielded ? 35 : 25,
          shieldBonus: shielded ? 10 : 0,
          grantItem: false,
          label: '校慶保底補給',
        };
        showResult(res);
      };
    }
    if (actionEl) {
      actionEl.innerHTML = `
        <div class="mg-card">
          <div class="mg-cap">快速結算備援</div>
          <p class="mg-note">點擊上方按鈕即可直接完成本次攤位體驗並回到棋盤。</p>
        </div>
      `;
    }
  };

  const bindCanvasLoss = () => {
    const canvases = stageEl?.querySelectorAll('canvas') || [];
    canvases.forEach(cv => {
      cv.addEventListener('webglcontextlost', ev => {
        ev.preventDefault();
        showFallback('webglcontextlost');
      });
    });
  };

  const beginGameplay = () => {
    if (started || destroyed) return;
    started = true;
    try {
      activeInstance = adapter.mount(stageEl, infoEl, actionEl, {
        seed,
        hero,
        playerName,
        reducedMotion,
        getShielded: () => shielded,
        setTicker,
        setShieldActive,
        sfx,
        finish: res => showResult(res),
        reportFallback: err => showFallback(err),
      });
      bindCanvasLoss();
      if (reducedMotion && activeInstance?.fastSolve && !settled) {
        const card = actionEl?.querySelector('.mg-card');
        if (card) {
          const skipBtn = document.createElement('button');
          skipBtn.type = 'button';
          skipBtn.id = 'mg-reduced-fast-btn';
          skipBtn.className = 'mg-secondary-btn';
          skipBtn.style.marginTop = '8px';
          skipBtn.style.width = '100%';
          skipBtn.textContent = '⚡ 略過演出・直接結算';
          skipBtn.onclick = () => {
            const res = activeInstance?.fastSolve?.();
            if (res) showResult(res);
          };
          card.append(skipBtn);
        }
      }
    } catch (err) {
      showFallback(err?.message || 'mount_failed');
    }
  };

  const renderPrep = (note = '') => {
    if (!actionEl) return;
    const umbrellaBtnHtml = umbrellaAvailable
      ? `<button type="button" id="mg-use-umbrella-btn" class="mg-umbrella-btn">☂️ 撐起背包「泡泡晴天傘」（啟動專屬護盾＋10 🪙）</button>`
      : '';

    if (!questionDone && question) {
      const choices = question.options.map((opt, idx) => `
        <button type="button" class="mg-choice-btn" data-mg-q="${idx}">
          <i>${idx + 1}</i><span>${esc(opt.text)}</span>
        </button>
      `).join('');
      actionEl.innerHTML = `
        <div class="mg-card">
          <div class="mg-cap">1. 數學快問快答（答對開啟 🛡️ ${esc(adapter.shieldHint || '專屬物理護盾＋結算 ＋10 金幣')}）</div>
          ${umbrellaBtnHtml}
          <h3>${esc(question.action || question.title)}</h3>
          <div class="mg-choices">${choices}</div>
        </div>
      `;
      actionEl.querySelector('#mg-use-umbrella-btn')?.addEventListener('click', () => {
        if (onActivateUmbrella?.() !== false) {
          umbrellaAvailable = false;
          setShieldActive(true);
          questionDone = true;
          sfx('upgrade');
          setTicker('☂️ 撐起泡泡晴天傘！已開啟本局專屬護盾！', 'good');
          renderPrep('☂️ 泡泡晴天傘生效中，點擊下方立即上場！');
        }
      });
      actionEl.querySelectorAll('[data-mg-q]').forEach(btn => {
        btn.onclick = () => {
          const picked = question.options[Number(btn.dataset.mgQ)];
          actionEl.querySelectorAll('[data-mg-q]').forEach(b => { b.disabled = true; });
          questionDone = true;
          if (picked?.good) {
            solvedQuestionId = question.id || null;
            firstTryCorrect = true;
            setShieldActive(true);
            sfx('correct');
            setTicker(`答對了！${picked.feedback} 已啟動專屬護盾！`, 'good');
          } else {
            sfx('wrong');
            setTicker(`${picked?.feedback || '沒關係！'} 準備上場挑戰囉！`, 'oops');
          }
          renderPrep(picked?.feedback || '');
        };
      });
      return;
    }

    actionEl.innerHTML = `
      <div class="mg-card is-ready">
        <div class="mg-cap">一切就緒・出發挑戰！</div>
        ${umbrellaBtnHtml}
        <p class="mg-note">${esc(note || (shielded ? `🛡️ 專屬護盾待命：${adapter.shieldHint || '物理守護＋結算 ＋10 金幣'}` : adapter.controlsHint || '點擊開始進入 15～22 秒校慶攤位挑戰！'))}</p>
        <div class="mg-btn-row">
          <button type="button" id="mg-start-btn" class="mg-primary-btn">🚀 開始攤位挑戰！</button>
          ${reducedMotion && adapter.supportsQuickStart ? '<button type="button" id="mg-quick-btn" class="mg-secondary-btn">⚡ 直接快速結算</button>' : ''}
        </div>
      </div>
    `;
    actionEl.querySelector('#mg-use-umbrella-btn')?.addEventListener('click', () => {
      if (onActivateUmbrella?.() !== false) {
        umbrellaAvailable = false;
        setShieldActive(true);
        sfx('upgrade');
        setTicker('☂️ 撐起泡泡晴天傘！已開啟本局專屬護盾！', 'good');
        renderPrep('☂️ 泡泡晴天傘生效中，準備開始挑戰！');
      }
    });
    actionEl.querySelector('#mg-start-btn').onclick = () => {
      sfx('click');
      beginGameplay();
    };
    actionEl.querySelector('#mg-quick-btn')?.addEventListener('click', () => {
      beginGameplay();
      const res = activeInstance?.fastSolve?.();
      if (res) showResult(res);
    });
  };

  if (adapter.selfHandlesPrep) {
    beginGameplay();
  } else {
    renderPrep();
  }

  return {
    root,
    getActiveInstance: () => activeInstance,
    fastSolve: () => {
      if (!started) beginGameplay();
      const res = activeInstance?.fastSolve?.();
      if (res) showResult(res);
      return res || null;
    },
    dispose() {
      if (destroyed) return;
      destroyed = true;
      stageEl?.removeEventListener('contextmenu', preventContext);
      try { activeInstance?.dispose?.(); } catch { /* Cleanup errors must never lock UI. */ }
      activeInstance = null;
      if (appEl) appEl.inert = prevInert;
      root.remove();
    },
  };
}
