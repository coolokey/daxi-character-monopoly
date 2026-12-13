import { tugAthlete } from './athletes.js';
import { computeTugProgress, DUEL_TOTAL_QUESTIONS } from './feedback.js';
import { tankDistance } from './tank.js';

export const DUEL_MODES = Object.freeze({
  duel: { title: '不打不相識', note: '答對發動專屬招式，5 題輕鬆數學對決', icon: '⚔' },
  tug: { title: '校園拔河比賽', note: '答對就往自己方向拉繩，5 題累積領先獲勝', icon: '⚑' },
  tank: { title: '校門坦克大戰', note: '答對裝填砲彈，調角度與火力親手瞄準發射', icon: '▰' },
});
const ids = Object.keys(DUEL_MODES);
// Pivot (%), rotation, source width at 512px height, then exposed rope
// between the inner edges of the fists (% of the leveled pose).
const TUG_GRIPS = {
  'basketball-ace': [78, 49, 11, 385, 74, 83],
  'track-sprinter': [80, 49, 11, 378, 73, 82],
  'street-dancer': [80, 37.5, 13, 333, 0, 0], // fists touch
  'kendo-captain': [77, 50.5, 12, 356, 72, 83],
  'science-maker': [79, 46.5, 15, 376, 75, 77],
  'code-maker': [79, 50, 13, 368, 75, 82],
  'math-strategist': [78, 49, 12, 385, 74, 82],
  'chess-tactician': [78, 49.5, 8, 437, 73, 82],
  'astronomy-observer': [79, 47.5, 12, 402, 73, 79],
  'puzzle-detective': [80, 49.5, 9, 427, 76, 85],
  'language-magician': [80, 48, 10, 385, 77, 83],
  'nature-researcher': [79, 46, 13, 461, 74, 82],
};
const LEFT_FACING_IDLE = new Set(['track-sprinter', 'astronomy-observer', 'nature-researcher']);

// 只依不可變的對決識別抽選。房主／房客／重連使用同一值，不送客戶端答案或改伺服器判題。
export function modeForMatch(id) {
  if (!id) return 'duel';
  let hash = 2166136261;
  for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return ids[hash % ids.length];
}
export function validMode(mode) { return Object.hasOwn(DUEL_MODES, mode) ? mode : 'duel'; }
export function tugPosition(scores = []) {
  const difference = (Number(scores[1]) || 0) - (Number(scores[0]) || 0);
  return Math.max(-25, Math.min(25, difference * 5));
}

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function braidedRopeSvg() {
  return `<svg class="tug-rope-svg" viewBox="0 0 600 28" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id="hemp-twist" width="24" height="14" patternUnits="userSpaceOnUse">
        <rect width="24" height="14" fill="#d99b43"/>
        <path d="M0 14L12 0L18 0L6 14ZM12 14L24 0L24 6L18 14Z" fill="#ffd98c"/>
        <path d="M4 14L16 0L20 0L8 14Z" fill="#9c6122" opacity=".45"/>
      </pattern>
    </defs>
    <rect x="2" y="7" width="596" height="14" rx="7" fill="url(#hemp-twist)" stroke="#4f2d14" stroke-width="3.5"/>
    <line x1="8" y1="10.5" x2="592" y2="10.5" stroke="#fff4c4" stroke-width="1.5" opacity=".65"/>
  </svg>`;
}

