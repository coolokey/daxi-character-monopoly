import { HEROES } from '../characters.js';
import { DUEL_STARTING_HEALTH } from './state.js';
import { DD2P_ATTACKS } from './dd2p-attacks.js';
import { DUEL_MODES, modeForMatch, validMode, buildMiniArena } from './modes.js';
import './modes.css';

const base = import.meta.env?.BASE_URL ?? './';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function heroCard(player, health, score, side, effect) {
  if (!player?.id) return `<section class="duel-fighter duel-fighter-${side} duel-empty-seat"><div class="duel-fighter-hud"><strong>等待夥伴加入</strong></div><div class="duel-empty-label">？<small>分享下方房號<br>邀請一位夥伴</small></div></section>`;
  const hero = HEROES.find(item => item.id === player?.hero) || HEROES[0];
  const attacking = Boolean(effect && effect.player === player.id);
  const hit = effect?.correct && effect?.player !== player?.id;
  const sprite = `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking ? 'attack' : 'idle'}.webp`;
  return `<section class="duel-fighter duel-fighter-${side}${attacking ? ` is-attacking attack-${effect.type}` : ''}${hit ? ' is-hit' : ''}${attacking && !effect.correct ? ' is-missing' : ''}" style="--hero-color:${hero.color}">
    <div class="duel-fighter-hud"><div><strong>${escapeHtml(player?.name || '等待玩家')}</strong><small>${escapeHtml(hero.name)} · ${score} 分</small></div>
      <div class="duel-health" aria-label="生命值 ${health}"><span style="width:${Math.max(0,Math.min(100,health/DUEL_STARTING_HEALTH*100))}%"></span></div><b>${health} HP</b></div>
    <div class="duel-fighter-floor"><img src="${sprite}" alt="${escapeHtml(hero.name)}角色"></div>
  </section>`;
}

