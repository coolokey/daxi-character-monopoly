import {
  SLOTS,
  LAUNCH_GATES,
  MAX_NUDGES,
  computeSlotReward,
  createMarbleSimulation,
  nudgeMarble,
  fastResolveMarble,
} from './marble-physics.js';
import { createMarbleScene } from './marble-scene.js';
import { resolveSfxCue } from './minigames/sfx.js';

const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function createMarbleView({
  playerName = '玩家',
  hero = { color: '#f47935', accent: '#fff4df', name: '溪羽' },
  question = null,
  reducedMotion = false,
  practiceMode = false,
  onSound = null,
  onComplete = null,
  onExit = null,
} = {}) {
  const root = document.createElement('section');
  root.id = 'marble-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '校園彈珠競速');
  if (reducedMotion) root.classList.add('reduce-motion');

  const appEl = document.getElementById('app');
  const prevInert = Boolean(appEl?.inert);
  if (appEl) appEl.inert = true;
  const emitSound = cue => onSound?.(resolveSfxCue(cue));

  const gatesHtml = LAUNCH_GATES.map((_, i) => `
    <button type="button" class="marble-gate-btn ${i === 2 ? 'selected' : ''}" data-marble-gate="${i}">
      <span>第 ${i + 1} 軌</span>
    </button>
  `).join('');

  const slotsLegendHtml = SLOTS.map(s => `
    <span class="marble-slot-pill"><i>${s.icon}</i><b>${esc(s.label)}</b><small>${s.item ? '+20＋道具' : `+${s.coins}`}</small></span>
  `).join('');

  const base = ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './').replace(/\/?$/, '/');
  root.innerHTML = `
    <header class="marble-head">
      <div>
        <small class="marble-eyebrow">✦ 大溪校慶夜市攤位・物理彈珠競速</small>
        <h2>K13｜校園彈珠競速台</h2>
      </div>
      ${practiceMode ? '<button type="button" id="practice-exit">返回練習場</button>' : onExit ? '<button type="button" id="battle-return-board">先看棋盤</button>' : ''}
      <div class="marble-head-meta">
        <span id="marble-shield-badge" class="marble-shield-pill">🛡️ 金品護盾：未啟動</span>
        <strong class="marble-player-tag">${esc(playerName)}・${esc(hero.name)}</strong>
      </div>
    </header>
    <div class="marble-stage">
      <img class="marble-bg-art" src="${base}art/minigames/k13-stage.jpg" alt="" aria-hidden="true">
      <canvas id="marble-canvas" aria-label="3D 校園木造彈珠競速台"></canvas>
    </div>
    <div class="marble-panel">
      <div class="marble-controls-col">
        <div class="marble-cap">1. 選擇頂部投彈軌道（底部 5 槽獎勵）</div>
        <div id="marble-gate-bar" class="marble-gate-bar">${gatesHtml}</div>
        <div class="marble-slot-legend">${slotsLegendHtml}</div>
        <div id="marble-ticker" class="marble-ticker" role="status" aria-live="polite">先答題拿金品護盾，再按發射看彈珠落洞！</div>
      </div>
      <div id="marble-action-col" class="marble-action-col"></div>
    </div>
  `;
  document.body.append(root);
  root.querySelector('#practice-exit')?.addEventListener('click', () => onExit?.());
  root.querySelector('#battle-return-board')?.addEventListener('click', () => onExit?.());

  let selectedGate = 2;
  let shielded = false;
  let phase = 'prep'; // 'prep' | 'rolling' | 'finished'
  let activeSim = null;
  let questionDone = !question;

  let scene = null;
  const mountFallback = () => {
    const stageEl = root.querySelector('.marble-stage');
    if (stageEl) {
      stageEl.innerHTML = `<div class="mg-fallback-box"><h3>🎪 校園彈珠競速・快速結算</h3><p>這台裝置目前無法啟動 3D 彈珠台，請選好軌道後直接抽出校慶彈珠獎勵！</p></div>`;
    }
  };
  try {
    const canvasEl = root.querySelector('#marble-canvas');
    canvasEl?.addEventListener('webglcontextlost', ev => {
      ev.preventDefault();
      scene?.dispose?.();
      scene = null;
      mountFallback();
      if (phase === 'rolling' && activeSim) {
        fastResolveMarble(activeSim);
        finishDrop(activeSim.slotIndex);
      }
    });
    scene = createMarbleScene(canvasEl, {
      heroColor: hero.color,
      heroAccent: hero.accent,
      reducedMotion,
      onEvent: ev => {
        const ticker = root.querySelector('#marble-ticker');
        if (!ticker) return;
        if (ev.type === 'bell') {
          emitSound('coin');
          ticker.textContent = '🔔 叮！撞到風紀糾察隊銅鈴彈跳加速！';
        } else if (ev.type === 'spinner') {
          emitSound('click');
          ticker.textContent = '🧽 呼！擦過粉筆板擦風車轉向中…';
        } else if (ev.type === 'boost') {
          emitSound('upgrade');
          ticker.textContent = '⚡ 咻！滑上鋁尺箭頭加速軌急衝！';
        } else if (ev.type === 'glue') {
          ticker.textContent = '🟩 哎呀！踩進打翻膠水池減速了！';
        } else if (ev.type === 'shield_skim') {
          emitSound('correct');
          ticker.textContent = '🛡️ 金品護盾閃耀！完全免疫膠水減速！';
        } else if (ev.type === 'unstuck') {
          ticker.textContent = '🙌 糾察隊長幫忙推了一把！';
        }
      },
      onLanded: slotIndex => {
        finishDrop(slotIndex);
      },
    });
  } catch {
    scene = null;
    mountFallback();
  }

  const setTicker = (text, tone = 'info') => {
    const el = root.querySelector('#marble-ticker');
    if (!el) return;
    el.textContent = text;
    el.dataset.tone = tone;
  };

  const renderPrepAction = () => {
    const col = root.querySelector('#marble-action-col');
    if (!col) return;
    if (!questionDone && question) {
      const choices = question.options.map((opt, idx) => `
        <button type="button" class="marble-choice-btn" data-marble-q="${idx}">
          <i>${idx + 1}</i><span>${esc(opt.text)}</span>
        </button>
      `).join('');
      col.innerHTML = `
        <div class="marble-card">
          <div class="marble-cap">2. 數學快問快答（答對開啟 🛡️ 金品護盾：免疫膠水＋落洞 ＋10 金幣）</div>
          <h3>${esc(question.action || question.title)}</h3>
          <div class="marble-choices">${choices}</div>
        </div>
      `;
      col.querySelectorAll('[data-marble-q]').forEach(btn => {
        btn.onclick = () => {
          const picked = question.options[Number(btn.dataset.marbleQ)];
          col.querySelectorAll('[data-marble-q]').forEach(b => { b.disabled = true; });
          questionDone = true;
          if (picked?.good) {
            shielded = true;
            scene?.setShielded(true);
            emitSound('correct');
            const badge = root.querySelector('#marble-shield-badge');
            if (badge) { badge.textContent = '🛡️ 金品護盾：已啟動（＋10 🪙）'; badge.classList.add('is-active'); }
            setTicker(`答對了！${picked.feedback} 已啟動金品護盾！`, 'good');
          } else {
            emitSound('wrong');
            setTicker(`${picked?.feedback || '再想一下沒關係！'} 直接選擇軌道發射吧！`, 'oops');
          }
          renderLaunchButton(picked?.feedback || '');
        };
      });
    } else {
      renderLaunchButton('');
    }
  };

  const renderLaunchButton = note => {
    const col = root.querySelector('#marble-action-col');
    if (!col) return;
    col.innerHTML = `
      <div class="marble-card is-ready">
        <div class="marble-cap">2. 一切就緒・拉開彈簧！</div>
        ${note ? `<p class="marble-note">${esc(note)}</p>` : '<p class="marble-note">選好第 1～5 軌後按下發射，彈珠會在 15 秒內滾進獎勵洞！</p>'}
        <button type="button" id="marble-launch-btn" class="marble-launch-btn">🚀 拉開彈簧・發射彈珠！</button>
      </div>
    `;
    col.querySelector('#marble-launch-btn').onclick = startRoll;
  };

  const renderNudgeControls = () => {
    const col = root.querySelector('#marble-action-col');
    if (!col || !activeSim) return;
    col.innerHTML = `
      <div class="marble-card is-rolling">
        <div class="marble-cap">滾落救援（每局限用 ${MAX_NUDGES} 次微震，冷卻 1.6 秒）</div>
        <div class="marble-nudge-row">
          <button type="button" id="marble-nudge-left" class="marble-nudge-btn">⬅️ 輕推左拍</button>
          <span id="marble-nudge-left-count" class="marble-nudge-count">剩餘 <b>${activeSim.nudgesLeft}</b> 次</span>
          <button type="button" id="marble-nudge-right" class="marble-nudge-btn">輕推右拍 ➡️</button>
        </div>
      </div>
    `;
    const handleNudge = dir => {
      if (!activeSim || phase !== 'rolling') return;
      if (nudgeMarble(activeSim, dir)) {
        emitSound('click');
        scene?.triggerNudgeVisual(dir);
        const cnt = col.querySelector('#marble-nudge-left-count b');
        if (cnt) cnt.textContent = String(activeSim.nudgesLeft);
        setTicker(dir < 0 ? '⬅️ 輕拍左板！彈珠向左側修正！' : '➡️ 輕拍右板！彈珠向右側修正！');
        if (activeSim.nudgesLeft <= 0) {
          col.querySelector('#marble-nudge-left').disabled = true;
          col.querySelector('#marble-nudge-right').disabled = true;
        }
      } else {
        setTicker('⏳ 拍板冷卻中（1.6 秒）或次數已用完！');
      }
    };
    col.querySelector('#marble-nudge-left').onclick = () => handleNudge(-1);
    col.querySelector('#marble-nudge-right').onclick = () => handleNudge(1);
  };

  const startRoll = () => {
    if (phase !== 'prep') return;
    phase = 'rolling';
    root.querySelectorAll('[data-marble-gate]').forEach(b => { b.disabled = true; });
    const seed = Math.floor((Date.now() % 100000) + selectedGate * 31 + (shielded ? 7 : 0));
    activeSim = createMarbleSimulation({ gateIndex: selectedGate, seed, shielded });
    emitSound('roll');

    if (reducedMotion || !scene) {
      fastResolveMarble(activeSim);
      scene?.syncImmediateFinish(activeSim);
      finishDrop(activeSim.slotIndex);
      return;
    }

    renderNudgeControls();
    scene.startRun(activeSim);
  };

  const finishDrop = slotIndex => {
    if (phase === 'finished') return;
    phase = 'finished';
    const reward = computeSlotReward(slotIndex, shielded);
    emitSound(reward.slot.coins >= 35 || reward.grantItem ? 'upgrade' : 'correct');
    setTicker(`🎉 落入【${reward.slot.icon} ${reward.slot.label}】！`, 'good');

    const col = root.querySelector('#marble-action-col');
    if (!col) return;
    const bonusLine = reward.shieldBonus ? `（含 🛡️ 金品護盾 ＋${reward.shieldBonus}）` : '';
    const prizeText = practiceMode ? `本次取得 ${reward.coins} 練習分；不加入對戰金幣、道具或排行榜。` : reward.grantItem
      ? `獲得 ＋${reward.coins} 金幣${bonusLine} ＋ 🎁 隨機道具 ×1！`
      : `獲得 ＋${reward.coins} 金幣${bonusLine}！`;
    col.innerHTML = `
      <div class="marble-card is-done">
        <div class="marble-cap">頒獎結算</div>
        <h3>${reward.slot.icon} ${esc(reward.slot.label)}</h3>
        <p class="marble-prize-text">${prizeText}</p>
        <button type="button" id="marble-collect-btn" class="marble-collect-btn">${practiceMode ? '完成練習，返回練習場' : '收下獎勵，繼續校園旅程！'}</button>
      </div>
    `;
    col.querySelector('#marble-collect-btn').onclick = () => {
      onComplete?.({ ...reward, shielded, gateIndex: selectedGate });
    };
  };

  root.querySelectorAll('[data-marble-gate]').forEach(btn => {
    btn.onclick = () => {
      if (phase !== 'prep') return;
      selectedGate = Number(btn.dataset.marbleGate);
      root.querySelectorAll('[data-marble-gate]').forEach(b => b.classList.toggle('selected', b === btn));
      scene?.setGate(selectedGate);
      emitSound('click');
    };
  });

  renderPrepAction();

  return {
    getSelectedGate: () => selectedGate,
    dispose() {
      scene?.dispose?.();
      scene = null;
      if (appEl) appEl.inert = prevInert;
      root.remove();
    },
  };
}
