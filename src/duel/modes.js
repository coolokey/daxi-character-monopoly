export const DUEL_MODES = Object.freeze({
  duel: { title: '不打不相識', note: '答對發動專屬招式，5 題搶答快打', icon: '⚔' },
  tug: { title: '校園拔河比賽', note: '答對就拉繩，5 題後答對較多的一方獲勝', icon: '⚑' },
  tank: { title: '校門坦克大戰', note: '答對自動瞄準發射，擊中對手扣 10 盾值', icon: '▰' },
});
const ids = Object.keys(DUEL_MODES);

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

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
function tankSvg() {
  return `<svg viewBox="0 0 240 135" aria-hidden="true"><ellipse cx="120" cy="125" rx="104" ry="9" fill="#061c3655"/><rect x="25" y="86" width="187" height="42" rx="21" fill="#20364b" stroke="#11223e" stroke-width="5"/>${[49,83,117,151,185].map(x=>`<circle cx="${x}" cy="107" r="12" fill="#89abb6" stroke="#102745" stroke-width="5"/>`).join('')}<path d="M34 84L52 61H179L209 85Z" fill="var(--team-color)" stroke="#fff4c0" stroke-width="4"/><path d="M87 61V30Q126 15 155 35V61" fill="var(--team-color)" stroke="#fff4c0" stroke-width="4"/><path d="M145 36L222 18L228 33L154 52Z" fill="#fff0ad" stroke="#183b5d" stroke-width="5"/><path d="M70 70H175" stroke="#ffffff77" stroke-width="5"/></svg>`;
}

export function buildMiniArena(mode, state, effect, base, heroes, sceneUrl) {
  const players = [state.challenger, state.opponent];
  const playingActor = effect?.player === players[0]?.id ? 'left' : 'right';
  const scores = state.scores || [0, 0];
  const sides = ['left','right'];
  const fighters = players.map((player, index) => {
    const hero = heroes.find(hero => hero.id === player?.hero) || heroes[0];
    const attacking = Boolean(effect?.correct && player?.id && effect.player === player.id);
    const hit = Boolean(effect?.correct && player?.id && effect.player !== player.id);
    return `<div class="mini-team mini-team-${sides[index]}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}"><div class="mini-team-hud"><strong>${escape(player?.name || '等待夥伴')}</strong><span>${escape(hero.name)} · ${scores[index]} 分${mode === 'tank' ? ` · ${state.health?.[index] ?? 50} 盾值` : ''}</span></div>${player?.id ? mode === 'tank' ? `<div class="mini-tank"><img class="mini-pilot" src="${base}${hero.portrait}" alt="${escape(hero.name)}駕駛">${tankSvg()}</div>` : `<img class="mini-puller" src="${base}duel/dd2p/campus-heroes/${hero.id}/idle.webp" alt="${escape(hero.name)}拔河">` : '<div class="mini-empty">？<small>等待加入</small></div>'}</div>`;
  }).join('');
  const before = [...scores];
  if (effect?.correct) before[playingActor === 'left' ? 0 : 1] = Math.max(0, before[playingActor === 'left' ? 0 : 1] - 1);
  const tug = `<div class="tug-centerline"></div><div class="tug-rope${effect?.correct ? ' is-pulling' : ''}" style="--pull:${tugPosition(scores)}%;--pull-from:${tugPosition(before)}%"><span class="tug-flag">⚑</span></div><div class="mini-status">${state.status === 'ended' ? state.winner ? '拔河結束！' : '勢均力敵！' : '先答對，把旗標拉向自己這一側！'}</div>`;
  const shot = effect?.correct ? `<div class="tank-shot from-${playingActor}"><i></i><b>命中！−10 盾值</b></div>` : '';
  return `<div class="mini-arena mini-arena-${mode}" aria-label="${DUEL_MODES[mode].title}舞台" style="--mini-scene:url('${escape(sceneUrl)}')">${fighters}${mode === 'tug' ? tug : `<div class="tank-center-mark">VS</div>${shot}<div class="mini-status">${state.status === 'ended' ? '本場結束！' : '答對裝填 → 自動瞄準 → 發射！'}</div>`}</div>`;
}