export function createDuelView({ onAnswer, onAccept, onCancel, onExit, onSound } = {}) {
  const root = document.createElement('div');
  root.className = 'duel-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '不打不相識數學對決');
  document.body.append(root);
  let lastEventSeq = -1;
  let currentEffect = null;
  let effectTimer = null;
  let latest = null;
  let lastStatus = null;
  let impactTimer = null;

  function update(state, myUserId, { localMode = false, gameMode = null } = {}) {
    if (!state) return;
    latest = [state, myUserId, { localMode, gameMode }];
    const mode = validMode(gameMode || modeForMatch(state.id));
    root.dataset.gameMode = mode;
    root.setAttribute('aria-label', DUEL_MODES[mode].title);
    const challenger = state.challenger;
    const opponent = state.opponent;
    const mySeat = myUserId === challenger?.id ? 0 : myUserId === opponent?.id ? 1 : -1;
    const active = state.status === 'playing';
    if (mode !== 'duel' && state.status !== lastStatus) {
      if (active) onSound?.(`${mode}-start`);
      if (state.status === 'ended' && state.winner) onSound?.(`${mode}-win`);
    }
    lastStatus = state.status;
    const eligible = Array.isArray(state.eligible) && state.eligible.includes(myUserId);
    const seq = Number(state.eventSeq) || 0;
    const newEvent = seq > lastEventSeq && lastEventSeq >= 0 ? state.lastEvent : null;
    if (currentEffect && seq === lastEventSeq && !newEvent && active) return;
    if (!active) { currentEffect = null; clearTimeout(effectTimer); }
    lastEventSeq = seq;
    if (newEvent && root.isConnected) {
      clearTimeout(impactTimer);
      if (mode !== 'duel' && newEvent.correct) {
        onSound?.(mode === 'tug' ? 'tug-pull' : 'tank-fire');
        if (mode === 'tank') impactTimer = setTimeout(() => onSound?.('tank-hit'), 300);
      }
      const attacker = newEvent.player === challenger?.id ? challenger : opponent;
      const type = ['energy', 'punch', 'kick'][(seq - 1) % 3];
      currentEffect = { ...newEvent, type, profile: DD2P_ATTACKS[attacker?.hero]?.[type] };
      clearTimeout(effectTimer);
      effectTimer = setTimeout(() => { currentEffect = null; if (root.isConnected && latest) update(...latest); }, 780);
    }
    const effect = currentEffect;
    const sceneUrl = new URL(`${base}duel/dd2p/scenes/daxi-gate.webp`, document.baseURI).href;
    const result = state.status === 'ended'
      ? state.winner === myUserId ? '你贏了！' : state.winner ? '這場由對手勝出！' : '平手！再來一場吧！'
      : state.status === 'cancelled' ? '這場對決已結束。' : '';
    const choicesFor = (seat, player) => `<div class="duel-choices-group"><b>${escapeHtml(player?.name || '玩家')} 作答</b><div class="duel-choices">${state.question.choices.map((choice,index) =>
      `<button type="button" data-duel-choice="${index}" data-duel-seat="${seat}"${localMode ? (state.eligible?.includes(player?.id) ? '' : ' disabled') : (eligible ? '' : ' disabled')}>${escapeHtml(choice)}</button>`).join('')}</div></div>`;
    const prompt = active && state.question ? `<div class="duel-question"><span>第 ${Math.min(5,state.questionIndex+1)}／5 題</span>
      <h2>${escapeHtml(state.question.prompt)}</h2>${localMode ? `<div class="duel-local-choices">${choicesFor(0,challenger)}${choicesFor(1,opponent)}</div>` : choicesFor(mySeat, mySeat === 0 ? challenger : opponent)}
      <p>${localMode ? '兩位玩家各按自己的答案；先按的人取得作答權。' : eligible ? mode === 'tug' ? '搶先答對，往自己這側用力拉！' : mode === 'tank' ? '搶先答對，裝填發射！' : '搶先選出答案，答對就發動攻擊！' : '等待對手作答或下一題……'}</p></div>` : '';
    const waiting = state.status === 'waiting'
      ? `<div class="duel-waiting"><h2>等待另一位玩家上場</h2><p>${state.kind === 'practice'
        ? `分享練習房號 <strong>${escapeHtml(state.code)}</strong> 給朋友。`
        : `${escapeHtml(opponent?.name)} 收到挑戰後即可開始。`}</p>${mySeat === 1
        ? '<button type="button" id="duel-accept" class="duel-primary">接受挑戰，開始 5 題快打</button>' : ''}</div>` : '';
    const arena = mode === 'duel' ? `<div class="duel-arena" aria-label="大溪校門口戰鬥舞台" style="--duel-scene:url('${sceneUrl}')">${heroCard(challenger,state.health?.[0] ?? DUEL_STARTING_HEALTH,state.scores?.[0] ?? 0,'left',effect)}<span class="duel-versus">VS</span>${heroCard(opponent,state.health?.[1] ?? DUEL_STARTING_HEALTH,
        state.scores?.[1] ?? 0,'right',effect)}${effect ? `<div class="duel-effect ${effect.correct ? 'duel-effect-hit' : 'duel-effect-miss'} attack-${effect.type} from-${effect.player === challenger?.id ? 'left' : 'right'}" style="--attack-accent:${escapeHtml(effect.profile?.color || '#ffe36b')}"><span class="duel-projectile">${escapeHtml(effect.profile?.glyph || '✦')}</span><b>${escapeHtml(effect.correct ? effect.profile?.callout || '答對攻擊！' : '再試一次！')}</b>${effect.correct ? '<em>−10 HP</em>' : ''}</div>` : ''}</div>` : buildMiniArena(mode, state, effect, base, HEROES, sceneUrl);
    root.innerHTML = `<div class="duel-stage"><header><div><small>DD2P · 大溪校門對決</small><h1>${DUEL_MODES[mode].title}</h1><p>${state.kind === 'formal' ? '校園對決 · 勝者獲得 30 枚金幣' : '練習對決 · 不計入金幣與排行'}</p></div>
      <button type="button" id="duel-leave" aria-label="${active ? '認輸並返回' : '返回練習區或棋盤'}">${active ? '認輸返回' : '返回'}</button></header>
      ${arena}
      <p class="duel-mode-note">${DUEL_MODES[mode].note}</p>${waiting}${prompt}${result ? `<div class="duel-result"><h2>${escapeHtml(result)}</h2><p>${state.kind === 'formal' && state.winner ? '勝者取得 30 枚金幣，敗者不扣金幣。' : '謝謝一起練習！'}</p><button type="button" id="duel-done" class="duel-primary">返回${state.kind === 'formal' ? '棋盤' : '練習區'}</button></div>` : ''}
    </div>`;
    root.querySelectorAll('[data-duel-choice]').forEach(button => button.addEventListener('click', () => {
      root.querySelectorAll('[data-duel-choice]').forEach(choice => { choice.disabled = true; });
      onAnswer?.(state.questionIndex, Number(button.dataset.duelChoice), Number(button.dataset.duelSeat));
    }));
    root.querySelector('#duel-accept')?.addEventListener('click', () => onAccept?.());
    root.querySelector('#duel-leave')?.addEventListener('click', () => active ? onCancel?.() : onExit?.());
    root.querySelector('#duel-done')?.addEventListener('click', () => onExit?.());
  }

  return { root, update, dispose: () => { clearTimeout(effectTimer); clearTimeout(impactTimer); root.remove(); } };
}
