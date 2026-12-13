import { HEROES } from '../characters.js';
import { DUEL_STARTING_HEALTH } from './state.js';
import { DD2P_ATTACKS } from './dd2p-attacks.js';
import { DUEL_MODES, modeForMatch, validMode, buildMiniArena, buildSharedStatusBar } from './modes.js';
import './modes.css';
import { calculateTankShot, tankDistance } from './tank.js';
import { createMiniStage2D } from './stage2d.js';
import {
  buildDuelFeedback,
  buildMatchHighlights,
  buildResultSummaryCopy,
  computeTugProgress,
  DUEL_TOTAL_QUESTIONS,
} from './feedback.js';
import { DUEL_DIFFICULTIES } from './math.js';
import { createDuelSoundManager } from './sound.js';
import { recordMinigameCompletion, loadMinigameProgress, DAILY_MINIGAME_GOAL } from './progress.js';

const base = import.meta.env?.BASE_URL ?? './';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function heroFighterStage(player, side, effect, { winnerId = null, ended = false } = {}) {
  if (!player?.id) {
    return `<section class="duel-fighter duel-fighter-${side} duel-empty-seat"><div class="duel-empty-label">？<small>分享下方房號<br>邀請一位夥伴</small></div></section>`;
  }
  const hero = HEROES.find(item => item.id === player?.hero) || HEROES[0];
  const attacking = Boolean(effect && effect.correct && effect.player === player.id);
  const thinking = Boolean(effect && !effect.correct && effect.player === player.id);
  const hit = Boolean(effect?.correct && effect?.player !== player?.id);
  const victory = Boolean(ended && winnerId && winnerId === player.id);
  const sprite = `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking || victory ? 'attack' : 'idle'}.webp`;
  const cls = [
    `duel-fighter duel-fighter-${side}`,
    attacking ? `is-charging is-attacking attack-${effect.type}` : '',
    hit ? 'is-hit' : '',
    thinking ? 'is-thinking' : '',
    victory ? 'is-victory' : '',
  ].filter(Boolean).join(' ');
  return `<section class="${cls}" style="--hero-color:${hero.color}">
    <div class="duel-fighter-floor"><img src="${sprite}" alt="${escapeHtml(hero.name)}角色"></div>
  </section>`;
}

function emptyStats() {
  return {
    questionsSeen: 0,
    myCorrect: 0,
    curStreak: 0,
    maxStreak: 0,
    maxLead: 0,
    directHits: 0,
    bestMiss: null,
    wrongItems: [],
  };
}

