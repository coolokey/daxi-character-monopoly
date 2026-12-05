import { HEROES } from '../characters.js';
import { DUEL_STARTING_HEALTH } from './state.js';

const base = import.meta.env?.BASE_URL ?? './';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function heroCard(player, health, score, active, side) {
  const hero = HEROES.find(item => item.id === player?.hero) || HEROES[0];
  return `<div class="duel-hero duel-hero-${side}${active ? ' is-active' : ''}" style="--hero-color:${hero.color}">
    <div class="duel-hero-art"><img src="${base}${hero.portrait}" alt="${escapeHtml(hero.name)}"></div>
    <div class="duel-hero-info"><strong>${escapeHtml(player?.name || '等待玩家')}</strong><small>${escapeHtml(hero.name)}</small>
      <div class="duel-health" aria-label="生命值 ${health}"><span style="width:${Math.max(0,Math.min(100,health/DUEL_STARTING_HEALTH*100))}%"></span></div>
      <b>${health} HP　·　${score} 分</b></div>
  </div>`;
}

export function createDuelView({ onAnswer, onAccept, onCancel, onExit } = {}) {
  const root = document.createElement('div');
  root.className = 'duel-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '不打不相識數學對決');
  document.body.append(root);
  let lastEventSeq = -1;
  let lastQuestionIndex = -1;

  function update(state, myUserId, { localMode = false } = {}) {
    if (!state) return;
    const challenger = state.challenger;
    const opponent = state.opponent;
    const mySeat = myUserId === challenger?.id ? 0 : myUserId === opponent?.id ? 1 : -1;
    const active = state.status === 'playing';
    const eligible = Array.isArray(state.eligible) && state.eligible.includes(myUserId);
    const seq = Number(state.eventSeq) || 0;
    const newEvent = seq > lastEventSeq && lastEventSeq >= 0 ? state.lastEvent : null;
    lastEventSeq = seq;
    if (newEvent && root.isConnected) {
      root.classList.remove('duel-hit', 'duel-miss');
      void root.offsetWidth;
      root.classList.add(newEvent.correct ? 'duel-hit' : 'duel-miss');
    }
    const questionChanged = state.questionIndex !== lastQuestionIndex;
    lastQuestionIndex = state.questionIndex;
    if (questionChanged) root.classList.remove('duel-hit', 'duel-miss');
    const result = state.status === 'ended'
      ? state.winner === myUserId ? '你贏了！' : state.winner ? '這場由對手勝出！' : '平手！再來一場吧！'
      : state.status === 'cancelled' ? '這場對決已結束。' : '';
    const choicesFor = (seat, player) => `<div class="duel-choices-group"><b>${escapeHtml(player?.name || '玩家')} 作答</b><div class="duel-choices">${state.question.choices.map((choice,index) =>
      `<button type="button" data-duel-choice="${index}" data-duel-seat="${seat}"${localMode ? (state.eligible?.includes(player?.id) ? '' : ' disabled') : (eligible ? '' : ' disabled')}>${escapeHtml(choice)}</button>`).join('')}</div></div>`;
    const prompt = active && state.question ? `<div class="duel-question"><span>第 ${Math.min(5,state.questionIndex+1)}／5 題</span>
      <h2>${escapeHtml(state.question.prompt)}</h2>${localMode ? `<div class="duel-local-choices">${choicesFor(0,challenger)}${choicesFor(1,opponent)}</div>` : choicesFor(mySeat, mySeat === 0 ? challenger : opponent)}
      <p>${localMode ? '兩位玩家各按自己的答案；先按的人取得作答權。' : eligible ? '搶先選出答案，答對就發動攻擊！' : '等待對手作答或下一題……'}</p></div>` : '';
    const waiting = state.status === 'waiting'
      ? `<div class="duel-waiting"><h2>等待另一位玩家上場</h2><p>${state.kind === 'practice'
        ? `分享練習房號 <strong>${escapeHtml(state.code)}</strong> 給朋友。`
        : `${escapeHtml(opponent?.name)} 收到挑戰後即可開始。`}</p>${mySeat === 1
        ? '<button type="button" id="duel-accept" class="duel-primary">接受挑戰，開始 5 題快打</button>' : ''}</div>` : '';
    root.innerHTML = `<div class="duel-stage"><header><div><small>DDP STYLE · MATH BATTLE</small><h1>不打不相識</h1><p>${state.kind === 'formal' ? '校園對決 · 勝者獲得 30 枚金幣' : '練習對決 · 不計入金幣與排行'}</p></div>
      <button type="button" id="duel-leave" aria-label="${active ? '認輸並返回' : '返回練習區或棋盤'}">${active ? '認輸返回' : '返回'}</button></header>
      <div class="duel-arena">${heroCard(challenger,state.health?.[0] ?? DUEL_STARTING_HEALTH,state.scores?.[0] ?? 0,
        newEvent?.player === challenger?.id,'left')}<span class="duel-versus">VS</span>${heroCard(opponent,state.health?.[1] ?? DUEL_STARTING_HEALTH,
        state.scores?.[1] ?? 0,newEvent?.player === opponent?.id,'right')}</div>
      ${waiting}${prompt}${result ? `<div class="duel-result"><h2>${escapeHtml(result)}</h2><p>${state.kind === 'formal' && state.winner ? '勝者取得 30 枚金幣，敗者不扣金幣。' : '謝謝一起練習！'}</p><button type="button" id="duel-done" class="duel-primary">返回${state.kind === 'formal' ? '棋盤' : '練習區'}</button></div>` : ''}
    </div>`;
    root.querySelectorAll('[data-duel-choice]').forEach(button => button.addEventListener('click', () => {
      root.querySelectorAll('[data-duel-choice]').forEach(choice => { choice.disabled = true; });
      onAnswer?.(state.questionIndex, Number(button.dataset.duelChoice), Number(button.dataset.duelSeat));
    }));
    root.querySelector('#duel-accept')?.addEventListener('click', () => onAccept?.());
    root.querySelector('#duel-leave')?.addEventListener('click', () => active ? onCancel?.() : onExit?.());
    root.querySelector('#duel-done')?.addEventListener('click', () => onExit?.());
  }

  return { root, update, dispose: () => root.remove() };
}