function tankCockpitControlsSvg(variant) {
  const panel = variant === 'orange' ? '#e87928' : '#2a8bd1';
  const accent = variant === 'orange' ? '#ffd985' : '#bceeff';
  return `<svg class="tank-cockpit-controls" viewBox="0 0 120 56" aria-hidden="true">
    <g class="tank-lever-left">
      <line x1="34" y1="44" x2="43" y2="17" stroke="#331d14" stroke-width="7.5" stroke-linecap="round"/>
      <line x1="34" y1="44" x2="43" y2="17" stroke="#8999ab" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="44" cy="14" r="7.5" fill="#ff5238" stroke="#331d14" stroke-width="3"/>
      <circle cx="42" cy="12" r="2.3" fill="#ffd9c9"/>
      <rect x="35" y="13" width="17" height="14" rx="6" fill="#ffd8b4" stroke="#331d14" stroke-width="2.8"/>
      <path d="M40 14V26M45 14V26" stroke="#c8825a" stroke-width="1.8"/>
    </g>
    <g class="tank-lever-right">
      <line x1="66" y1="44" x2="78" y2="16" stroke="#331d14" stroke-width="7.5" stroke-linecap="round"/>
      <line x1="66" y1="44" x2="78" y2="16" stroke="#8999ab" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="79" cy="13" r="7.5" fill="#ffca38" stroke="#331d14" stroke-width="3"/>
      <circle cx="77" cy="11" r="2.3" fill="#fff7cc"/>
      <rect x="70" y="12" width="17" height="14" rx="6" fill="#ffd8b4" stroke="#331d14" stroke-width="2.8"/>
      <path d="M75 13V25M80 13V25" stroke="#c8825a" stroke-width="1.8"/>
    </g>
    <path d="M16 40Q64 33 108 39L100 53H22Z" fill="${panel}" stroke="#331d14" stroke-width="3.2"/>
    <path d="M78 36H98L104 42L96 47H76Z" fill="#173247" stroke="${accent}" stroke-width="2"/>
    <circle cx="88" cy="41.5" r="2.3" fill="#70ff9c"/>
  </svg>`;
}

function tankBarrelSvg(variant) {
  const accent = variant === 'orange' ? '#ffd985' : '#bceeff';
  const body = variant === 'orange' ? '#f59f3c' : '#43a9e6';
  return `<svg class="tank-barrel" viewBox="0 0 124 38" aria-hidden="true">
    <circle cx="16" cy="19" r="13" fill="${body}" stroke="#331d14" stroke-width="3.5"/>
    <circle cx="16" cy="19" r="6" fill="${accent}" stroke="#331d14" stroke-width="2.4"/>
    <rect x="18" y="11.5" width="84" height="15" rx="5" fill="${body}" stroke="#331d14" stroke-width="3.5"/>
    <rect x="22" y="14" width="76" height="4.5" rx="2" fill="${accent}" opacity=".85"/>
    <rect x="94" y="7" width="24" height="24" rx="6" fill="${accent}" stroke="#331d14" stroke-width="3.5"/>
    <rect x="98" y="10" width="7" height="18" rx="2" fill="${body}" opacity=".5"/>
  </svg>`;
}

/**
 * Shared top status bar across all three minigames:
 * shortened, thickened proportional bars + prominent Name / "你" badge + big scoreboard & remaining questions.
 */
