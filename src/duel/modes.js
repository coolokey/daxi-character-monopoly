export const DUEL_MODES = Object.freeze({
  duel: { title: '不打不相識', note: '答對發動專屬招式，5 題搶答快打', icon: '⚔' },
  tug: { title: '校園拔河比賽', note: '答對就拉繩，5 題後答對較多的一方獲勝', icon: '⚑' },
  tank: { title: '校門坦克大戰', note: '答對取得砲彈，調角度與火力，親手瞄準發射', icon: '▰' },
});
const ids = Object.keys(DUEL_MODES);
const TUG_POSE_HEROES = new Set(['track-sprinter', 'science-maker', 'street-dancer']);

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

function tugGripHandsSvg(hero) {
  const cuff = escape(hero.color || '#f47935');
  const trim = escape(hero.accent || '#fff4df');
  return `<svg class="tug-grip-hands" viewBox="0 0 96 64" aria-hidden="true">
    <path d="M4 34L26 30" stroke="${cuff}" stroke-width="11" stroke-linecap="round"/>
    <path d="M12 45L39 42" stroke="#ffd8b4" stroke-width="12" stroke-linecap="round"/>
    <rect x="18" y="21" width="12" height="16" rx="4" fill="${cuff}" stroke="#3b2014" stroke-width="3"/>
    <rect x="21" y="23" width="4" height="12" rx="2" fill="${trim}"/>
    <g transform="translate(28,15)">
      <rect x="0" y="2" width="26" height="22" rx="9" fill="#ffd8b4" stroke="#3b2014" stroke-width="3.2"/>
      <path d="M7 3V22M14 3V22M20 4V21" stroke="#c8825a" stroke-width="2.2" stroke-linecap="round"/>
    </g>
    <g transform="translate(52,18)">
      <rect x="0" y="2" width="26" height="22" rx="9" fill="#ffd8b4" stroke="#3b2014" stroke-width="3.2"/>
      <path d="M7 3V22M14 3V22M20 4V21" stroke="#c8825a" stroke-width="2.2" stroke-linecap="round"/>
    </g>
    <path d="M82 10L92 4M84 22L94 22" stroke="#fff6b8" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function tankCockpitControlsSvg(variant) {
  const panel = variant === 'orange' ? '#e87928' : '#2a8bd1';
  const accent = variant === 'orange' ? '#ffd985' : '#bceeff';
  return `<svg class="tank-cockpit-controls" viewBox="0 0 120 56" aria-hidden="true">
    <g class="tank-lever-left">
      <line x1="36" y1="44" x2="29" y2="17" stroke="#331d14" stroke-width="7.5" stroke-linecap="round"/>
      <line x1="36" y1="44" x2="29" y2="17" stroke="#8999ab" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="28" cy="14" r="7.5" fill="#ff5238" stroke="#331d14" stroke-width="3"/>
      <circle cx="26" cy="12" r="2.3" fill="#ffd9c9"/>
      <rect x="19" y="13" width="17" height="14" rx="6" fill="#ffd8b4" stroke="#331d14" stroke-width="2.8"/>
      <path d="M24 14V26M29 14V26" stroke="#c8825a" stroke-width="1.8"/>
    </g>
    <g class="tank-lever-right">
      <line x1="78" y1="44" x2="86" y2="15" stroke="#331d14" stroke-width="7.5" stroke-linecap="round"/>
      <line x1="78" y1="44" x2="86" y2="15" stroke="#8999ab" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="87" cy="12" r="7.5" fill="#ffca38" stroke="#331d14" stroke-width="3"/>
      <circle cx="85" cy="10" r="2.3" fill="#fff7cc"/>
      <rect x="78" y="11" width="17" height="14" rx="6" fill="#ffd8b4" stroke="#331d14" stroke-width="2.8"/>
      <path d="M83 12V24M88 12V24" stroke="#c8825a" stroke-width="1.8"/>
    </g>
    <path d="M12 40Q60 32 108 40L102 53H18Z" fill="${panel}" stroke="#331d14" stroke-width="3.2"/>
    <rect x="42" y="39" width="36" height="10" rx="4" fill="#173247" stroke="${accent}" stroke-width="2"/>
    <circle cx="52" cy="44" r="2.2" fill="#70ff9c"/>
    <rect x="58" y="42" width="15" height="4" rx="2" fill="#ffe175"/>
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
    if (mode === 'tank') {
      const sprite = `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking ? 'attack' : 'idle'}.webp`;
      const variant = index === 0 ? 'orange' : 'blue';
      const hullSrc = `${base}duel/dd2p/props/tank-${variant}.webp`;
      return `<div class="mini-team mini-team-${side}${aiming ? ' is-aiming' : ''}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}">
        <div class="mini-tank mini-tank-${variant}" role="img" aria-label="${escape(hero.name)}坐在艙內操作卡通坦克">
          <img class="mini-tank-pilot" src="${escape(sprite)}" alt="${escape(hero.name)}角色">
          ${tankBarrelSvg(variant)}
          <img class="mini-tank-hull" src="${escape(hullSrc)}" alt="${variant === 'orange' ? '橘色' : '藍色'}卡通坦克">
          ${tankCockpitControlsSvg(variant)}
        </div>
      </div>`;
    }
    const hasTugPose = TUG_POSE_HEROES.has(hero.id);
    const sprite = hasTugPose
      ? `${base}duel/dd2p/campus-heroes/${hero.id}/tug.webp`
      : `${base}duel/dd2p/campus-heroes/${hero.id}/${attacking ? 'attack' : 'idle'}.webp`;
    return `<div class="mini-team mini-team-${side}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}">
      <div class="mini-puller${hasTugPose ? ' has-tug-pose' : ''}" role="img" aria-label="${escape(hero.name)}雙手緊握麻繩奮力拔河">
        <img class="mini-hero-img" src="${escape(sprite)}" alt="${escape(hero.name)}角色">
        ${!hasTugPose ? tugGripHandsSvg(hero) : ''}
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