export function createDuelView({
  onAnswer,
  onAccept,
  onCancel,
  onExit,
  onSound,
  onFire,
  onReplay,
  onSwitchMode,
  onHoldChange,
  onReady = null,
  sound = null,
  onToggleMute = null,
  profileId = 'guest',
} = {}) {
  const root = document.createElement('div');
  root.className = 'duel-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '不打不相識數學對決');
  document.body.append(root);

  const soundMgr = sound || createDuelSoundManager({ onMuteSync: nextMuted => onToggleMute?.(nextMuted) });

  let matchKey = null;
  let lastEventSeq = -1;
  let prevCommittedState = null;
  let latest = null;
  let pendingUpdate = null;
  let lastStatus = null;
  let activeHold = null;
  let holdTimer = null;
  let impactTimer = null;
  let soundTimer = null;
  let shakeTimer = null;
  let resultEndTimer = null;
  let cpuTickTimer = null;
  let aimAngle = 45;
  let aimPower = 48;
  let stage2d = null;
  let stageMode = null;
  let stats = emptyStats();
  let completionRecord = null;
  let resultRecorded = false;
  let endedEffectPlayed = false;
  let switchMenuOpen = false;
  let lastClickedChoice = null;
  let choiceCooldownUntil = 0;

  const fxHost = document.createElement('div');
  fxHost.className = 'mini-fx-host';

  function isReducedMotion() {
    return Boolean(
      (typeof document !== 'undefined' && document.body?.classList?.contains('reduce-motion'))
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  }

  function resetMatchTracking(nextKey) {
    matchKey = nextKey;
    lastEventSeq = -1;
    prevCommittedState = null;
    pendingUpdate = null;
    activeHold = null;
    clearTimeout(holdTimer);
    holdTimer = null;
    clearTimeout(impactTimer);
    impactTimer = null;
    clearTimeout(soundTimer);
    soundTimer = null;
    clearTimeout(shakeTimer);
    clearTimeout(resultEndTimer);
    resultEndTimer = null;
    clearInterval(cpuTickTimer);
    cpuTickTimer = null;
    lastStatus = null;
    stats = emptyStats();
    completionRecord = null;
    resultRecorded = false;
    endedEffectPlayed = false;
    switchMenuOpen = false;
    lastClickedChoice = null;
    choiceCooldownUntil = 0;
    stage2d?.clearEffects?.();
    onHoldChange?.(false);
  }

  function syncStage(mode, state) {
    if (mode === 'duel') {
      stage2d?.dispose();
      stage2d = null;
      stageMode = null;
      return;
    }
    const arena = root.querySelector('.mini-arena');
    if (!arena) return;
    arena.append(fxHost);
    const reduced = isReducedMotion();
    if (!stage2d) {
      stageMode = mode;
      stage2d = createMiniStage2D(fxHost, mode, { reduced });
    } else if (stageMode !== mode) {
      stageMode = mode;
      stage2d.setReduced?.(reduced);
      stage2d.setMode(mode);
    } else {
      stage2d.setReduced?.(reduced);
      stage2d.update(state);
    }
  }

  function triggerArenaShake() {
    if (isReducedMotion()) return;
    const arena = root.querySelector('.mini-arena, .duel-arena');
    if (!arena) return;
    arena.classList.remove('is-shaking');
    void arena.offsetWidth;
    arena.classList.add('is-shaking');
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => arena.classList.remove('is-shaking'), 420);
  }

  function spawnResultConfetti() {
    if (isReducedMotion()) return;
    const host = root.querySelector('.duel-confetti-host');
    if (!host) return;
    host.innerHTML = '';
    const palette = ['#ffd84d', '#38bdf8', '#ff6b8b', '#34d399', '#a78bfa'];
    const count = 12;
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      piece.className = 'duel-confetti-piece';
      piece.style.setProperty('--cx', `${8 + ((i * 83) % 84)}%`);
      piece.style.setProperty('--dx', `${((i % 2 === 0 ? 1 : -1) * (14 + ((i * 9) % 28)))}px`);
      piece.style.setProperty('--rot', `${(i * 47) % 320}deg`);
      piece.style.setProperty('--delay', `${(i % 4) * 55}ms`);
      piece.style.setProperty('--c', palette[i % palette.length]);
      host.append(piece);
    }
    clearTimeout(resultEndTimer);
    resultEndTimer = setTimeout(() => {
      if (host.isConnected) host.innerHTML = '';
    }, 1150);
  }

  function clearHoldAndContinue() {
    if (!activeHold) return;
    clearTimeout(holdTimer);
    holdTimer = null;
    clearTimeout(impactTimer);
    impactTimer = null;
    clearTimeout(soundTimer);
    soundTimer = null;
    const heldState = activeHold.nextState;
    activeHold = null;
    stage2d?.clearEffects?.();
    prevCommittedState = heldState;
    onHoldChange?.(false);
    if (!root.isConnected) return;
    if (pendingUpdate) {
      const queued = pendingUpdate;
      pendingUpdate = null;
      update(...queued);
    } else if (latest) {
      renderCurrent(latest[0], latest[1], latest[2], null);
    }
  }

  function recordStatsFromEvent(state, event, myUserId, localMode, questionObj = null) {
    if (!state || !event) return;
    const challenger = state.challenger;
    const opponent = state.opponent;
    const mySeat = myUserId === challenger?.id ? 0 : myUserId === opponent?.id ? 1 : 0;
    const trackedPlayerId = localMode ? challenger?.id : (myUserId || challenger?.id);
    const isTracked = Boolean(trackedPlayerId && event.player === trackedPlayerId);

    stats.questionsSeen = Math.max(
      stats.questionsSeen,
      Math.min(DUEL_TOTAL_QUESTIONS, Number(event.questionIndex ?? 0) + 1)
    );

    if (event.kind === 'aim') {
      if (isTracked) {
        stats.myCorrect += 1;
        stats.curStreak += 1;
        stats.maxStreak = Math.max(stats.maxStreak, stats.curStreak);
      }
    } else if (event.kind === 'shot') {
      if (isTracked) {
        const miss = Math.abs((Number(event.landing) || 0) - (Number(event.distance) || tankDistance(event.questionIndex || 0)));
        stats.bestMiss = stats.bestMiss === null ? miss : Math.min(stats.bestMiss, miss);
        if ((Number(event.damage) || 0) >= 10) stats.directHits += 1;
      }
    } else if (isTracked) {
      if (event.correct) {
        stats.myCorrect += 1;
        stats.curStreak += 1;
        stats.maxStreak = Math.max(stats.maxStreak, stats.curStreak);
      } else {
        stats.curStreak = 0;
        const qIdx = Number(event.questionIndex ?? 0);
        if (questionObj && !stats.wrongItems.some(w => w.questionIndex === qIdx)) {
          const pickedVal = Number.isInteger(event.answerIndex) && questionObj.choices?.[event.answerIndex] !== undefined
            ? String(questionObj.choices[event.answerIndex])
            : null;
          const correctVal = Number.isInteger(questionObj.answerIndex) && questionObj.choices?.[questionObj.answerIndex] !== undefined
            ? String(questionObj.choices[questionObj.answerIndex])
            : '';
          stats.wrongItems.push({
            questionIndex: qIdx,
            prompt: String(questionObj.prompt || ''),
            yourChoice: pickedVal,
            correctAnswer: correctVal,
            explain: questionObj.explain || '',
          });
        }
      }
    }
    const leadNow = (state.scores?.[mySeat] || 0) - (state.scores?.[1 - mySeat] || 0);
    stats.maxLead = Math.max(stats.maxLead, leadNow);
  }

  function renderFeedbackBannerHtml(feedback, { manualHold = false } = {}) {
    if (!feedback) return '';
    return `<div class="duel-feedback-banner tone-${escapeHtml(feedback.tone)}${manualHold ? ' is-manual-hold' : ''}" role="status" aria-live="assertive" style="--hold-ms:${feedback.holdMs || 1200}ms">
      <div class="feedback-badge" aria-hidden="true">${escapeHtml(feedback.icon)}</div>
      <div class="feedback-copy">
        <div class="feedback-head">
          <strong>${escapeHtml(feedback.title)}</strong>
          ${Number(feedback.streak) >= 2 ? `<span class="duel-combo-pill">⚡ 連擊 ×${Number(feedback.streak)}</span>` : ''}
          ${feedback.correctAnswer && feedback.icon === '✗' ? `<span class="feedback-ans-pill">正確答案：<b>${escapeHtml(feedback.correctAnswer)}</b></span>` : ''}
        </div>
        <p class="feedback-encourage">${escapeHtml(feedback.encourage)}</p>
        ${feedback.explain && feedback.icon === '✗' ? `<p class="feedback-explain">💡 解析：${escapeHtml(feedback.explain)}</p>` : ''}
        <div class="feedback-delta-row">
          <span class="feedback-delta">${escapeHtml(feedback.statusDelta)}</span>
          <button type="button" id="duel-feedback-skip" class="feedback-skip-btn${manualHold ? ' is-manual-continue' : ''}">${manualHold ? '我看懂了，繼續 ⏭' : '點擊繼續 ⏭'}</button>
        </div>
      </div>
      ${manualHold ? '' : '<i class="feedback-timer-bar" aria-hidden="true"></i>'}
    </div>`;
  }

  function renderResultHtml(state, mode, mySeat, { localMode }) {
    const challenger = state.challenger;
    const opponent = state.opponent;
    const scores = state.scores || [0, 0];
    const myUserId = mySeat === 0 ? challenger?.id : mySeat === 1 ? opponent?.id : challenger?.id;
    const iWon = Boolean(state.winner && state.winner === myUserId);

    const { headline, subline } = buildResultSummaryCopy({ state, mode, mySeat, localMode, stats });

    if (!resultRecorded && state.status === 'ended') {
      resultRecorded = true;
      completionRecord = recordMinigameCompletion({
        profileId: profileId || 'guest',
        mode,
        won: localMode ? Boolean(state.winner) : iWon,
        maxAnswerStreak: stats.maxStreak,
        directTankHit: stats.directHits > 0,
      });
    }
    const record = completionRecord || {
      progress: loadMinigameProgress(profileId || 'guest'),
      newlyUnlocked: [],
    };
    const prog = record.progress;
    const newlyIds = new Set((record.newlyUnlocked || []).map(b => b.id));
    const highlights = buildMatchHighlights({ mode, stats, state, mySeat });
    const goalTarget = prog.goalTarget || DAILY_MINIGAME_GOAL;
    const dailyPct = Math.min(100, Math.round((prog.todayPlays / goalTarget) * 100));

    const badgesHtml = prog.badgeCatalog.map(b => {
      const unlocked = prog.badges.includes(b.id);
      const isNew = newlyIds.has(b.id);
      return `<span class="result-badge-chip${unlocked ? ' is-unlocked' : ''}${isNew ? ' is-new' : ''}" title="${escapeHtml(b.hint)}">
        <i>${b.icon}</i><b>${escapeHtml(b.name)}</b>${isNew ? '<u>NEW</u>' : ''}
      </span>`;
    }).join('');

    const otherModesHtml = Object.entries(DUEL_MODES).map(([id, m]) =>
      `<button type="button" data-switch-target="${id}" class="${id === mode ? 'is-current' : ''}">${m.icon} ${escapeHtml(m.title)}</button>`
    ).join('');

    return `<div class="duel-result">
      <div class="duel-confetti-host" aria-hidden="true"></div>
      <div class="result-scoreboard">
        <span class="result-player-side${state.winner === challenger?.id ? ' is-win' : ''}">${escapeHtml(challenger?.name || '左方')}</span>
        <div class="result-big-score" aria-label="最終比分 ${scores[0]} 比 ${scores[1]}"><b>${scores[0]}</b><span>：</span><b>${scores[1]}</b></div>
        <span class="result-player-side${state.winner === opponent?.id ? ' is-win' : ''}">${escapeHtml(opponent?.name || '右方')}</span>
      </div>
      <h2>${headline}</h2>
      <p class="result-subline">${escapeHtml(subline)}</p>
      <div class="result-highlights">
        ${highlights.map(h => `<div class="result-highlight-chip"><span>${h.icon} ${escapeHtml(h.label)}</span><strong>${escapeHtml(h.value)}</strong></div>`).join('')}
      </div>
      ${stats.wrongItems.length > 0 ? `<details class="result-review-card">
        <summary>📖 錯題回顧（${stats.wrongItems.length} 題）<span>點開複習算式</span></summary>
        <ul class="result-review-list">${stats.wrongItems.map(item => `<li>
          <div class="review-q-top"><b>第 ${item.questionIndex + 1} 題</b><span>${escapeHtml(item.prompt)}</span></div>
          <div class="review-ans-row">${item.yourChoice !== null ? `<span class="review-yours">你選 ${escapeHtml(item.yourChoice)}</span>` : ''}<span class="review-correct">正解 ${escapeHtml(item.correctAnswer)}</span></div>
          ${item.explain ? `<p class="review-explain">💡 ${escapeHtml(item.explain)}</p>` : ''}
        </li>`).join('')}</ul>
      </details>` : ''}
      <div class="result-progress-card">
        <div class="result-progress-top">
          <strong>🌱 今日小行動進度 ${prog.todayPlays}／${goalTarget} 場</strong>
          <span class="result-streak-pill">🔥 連續 ${Math.max(1, prog.streakDays || 1)} 天</span>
        </div>
        <div class="result-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${goalTarget}" aria-valuenow="${Math.min(goalTarget, prog.todayPlays)}">
          <i style="width:${dailyPct}%"></i>
        </div>
        <div class="result-badges-row">${badgesHtml}</div>
      </div>
      <div class="result-actions">
        <button type="button" id="duel-replay" class="duel-primary">🔄 再玩一次</button>
        <button type="button" id="duel-switch" class="duel-secondary" aria-expanded="${switchMenuOpen}">🎲 換一款</button>
        <button type="button" id="duel-done" class="duel-secondary">← 返回${state.kind === 'formal' ? '棋盤' : '練習區'}</button>
      </div>
      <div class="duel-switch-tray" ${switchMenuOpen ? '' : 'hidden'}>
        <small>挑選接下來想玩的小遊戲：</small>
        <div class="duel-switch-grid">${otherModesHtml}</div>
      </div>
    </div>`;
  }

  function renderCurrent(state, myUserId, { localMode = false, gameMode = null, readyPending = false, cpuDeadlineAt = 0, cpuDurationMs = 4500, difficulty = 'basic' } = {}, hold = null) {
    if (!state) return;
    clearInterval(cpuTickTimer);
    cpuTickTimer = null;
    const mode = validMode(gameMode || state.gameMode || modeForMatch(state.id));
    root.dataset.gameMode = mode;
    root.dataset.ended = String(!hold && (state.status === 'ended' || state.status === 'cancelled'));
    root.setAttribute('aria-label', DUEL_MODES[mode].title);

    const challenger = state.challenger;
    const opponent = state.opponent;
    const mySeat = myUserId === challenger?.id ? 0 : myUserId === opponent?.id ? 1 : -1;
    const active = state.status === 'playing';
    const effect = hold?.effect || null;
    const diffSpec = DUEL_DIFFICULTIES[difficulty] || DUEL_DIFFICULTIES.basic;
    const showReady = Boolean(readyPending && active && !hold);
    const manualHold = Boolean(hold?.manualHold);
    const sceneUrl = new URL(`${base}duel/dd2p/scenes/daxi-gate.webp`, document.baseURI).href;
    const targetDist = tankDistance((hold ? hold.feedback?.questionIndex : state.questionIndex) || 0);

    const isShotHold = hold?.feedback?.kind === 'shot';
    const displayQuestion = hold && !isShotHold ? (hold.frozenQuestion || state.question) : state.question;
    const displayQIndex = hold ? (hold.feedback?.questionIndex ?? state.questionIndex) : state.questionIndex;
    const feedback = hold?.feedback || null;
    const eligible = Array.isArray(state.eligible) && state.eligible.includes(myUserId);

    const duelAttackerSide = effect?.player === challenger?.id ? 'left' : 'right';
    const duelDamageLabel = effect?.correct ? '↓ −10 HP' : '';
    const isEnded = Boolean(!hold && state.status === 'ended');
    const winnerId = isEnded ? state.winner : null;

    const arena = mode === 'duel'
      ? `<div class="arena-shell arena-shell-duel">
          ${buildSharedStatusBar({ mode: 'duel', state, myUserId, base, heroes: HEROES, localMode, effect })}
          <div class="duel-arena" aria-label="大溪校門口戰鬥舞台" style="--duel-scene:url('${sceneUrl}')">
            ${heroFighterStage(challenger, 'left', effect, { winnerId, ended: isEnded })}
            <span class="duel-versus">VS</span>
            ${heroFighterStage(opponent, 'right', effect, { winnerId, ended: isEnded })}
            ${effect ? `<div class="duel-effect ${effect.correct ? 'duel-effect-hit' : 'duel-effect-miss'} attack-${effect.type} from-${duelAttackerSide}" style="--attack-accent:${escapeHtml(effect.profile?.color || '#ffe36b')}">
              <span class="duel-projectile">${escapeHtml(effect.profile?.glyph || '✦')}</span>
              <b class="duel-attack-callout">${escapeHtml(effect.correct ? (effect.profile?.callout || '答對攻擊！') : '再接再厲！')}</b>
              ${effect.correct ? `<em class="duel-hp-delta">${duelDamageLabel}</em>` : ''}
            </div>` : ''}
          </div>
        </div>`
      : buildMiniArena(mode, state, effect, base, HEROES, sceneUrl, {
          myUserId,
          localMode,
          aimAngle,
          targetDistance: targetDist,
        });

    const choicesFor = (seat, player) => {
      const seatAllowed = !hold && (localMode ? state.eligible?.includes(player?.id) : eligible);
      const qChoices = displayQuestion?.choices || [];
      return `<div class="duel-choices-group">${localMode ? `<b>${escapeHtml(player?.name || '玩家')} 作答</b>` : ''}<div class="duel-choices">${qChoices.map((choice, index) => {
        const isCorrectChoice = Boolean(hold && feedback?.correctAnswer && String(choice) === String(feedback.correctAnswer));
        const isWrongPicked = Boolean(hold && !feedback?.correct && feedback?.actorSeat === seat && index === hold.chosenIndex);
        const isRightPicked = Boolean(hold && feedback?.correct && feedback?.actorSeat === seat && index === hold.chosenIndex);
        const cls = `${isCorrectChoice ? 'is-choice-correct' : ''}${isWrongPicked ? ' is-choice-wrong' : ''}${isRightPicked ? ' is-choice-picked' : ''}`;
        const mark = isCorrectChoice ? ' ✓' : isWrongPicked ? ' ✗' : '';
        return `<button type="button" class="${cls.trim()}" data-duel-choice="${index}" data-duel-seat="${seat}"${seatAllowed ? '' : ' disabled'}>${escapeHtml(choice)}${mark}</button>`;
      }).join('')}</div></div>`;
    };

    const showFeedbackOnly = Boolean(hold && isShotHold);
    const showQuestionBlock = Boolean(
      !showReady && (
        (hold && !isShotHold && displayQuestion)
        || (!hold && active && displayQuestion && !state.pendingShot)
      )
    );
    const cpuRemainingMs = cpuDeadlineAt > Date.now() ? cpuDeadlineAt - Date.now() : 0;
    const showCpuBar = Boolean(!showReady && !hold && active && opponent?.id === 'cpu' && cpuRemainingMs > 0);
    const cpuInitSec = (cpuRemainingMs / 1000).toFixed(1);
    const cpuInitPct = Math.min(100, Math.max(0, Math.round((cpuRemainingMs / Math.max(500, cpuDurationMs)) * 100)));
    const cpuBarHtml = showCpuBar
      ? `<div class="cpu-timer-row" aria-live="off"><span>🤖 電腦出手倒數 <b class="cpu-sec">${cpuInitSec}s</b></span><span class="cpu-bar"><i style="width:${cpuInitPct}%"></i></span></div>`
      : '';

    const readyHtml = showReady
      ? `<div class="duel-ready-card">
          <span class="q-index-badge">${escapeHtml(diffSpec.label)} · 5 題小對決</span>
          <h2>準備好挑戰「${escapeHtml(DUEL_MODES[mode].title)}」了嗎？</h2>
          <p>${escapeHtml(DUEL_MODES[mode].note)}；按下開始後，電腦才會開始思考計時喔！</p>
          <button type="button" id="duel-ready-start" class="duel-primary">🚀 準備好了，開始！</button>
        </div>`
      : '';

    const promptHtml = active && !localMode && !eligible && !hold && !state.pendingShot
      ? '<div class="duel-waiting" role="status">等待夥伴作答…</div>'
      : showFeedbackOnly
      ? `<div class="duel-question is-holding-feedback">${renderFeedbackBannerHtml(feedback, { manualHold })}</div>`
      : showQuestionBlock
        ? `<div class="duel-question${hold ? ' is-holding-feedback' : ''}">
            ${hold ? renderFeedbackBannerHtml(feedback, { manualHold }) : ''}
            <div class="question-prompt-row">
              <span class="q-index-badge">第 ${Math.min(DUEL_TOTAL_QUESTIONS, displayQIndex + 1)}／5 題</span>
              <h2>${escapeHtml(displayQuestion.prompt)}</h2>
            </div>
            ${localMode ? `<div class="duel-local-choices">${choicesFor(0, challenger)}${choicesFor(1, opponent)}</div>` : choicesFor(mySeat, mySeat === 0 ? challenger : opponent)}
            ${cpuBarHtml}
            ${hold ? '' : `<p class="duel-turn-hint">${localMode ? '兩位玩家各按自己的答案；看清楚算式穩穩選！' : eligible ? (mode === 'tug' ? '選出答案，對了就用力往自己方向拉近一步！' : mode === 'tank' ? '答對即可裝填砲彈，準備調角度瞄準！' : '選出正確答案，答對就發動專屬招式！') : '等待夥伴作答或準備下一題……'}</p>`}
          </div>`
        : '';

    const canFire = Boolean(!hold && active && state.pendingShot && (localMode || state.pendingShot.player === myUserId));
    const aimingHtml = !hold && active && state.pendingShot
      ? `<section class="tank-aim-panel">
          <div class="aim-top-row">
            <span class="aim-label">${canFire ? '✓ 已裝填砲彈！調角度與火力' : '對手瞄準發射中…'}</span>
            <h2>🎯 目標距離 ${tankDistance(state.questionIndex)} 公尺</h2>
          </div>
          ${canFire ? `<div class="aim-inputs">
            <div class="aim-control">
              <div class="aim-label-row">
                <label for="tank-angle">砲管角度</label>
                <output id="aim-angle-value" class="aim-val-badge">${aimAngle}°</output>
              </div>
              <div class="aim-slider-row">
                <button type="button" class="aim-step-btn" data-aim-step="angle:-2" aria-label="減少角度">−</button>
                <input id="tank-angle" type="range" min="15" max="75" step="1" value="${aimAngle}">
                <button type="button" class="aim-step-btn" data-aim-step="angle:2" aria-label="增加角度">＋</button>
              </div>
            </div>
            <div class="aim-control">
              <div class="aim-label-row">
                <label for="tank-power">發射火力</label>
                <output id="aim-power-value" class="aim-val-badge">${aimPower}</output>
              </div>
              <div class="aim-slider-row">
                <button type="button" class="aim-step-btn" data-aim-step="power:-2" aria-label="減少火力">−</button>
                <input id="tank-power" type="range" min="30" max="75" step="1" value="${aimPower}">
                <button type="button" class="aim-step-btn" data-aim-step="power:2" aria-label="增加火力">＋</button>
              </div>
            </div>
          </div>
          <p id="tank-aim-readout" aria-live="polite"></p>
          <button type="button" id="tank-fire" class="duel-primary">🚀 發射砲彈！</button>` : '<p class="aim-wait-note">對手正在瞄準發射，發射後將自動進入下一題。</p>'}
        </section>`
      : '';

    const waitingHtml = state.status === 'waiting'
      ? `<div class="duel-waiting"><h2>等待另一位夥伴上場</h2><p>${state.kind === 'practice'
        ? `分享練習房號 <strong>${escapeHtml(state.code)}</strong> 給朋友。`
        : `${escapeHtml(opponent?.name)} 收到挑戰後即可開始。`}</p>${mySeat === 1
        ? '<button type="button" id="duel-accept" class="duel-primary">接受挑戰，開始 5 題對決</button>' : ''}</div>`
      : '';

    const resultHtml = !hold && (state.status === 'ended' || state.status === 'cancelled')
      ? renderResultHtml(state, mode, mySeat, { localMode })
      : '';

    const prevScroll = root.querySelector('.duel-stage')?.scrollTop || 0;
    root.innerHTML = `<div class="duel-stage">
      <header>
        <div>
          <small>大溪校門趣味挑戰 · 5 題小行動${difficulty === 'junior' ? ' · 國中進階' : ''}</small>
          <h1>${DUEL_MODES[mode].icon} ${DUEL_MODES[mode].title}</h1>
          <p>${state.kind === 'formal' ? '同房對決 · 勝者獲得 30 枚金幣' : '趣味練習 · 完成就有徽章與今日累積紀錄'}</p>
        </div>
        <div class="duel-header-actions">
          <button type="button" id="duel-sound-toggle" class="duel-sound-btn" aria-pressed="${soundMgr.isSilent()}" aria-label="${soundMgr.getVolume()<=0?'音效音量為 0，請至設定調整':soundMgr.isMuted()?'開啟小遊戲音效':'靜音小遊戲音效'}" ${soundMgr.getVolume()<=0?'disabled':''}>${soundMgr.getVolume()<=0?'🔇 音量為 0':soundMgr.isMuted()?'🔇 靜音':'🔊 音效'}</button>
          <button type="button" id="duel-leave" aria-label="${active ? '離開對決並返回' : '返回練習區或棋盤'}">${active ? '離開返回' : '返回'}</button>
        </div>
      </header>
      ${arena}
      <p class="duel-mode-note">${DUEL_MODES[mode].note}</p>
      ${waitingHtml}${readyHtml}${aimingHtml}${promptHtml}${resultHtml}
    </div>`;

    if (prevScroll > 0) {
      const stageEl = root.querySelector('.duel-stage');
      if (stageEl) stageEl.scrollTop = prevScroll;
    }

    syncStage(mode, state);

    if (hold) {
      const skip = () => clearHoldAndContinue();
      root.querySelector('.duel-feedback-banner')?.addEventListener('click', skip);
      root.querySelector('#duel-feedback-skip')?.addEventListener('click', ev => {
        ev.stopPropagation();
        skip();
      });
    }

    if (hold && effect && mode !== 'duel' && root.isConnected && !effect._stageTriggered) {
      effect._stageTriggered = true;
      const actorSide = effect.player === challenger?.id ? 'left' : 'right';
      if (mode === 'tug' && effect.correct) {
        stage2d?.triggerTugPull(actorSide);
        triggerArenaShake();
      } else if (mode === 'tank' && (effect.kind === 'shot' || effect.correct)) {
        stage2d?.triggerTankShot({
          side: actorSide,
          angle: effect.angle ?? 45,
          power: effect.power ?? 45,
          distance: effect.distance ?? tankDistance(displayQIndex),
          damage: effect.damage ?? 0,
        });
        if ((effect.damage ?? 0) > 0) triggerArenaShake();
      }
    }

    root.querySelector('#duel-ready-start')?.addEventListener('click', () => {
      soundMgr.unlock();
      soundMgr.play('click', { gesture: true });
      onReady?.();
    });

    if (showCpuBar) {
      const secEl = root.querySelector('.cpu-sec');
      const fillEl = root.querySelector('.cpu-bar i');
      cpuTickTimer = setInterval(() => {
        if (!root.isConnected || !secEl || !fillEl) {
          clearInterval(cpuTickTimer);
          cpuTickTimer = null;
          return;
        }
        const rem = Math.max(0, cpuDeadlineAt - Date.now());
        secEl.textContent = `${(rem / 1000).toFixed(1)}s`;
        fillEl.style.width = `${Math.min(100, Math.max(0, (rem / Math.max(500, cpuDurationMs)) * 100))}%`;
        if (rem <= 0) {
          clearInterval(cpuTickTimer);
          cpuTickTimer = null;
        }
      }, 100);
    }

    root.querySelector('#duel-sound-toggle')?.addEventListener('click', () => {
      const nextMuted = soundMgr.toggleMuted();
      const soundBtn = root.querySelector('#duel-sound-toggle');
      if (soundBtn) {
        soundBtn.setAttribute('aria-pressed', String(nextMuted));
        soundBtn.setAttribute('aria-label', nextMuted ? '開啟小遊戲音效' : '靜音小遊戲音效');
        soundBtn.textContent = nextMuted ? '🔇 靜音' : '🔊 音效';
      }
      if (!nextMuted) soundMgr.play('click', { gesture: true });
      if (!sound) onToggleMute?.(nextMuted);
    });

    root.querySelectorAll('[data-duel-choice]').forEach(button => button.addEventListener('click', () => {
      const nowMs = Date.now();
      if ((!localMode && (!eligible || mySeat < 0)) || nowMs < choiceCooldownUntil || activeHold) return;
      choiceCooldownUntil = nowMs + 260;
      soundMgr.unlock();
      soundMgr.play('click', { gesture: true });
      const choiceIdx = Number(button.dataset.duelChoice);
      const seatIdx = Number(button.dataset.duelSeat);
      lastClickedChoice = { questionIndex: state.questionIndex, choiceIndex: choiceIdx };
      root.querySelectorAll('[data-duel-choice]').forEach(choice => { choice.disabled = true; });
      onAnswer?.(state.questionIndex, choiceIdx, seatIdx);
    }));

    if (canFire) {
      const preview = (withTick = false) => {
        const shot = calculateTankShot(aimAngle, aimPower, state.questionIndex);
        const right = state.pendingShot.player === opponent?.id;
        stage2d?.setAim(aimAngle, aimPower, right ? 'right' : 'left', shot.distance);
        root.querySelector('#aim-angle-value').textContent = `${aimAngle}°`;
        root.querySelector('#aim-power-value').textContent = aimPower;
        const missM = Math.round(Math.abs(shot.landing - shot.distance));
        const verdict = shot.damage === 10
          ? '✓ 正中靶心（−10 盾）'
          : shot.damage === 5
            ? '⚡ 擦邊命中（−5 盾）'
            : shot.landing > shot.distance
              ? '✗ 會飛過頭，調低一點'
              : '✗ 距離太近，加高或加火力';
        root.querySelector('#tank-aim-readout').textContent = `預估落點 ${Math.round(shot.landing)}m（目標 ${shot.distance}m・誤差 ${missM}m）→ ${verdict}`;
        root.querySelector('.mini-arena-tank')?.style.setProperty('--aim-angle', `${aimAngle}deg`);
        const chip = root.querySelector('.tank-angle-chip');
        if (chip) chip.textContent = `📐 ${Math.round(aimAngle)}°`;
        if (withTick) soundMgr.play('aimTick', { gesture: true, power: aimPower });
      };
      root.querySelector('#tank-angle').addEventListener('input', e => { aimAngle = Number(e.target.value); preview(true); });
      root.querySelector('#tank-power').addEventListener('input', e => { aimPower = Number(e.target.value); preview(true); });
      root.querySelectorAll('[data-aim-step]').forEach(btn => btn.addEventListener('click', () => {
        const [field, stepStr] = String(btn.dataset.aimStep || '').split(':');
        const delta = Number(stepStr) || 0;
        if (field === 'angle') {
          aimAngle = Math.max(15, Math.min(75, aimAngle + delta));
          const slider = root.querySelector('#tank-angle');
          if (slider) slider.value = String(aimAngle);
        } else if (field === 'power') {
          aimPower = Math.max(30, Math.min(75, aimPower + delta));
          const slider = root.querySelector('#tank-power');
          if (slider) slider.value = String(aimPower);
        }
        preview(true);
      }));
      root.querySelector('#tank-fire').onclick = e => {
        soundMgr.unlock();
        soundMgr.play('click', { gesture: true });
        e.currentTarget.disabled = true;
        onFire?.(aimAngle, aimPower);
      };
      preview(false);
    } else if (mode === 'tank' && !hold) {
      stage2d?.clearAim();
    }

    root.querySelector('#duel-accept')?.addEventListener('click', () => { soundMgr.play('click', { gesture: true }); onAccept?.(); });
    root.querySelector('#duel-leave')?.addEventListener('click', () => { soundMgr.play('click', { gesture: true }); active ? onCancel?.() : onExit?.(); });
    root.querySelector('#duel-done')?.addEventListener('click', () => { soundMgr.play('click', { gesture: true }); onExit?.(); });
    root.querySelector('#duel-replay')?.addEventListener('click', () => { soundMgr.play('click', { gesture: true }); onReplay?.(mode); });
    root.querySelector('#duel-switch')?.addEventListener('click', () => {
      soundMgr.play('click', { gesture: true });
      switchMenuOpen = !switchMenuOpen;
      const tray = root.querySelector('.duel-switch-tray');
      const btn = root.querySelector('#duel-switch');
      if (tray) tray.hidden = !switchMenuOpen;
      if (btn) btn.setAttribute('aria-expanded', String(switchMenuOpen));
    });
    root.querySelectorAll('[data-switch-target]').forEach(btn => btn.addEventListener('click', () => {
      soundMgr.play('click', { gesture: true });
      const targetMode = btn.dataset.switchTarget;
      if (targetMode) onSwitchMode?.(targetMode);
    }));

    if (isEnded && !endedEffectPlayed) {
      endedEffectPlayed = true;
      const resolvedMyId = mySeat === 0 ? challenger?.id : mySeat === 1 ? opponent?.id : challenger?.id;
      const wonCelebration = Boolean(state.winner && (localMode || state.winner === resolvedMyId));
      if (wonCelebration) {
        soundMgr.play('victory');
        spawnResultConfetti();
      } else {
        soundMgr.play('matchClose');
      }
    }
  }

  function update(state, myUserId, opts = {}) {
    if (!state) return;
    const {
      localMode = false,
      gameMode = null,
      readyPending = false,
      cpuDeadlineAt = 0,
      cpuDurationMs = 4500,
      difficulty = 'basic',
    } = opts;
    const renderOpts = { localMode, gameMode, readyPending, cpuDeadlineAt, cpuDurationMs, difficulty };
    const mode = validMode(gameMode || state.gameMode || modeForMatch(state.id));
    const seq = Number(state.eventSeq) || 0;
    const incomingKey = state.id || `${mode}:${state.kind || 'local'}`;

    if (matchKey !== null && (incomingKey !== matchKey || (lastEventSeq > 0 && seq === 0 && (state.questionIndex || 0) === 0))) {
      resetMatchTracking(incomingKey);
    } else if (matchKey === null) {
      matchKey = incomingKey;
    }

    latest = [state, myUserId, renderOpts];

    if (activeHold) {
      if (state.status === 'cancelled') {
        clearHoldAndContinue();
      } else {
        pendingUpdate = [state, myUserId, renderOpts];
        return;
      }
    }

    const active = state.status === 'playing';
    lastStatus = state.status;

    const newEvent = seq > lastEventSeq && lastEventSeq >= 0 ? state.lastEvent : null;
    // A poll queued during answer feedback still needs its first panel render.
    // Only preserve an existing panel when the player is already interacting.
    if (state.pendingShot && seq === lastEventSeq && active && root.querySelector('.tank-aim-panel')) return;
    lastEventSeq = seq;

    if (newEvent && root.isConnected) {
      clearTimeout(impactTimer);
      impactTimer = null;
      clearTimeout(soundTimer);
      soundTimer = null;

      const attacker = newEvent.player === state.challenger?.id ? state.challenger : state.opponent;
      const type = ['energy', 'punch', 'kick'][Math.max(0, seq - 1) % 3];
      const profile = DD2P_ATTACKS[attacker?.hero]?.[type];
      const eventEnriched = {
        ...newEvent,
        type,
        profile,
        callout: profile?.callout,
        answerIndex: Number.isInteger(newEvent.answerIndex)
          ? newEvent.answerIndex
          : (lastClickedChoice && lastClickedChoice.questionIndex === newEvent.questionIndex ? lastClickedChoice.choiceIndex : null),
      };
      if (lastClickedChoice && lastClickedChoice.questionIndex !== state.questionIndex) lastClickedChoice = null;

      const questionAtEvent = prevCommittedState?.question || state.question;
      recordStatsFromEvent(state, eventEnriched, myUserId, localMode, questionAtEvent);
      const streakNow = stats.curStreak || 1;
      const feedback = buildDuelFeedback({
        mode,
        prevState: prevCommittedState || state,
        nextState: state,
        event: eventEnriched,
        myUserId,
        localMode,
        streak: streakNow,
      });

      if (mode === 'tank' && newEvent.kind === 'shot') {
        soundMgr.play('cannonLaunch');
        impactTimer = setTimeout(() => {
          if (!root.isConnected || !activeHold) return;
          if ((newEvent.damage ?? 0) > 0) soundMgr.play('confettiHit', { damage: newEvent.damage });
          else soundMgr.play('groundTap');
        }, 560);
      } else if (newEvent.correct) {
        soundMgr.play('correct', { streak: streakNow });
        if (mode === 'duel') {
          soundTimer = setTimeout(() => {
            if (root.isConnected && activeHold) soundMgr.play('charge');
          }, 90);
          impactTimer = setTimeout(() => {
            if (root.isConnected && activeHold) soundMgr.play('hit', { heavy: streakNow >= 2 });
          }, 460);
        } else if (mode === 'tug') {
          soundTimer = setTimeout(() => {
            if (root.isConnected && activeHold) soundMgr.play('tugPull');
          }, 140);
          const tugProg = computeTugProgress(state.scores, state.questionIndex);
          if (tugProg.nearWin) {
            impactTimer = setTimeout(() => {
              if (root.isConnected && activeHold) soundMgr.play('tugNearWin');
            }, 340);
          }
        }
      } else {
        soundMgr.play('wrong');
      }

      if (feedback) {
        const isSoloPractice = !localMode && state.opponent?.id === 'cpu';
        const mySeatNow = myUserId === state.challenger?.id ? 0 : myUserId === state.opponent?.id ? 1 : 0;
        const manualHold = Boolean(
          isSoloPractice
          && !feedback.correct
          && feedback.kind !== 'shot'
          && feedback.actorSeat === mySeatNow
          && feedback.correctAnswer
        );
        activeHold = {
          seq,
          feedback,
          manualHold,
          effect: eventEnriched,
          frozenQuestion: prevCommittedState?.question || state.question,
          chosenIndex: eventEnriched.answerIndex,
          nextState: state,
        };
        onHoldChange?.(true);
        renderCurrent(state, myUserId, renderOpts, activeHold);
        clearTimeout(holdTimer);
        if (!manualHold) {
          holdTimer = setTimeout(clearHoldAndContinue, feedback.holdMs);
        }
        return;
      }
    }

    prevCommittedState = state;
    renderCurrent(state, myUserId, renderOpts, null);
  }

  return {
    root,
    update,
    setPracticeMeta: meta => {
      if (latest && meta) {
        latest = [latest[0], latest[1], { ...latest[2], ...meta }];
      }
    },
    dispose: () => {
      clearTimeout(holdTimer);
      clearTimeout(impactTimer);
      clearTimeout(soundTimer);
      clearTimeout(shakeTimer);
      clearTimeout(resultEndTimer);
      clearInterval(cpuTickTimer);
      cpuTickTimer = null;
      soundMgr.silenceAll();
      onHoldChange?.(false);
      stage2d?.dispose();
      stageMode = 'duel';
      root.remove();
    },
  };
}