export function buildSharedStatusBar({ mode, state, myUserId = null, base = './', heroes = [], localMode = false, effect = null } = {}) {
  const players = [state?.challenger, state?.opponent];
  const scores = state?.scores || [0, 0];
  const health = state?.health || [50, 50];
  const sides = ['left', 'right'];
  const qIndex = Math.max(0, Number(state?.questionIndex) || 0);
  const currentNum = Math.min(DUEL_TOTAL_QUESTIONS, qIndex + 1);
  const remaining = Math.max(0, DUEL_TOTAL_QUESTIONS - qIndex);

  const cards = players.map((player, index) => {
    const side = sides[index];
    if (!player?.id) {
      const reserveVal = Math.max(0, Math.min(50, Number(health[index] ?? 50)));
      return `<div class="shared-hud-team shared-hud-${side} is-empty">
        <strong class="hud-player-name">等待加入</strong>
        <span class="hud-empty-note">${mode === 'tank' ? `${reserveVal} 盾值 · ` : ''}分享下方房號邀請夥伴</span>
      </div>`;
    }
    const hero = heroes.find(item => item.id === player?.hero) || heroes[index] || heroes[0] || { id: 'basketball-ace', name: '英雄', color: '#f47935', portrait: '' };
    const isMe = !localMode && Boolean(myUserId && player.id === myUserId);
    const badgeHtml = isMe
      ? '<em class="hud-role-badge is-me" aria-label="你自己">★ 你</em>'
      : localMode
        ? `<em class="hud-role-badge is-seat">${index === 0 ? '1P' : '2P'}</em>`
        : player.id === 'cpu'
          ? '<em class="hud-role-badge is-cpu">電腦</em>'
          : '<em class="hud-role-badge is-rival">對手</em>';

    let val = 0;
    let max = 50;
    let pct = 0;
    let valueHtml = '';
    if (mode === 'tug') {
      val = Math.max(0, Math.min(DUEL_TOTAL_QUESTIONS, Number(scores[index]) || 0));
      max = DUEL_TOTAL_QUESTIONS;
      pct = Math.round((val / max) * 100);
      valueHtml = `<span>得分 ${val}／${max}</span>`;
    } else if (mode === 'tank') {
      val = Math.max(0, Math.min(50, Number(health[index] ?? 50)));
      max = 50;
      pct = Math.round((val / max) * 100);
      valueHtml = `<span>${val} 盾值／${max}</span>`;
    } else {
      val = Math.max(0, Math.min(50, Number(health[index] ?? 50)));
      max = 50;
      pct = Math.round((val / max) * 100);
      valueHtml = `<span>HP ${val}／${max}</span>`;
    }

    let deltaHtml = '';
    if (effect && player?.id) {
      const hitThisSide = (mode === 'duel' && effect.correct && effect.player !== player.id)
        || (mode === 'tank' && (effect.kind === 'shot' || effect.correct) && Number(effect.damage) > 0 && effect.player !== player.id);
      const scoredThisSide = mode === 'tug' && effect.correct && effect.player === player.id;
      if (hitThisSide) {
        const dmg = mode === 'tank' ? Number(effect.damage) || 10 : 10;
        deltaHtml = `<b class="hud-delta is-down">↓ −${dmg}</b>`;
      } else if (scoredThisSide) {
        deltaHtml = '<b class="hud-delta is-up">↑ ＋1 步</b>';
      }
    }

    const avatarSrc = hero.portrait ? `${base}${hero.portrait}` : '';
    const isActiveTurn = Boolean(state?.pendingShot?.player === player.id);

    return `<div class="shared-hud-team shared-hud-${side}${isMe ? ' is-me-card' : ''}${isActiveTurn ? ' is-aim-turn' : ''}" style="--team-color:${escape(hero.color || '#f47935')}">
      <div class="hud-team-head">
        ${avatarSrc ? `<img class="hud-mini-avatar" src="${escape(avatarSrc)}" alt="">` : ''}
        <div class="hud-name-block">
          <div class="hud-name-line">${badgeHtml}<strong class="hud-player-name">${escape(player.name || '玩家')}</strong></div>
          <small class="hud-hero-sub">${escape(hero.name)} · ${scores[index] ?? 0} 分</small>
        </div>
        ${deltaHtml}
      </div>
      <div class="hud-meter-line">
        <div class="hud-meter-track" role="progressbar" aria-label="${mode === 'tug' ? '得分進度' : mode === 'tank' ? '護盾比例' : '體力比例'}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${val}">
          <i class="${pct <= 30 && mode !== 'tug' ? 'is-low' : ''}" style="width:${pct}%"></i>
          <span class="hud-meter-ticks" aria-hidden="true"><b></b><b></b><b></b><b></b></span>
        </div>
        <b class="hud-meter-readout">${valueHtml}</b>
      </div>
    </div>`;
  });

  const centerSub = state?.status === 'ended'
    ? '對決完成'
    : state?.status === 'waiting'
      ? '準備開始'
      : state?.pendingShot
        ? `第 ${currentNum}／5 題 · 瞄準中`
        : `第 ${currentNum}／5 題 · 剩 ${remaining} 題`;

  return `<div class="shared-arena-hud">
    ${cards[0]}
    <div class="hud-center-pill">
      <div class="hud-center-score" aria-label="目前比分 ${scores[0]} 比 ${scores[1]}">
        <b>${scores[0] ?? 0}</b><span>：</span><b>${scores[1] ?? 0}</b>
      </div>
      <div class="hud-center-remain">${centerSub}</div>
    </div>
    ${cards[1]}
  </div>`;
}

