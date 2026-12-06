export const DUEL_MODES = Object.freeze({
  duel: { title: '不打不相識', note: '答對發動專屬招式，5 題搶答快打', icon: '⚔' },
  tug: { title: '校園拔河比賽', note: '答對就拉繩，5 題後答對較多的一方獲勝', icon: '⚑' },
  tank: { title: '校門坦克大戰', note: '答對取得砲彈，調角度與火力，親手瞄準發射', icon: '▰' },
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

function tankBarrelSvg(variant) {
  const accent = variant === 'orange' ? '#ffd985' : '#bceeff';
  const body = variant === 'orange' ? '#f59f3c' : '#43a9e6';
  return `<svg class="tank-barrel" viewBox="0 0 110 34" aria-hidden="true">
    <rect x="6" y="10" width="84" height="14" rx="5" fill="${body}" stroke="#331d14" stroke-width="3.5"/>
    <rect x="10" y="12.5" width="76" height="4" rx="2" fill="${accent}" opacity=".8"/>
    <rect x="82" y="6" width="22" height="22" rx="6" fill="${accent}" stroke="#331d14" stroke-width="3.5"/>
    <rect x="86" y="9" width="7" height="16" rx="2" fill="${body}" opacity=".45"/>
  </svg>`;
}

export function buildMiniArena(mode, state, effect, base, heroes, sceneUrl) {
  const players = [state.challenger, state.opponent];
  const playingActor = effect?.player === players[0]?.id ? 'left' : 'right';
  const scores = state.scores || [0, 0];
  const sides = ['left', 'right'];

  const hudCards = players.map((player, index) => {
    const hero = heroes.find(item => item.id === player?.hero) || heroes[index] || heroes[0];
    const side = sides[index];
    const barPercent = mode === 'tank'
      ? Math.max(0, Math.min(100, (state.health?.[index] ?? 50) * 2))
      : Math.max(0, Math.min(100, (scores[index] || 0) * 20));
    const subline = `${escape(hero.name)} · ${scores[index]} 分${mode === 'tank' ? ` · ${state.health?.[index] ?? 50} 盾值` : ''}`;
    return `<div class="mini-team-hud mini-hud-${side}" style="--team-color:${hero.color}">
      <strong>${escape(player?.name || '等待夥伴')}</strong>
      <span>${subline}</span>
      <div class="mini-team-bar"><i style="width:${barPercent}%"></i></div>
    </div>`;
  });

  const hudBar = `<div class="mini-hud-bar">${hudCards[0]}<div class="arena-round">ROUND ${Math.min(5, state.questionIndex + 1)}<small>／5</small></div>${hudCards[1]}</div>`;

  const fighters = players.map((player, index) => {
    const hero = heroes.find(item => item.id === player?.hero) || heroes[index] || heroes[0];
    const side = sides[index];
    const attacking = Boolean(effect?.correct && player?.id && effect.player === player.id);
    const hit = Boolean(effect?.correct && player?.id && effect.player !== player.id);
    const aiming = Boolean(state.pendingShot?.player === player?.id && player?.id);
    if (!player?.id) {
      return `<div class="mini-team mini-team-${side}" style="--team-color:${hero.color}"><div class="mini-empty">？<small>等待加入</small></div></div>`;
    }
    const sprite = `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking ? 'attack' : 'idle'}.webp`;
    if (mode === 'tank') {
      const variant = index === 0 ? 'orange' : 'blue';
      const hullSrc = `${base}duel/dd2p/props/tank-${variant}.webp`;
      return `<div class="mini-team mini-team-${side}${aiming ? ' is-aiming' : ''}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}">
        <div class="mini-tank mini-tank-${variant}" role="img" aria-label="${escape(hero.name)}坐在艙內操作卡通坦克">
          <img class="mini-tank-pilot" src="${escape(sprite)}" alt="${escape(hero.name)}角色">
          ${tankBarrelSvg(variant)}
          <img class="mini-tank-hull" src="${escape(hullSrc)}" alt="${variant === 'orange' ? '橘色' : '藍色'}卡通坦克">
        </div>
      </div>`;
    }
    return `<div class="mini-team mini-team-${side}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}">
      <div class="mini-puller" role="img" aria-label="${escape(hero.name)}奮力拔河">
        <img class="mini-hero-img" src="${escape(sprite)}" alt="${escape(hero.name)}角色">
        ${attacking ? '<em class="mini-badge mini-badge-pull">用力拉！</em>' : hit ? '<em class="mini-badge mini-badge-slip">💦 撐住！</em>' : ''}
      </div>
    </div>`;
  }).join('');

  const before = [...scores];
  if (effect?.correct) before[playingActor === 'left' ? 0 : 1] = Math.max(0, before[playingActor === 'left' ? 0 : 1] - 1);

  const tug = `<div class="tug-lane" aria-hidden="true"></div>
    <div class="tug-centerline" aria-hidden="true"></div>
    <div class="tug-rope${effect?.correct ? ' is-pulling' : ''}" style="--pull:${tugPosition(scores)}%;--pull-from:${tugPosition(before)}%">
      ${braidedRopeSvg()}
      <span class="tug-flag" aria-hidden="true">⚑</span>
    </div>`;

  const shotText = effect?.damage === 0
    ? '落空！差一點點'
    : effect?.damage === 5
      ? '擦邊！−5 盾值'
      : '命中！−10 盾值';
  const shot = mode === 'tank' && effect && (effect.kind === 'shot' || effect.correct)
    ? `<div class="tank-shot from-${playingActor}${effect.damage === 0 ? ' is-miss' : ''}"><b>${shotText}</b></div>`
    : '';
  const tankFloor = mode === 'tank'
    ? `<div class="tank-lane" aria-hidden="true"><span>0m</span><span>120m</span><span>240m</span></div>`
    : '';

  return `<div class="mini-arena mini-arena-${mode}" aria-label="${DUEL_MODES[mode].title}舞台" style="--mini-scene:url('${escape(sceneUrl)}')">
    ${hudBar}
    ${mode === 'tug' ? tug : tankFloor}
    ${fighters}
    ${shot}
  </div>`;
}