export function buildMiniArena(mode, state, effect, base, heroes, sceneUrl, options = {}) {
  const { myUserId = null, localMode = false, aimAngle = 45, targetDistance = tankDistance(state?.questionIndex || 0) } = options;
  const players = [state.challenger, state.opponent];
  const playingActor = effect?.player === players[0]?.id ? 'left' : 'right';
  const mySeat = !localMode && myUserId ? (players[0]?.id === myUserId ? 0 : players[1]?.id === myUserId ? 1 : -1) : -1;
  const scores = state.scores || [0, 0];
  const sides = ['left', 'right'];

  const statusBar = buildSharedStatusBar({ mode, state, myUserId, base, heroes, localMode, effect });

  const fighters = players.map((player, index) => {
    const hero = heroes.find(item => item.id === player?.hero) || heroes[index] || heroes[0];
    const side = sides[index];
    const attacking = Boolean(effect?.correct && player?.id && effect.player === player.id);
    const wrongMiss = Boolean(effect && !effect.correct && player?.id && effect.player === player.id);
    const hit = Boolean(effect?.correct && player?.id && effect.player !== player.id);
    const aiming = Boolean(state.pendingShot?.player === player?.id && player?.id);
    if (!player?.id) {
      return `<div class="mini-team mini-team-${side}" style="--team-color:${hero.color}"><div class="mini-empty">？<small>等待加入</small></div></div>`;
    }
    const isVictory = Boolean(state.status === 'ended' && state.winner && player?.id === state.winner);
    const flipSprite = !attacking && LEFT_FACING_IDLE.has(hero.id);
    if (mode === 'tank') {
      const sprite = `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking ? 'attack' : 'idle'}.webp`;
      const variant = index === 0 ? 'orange' : 'blue';
      const hullSrc = `${base}duel/dd2p/props/tank-${variant}.webp`;
      return `<div class="mini-team mini-team-${side}${aiming ? ' is-aiming' : ''}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}${isVictory ? ' is-victory' : ''}" style="--team-color:${hero.color}">
        <div class="mini-tank mini-tank-${variant}" role="img" aria-label="${escape(hero.name)}坐在艙內操作卡通坦克">
          ${aiming ? `<span class="tank-angle-chip">📐 ${Math.round(aimAngle)}°</span>` : ''}
          <img class="mini-tank-pilot${flipSprite ? ' is-flipped-source' : ''}" src="${escape(sprite)}" alt="${escape(hero.name)}角色">
          ${tankBarrelSvg(variant)}
          <img class="mini-tank-hull" src="${escape(hullSrc)}" alt="${variant === 'orange' ? '橘色' : '藍色'}卡通坦克">
          ${tankCockpitControlsSvg(variant)}
        </div>
      </div>`;
    }
    const hasTugPose = Object.hasOwn(TUG_GRIPS, hero.id);
    const [gripX, gripY, angle, width, start, end] = TUG_GRIPS[hero.id] || [75, 54, 0];
    const poseHtml = hasTugPose
      ? `<div class="grip-frame" style="aspect-ratio:${width}/512;--gap-left:${start}%;--gap-width:${end-start}%"><img class="mini-hero-img" style="--grip-x:${gripX}%;--grip-y:${gripY}%;--grip-angle:${angle}deg" data-fallback="tug" src="${escape(`${base}duel/dd2p/campus-heroes/${hero.id}/tug.webp`)}" alt="${escape(hero.name)}角色"><div class="tug-svg-wrap" hidden>${tugAthlete(hero)}</div></div>`
      : `<div class="tug-svg-wrap">${tugAthlete(hero)}</div>`;

    const badgeText = attacking
      ? '<em class="mini-badge mini-badge-pull">💪 用力拉！</em>'
      : wrongMiss
        ? '<em class="mini-badge mini-badge-slip">💦 穩住重心！</em>'
        : hit
          ? '<em class="mini-badge mini-badge-slip">💪 對手出招！</em>'
          : '';
    return `<div class="mini-team mini-team-${side}${attacking ? ' is-performing' : ''}${hit || wrongMiss ? ' is-struck' : ''}${isVictory ? ' is-victory' : ''}" style="--team-color:${hero.color}">
      ${badgeText}
      <div class="mini-puller has-tug-pose" role="img" aria-label="${escape(hero.name)}雙手緊握麻繩奮力拔河">
        ${poseHtml}
      </div>
    </div>`;
  }).join('');

  const before = [...scores];
  if (effect?.correct) before[playingActor === 'left' ? 0 : 1] = Math.max(0, before[playingActor === 'left' ? 0 : 1] - 1);
  const tugProg = computeTugProgress(scores, state.questionIndex, mySeat);
  const beforeProg = computeTugProgress(before, state.questionIndex, mySeat);
  const isWrongSlip = mode === 'tug' && Boolean(effect && !effect.correct && effect.player);
  const slipOffset = isWrongSlip ? (playingActor === 'left' ? 5.5 : -5.5) : 0;
  // Reserve the ends for the athletes even at the winning score.
  const flagOffset = pct => Math.max(-10, Math.min(10, pct * 0.45));
  const targetOffset = flagOffset(tugProg.visualOffsetPct + slipOffset);
  const fromOffset = flagOffset(beforeProg.visualOffsetPct);

  const tug = `<div class="tug-steps-pill${tugProg.nearWin ? ' is-near-win' : ''}" aria-live="polite">${escape(tugProg.stepsText)}</div>
    <div class="tug-lane" aria-hidden="true">
      <div class="tug-scale">
        <span class="tug-end left">左勝</span>
        <i>3</i><i>2</i><i>1</i>
        <b>中線</b>
        <i>1</i><i>2</i><i>3</i>
        <span class="tug-end right">右勝</span>
      </div>
    </div>
    <div class="tug-centerline" aria-hidden="true"></div>
    <div class="tug-rope${effect?.correct ? ' is-pulling' : isWrongSlip ? ' is-slipping' : ''}${tugProg.nearWin ? ' is-near-win' : ''}" style="--pull-visual:${targetOffset}%;--pull-from-visual:${fromOffset}%">
      ${braidedRopeSvg()}
      <span class="tug-flag" aria-hidden="true">⚑</span>
    </div>`;

  const shotText = effect?.damage === 0
    ? `💨 差一點！偏差 ${Math.round(Math.abs((Number(effect?.landing) || 0) - (Number(effect?.distance) || targetDistance)))}m`
    : effect?.damage === 5
      ? '⚡ 擦邊命中！護盾 −5'
      : '🎉 命中！護盾 −10';
  const shot = mode === 'tank' && effect && (effect.kind === 'shot' || effect.correct)
    ? `<div class="tank-shot from-${playingActor}${effect.damage === 0 ? ' is-miss' : effect.damage === 5 ? ' is-graze' : ''}"><b>${shotText}</b></div>`
    : '';
  const rightAiming = state.pendingShot?.player && state.pendingShot.player === players[1]?.id;
  const midDist = Math.round(targetDistance / 2);
  const tankFloor = mode === 'tank'
    ? `<div class="tank-lane" aria-hidden="true">${
        rightAiming
          ? `<span>🎯 目標 ${targetDistance}m</span><span>${midDist}m</span><span>0m 砲口</span>`
          : `<span>0m 砲口</span><span>${midDist}m</span><span>🎯 目標 ${targetDistance}m</span>`
      }</div>`
    : '';

  const innerStageHtml = mode === 'tank'
    ? `<div class="tank-camera-layer${effect && (effect.kind === 'shot' || effect.correct) ? ` is-following-from-${playingActor}` : ''}">${tankFloor}${fighters}</div>${shot}`
    : `${tug}${fighters}${shot}`;

  return `<div class="arena-shell arena-shell-${mode}">
    ${statusBar}
    <div class="mini-arena mini-arena-${mode}" aria-label="${DUEL_MODES[mode].title}舞台" style="--mini-scene:url('${escape(sceneUrl)}');--aim-angle:${Math.round(aimAngle)}deg">
      ${innerStageHtml}
    </div>
  </div>`;
}
