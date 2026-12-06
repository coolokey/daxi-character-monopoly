import {tugAthlete,cockpitTank} from './athletes.js';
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

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
export function buildMiniArena(mode, state, effect, base, heroes, sceneUrl) {
  const players = [state.challenger, state.opponent];
  const playingActor = effect?.player === players[0]?.id ? 'left' : 'right';
  const scores = state.scores || [0, 0];
  const sides = ['left','right'];
  const fighters = players.map((player, index) => {
    const hero = heroes.find(hero => hero.id === player?.hero) || heroes[0];
    const attacking = Boolean(effect?.correct && player?.id && effect.player === player.id);
    const hit = Boolean(effect?.correct && player?.id && effect.player !== player.id);
    return `<div class="mini-team mini-team-${sides[index]}${state.pendingShot?.player===player?.id && player?.id ? ' is-aiming' : ''}${attacking ? ' is-performing' : ''}${hit ? ' is-struck' : ''}" style="--team-color:${hero.color}"><div class="mini-team-hud"><strong>${escape(player?.name || '等待夥伴')}</strong><span>${escape(hero.name)} · ${scores[index]} 分${mode === 'tank' ? ` · ${state.health?.[index] ?? 50} 盾值` : ''}</span><div class="mini-team-bar"><i style="width:${mode==='tank'?(state.health?.[index]??50)*2:scores[index]*20}%"></i></div></div>${player?.id ? mode === 'tank' ? `<div class="mini-tank" role="img" aria-label="${escape(hero.name)}坐在艙內操作坦克">${cockpitTank(hero)}</div>` : `<div class="mini-puller" role="img" aria-label="${escape(hero.name)}雙手握繩後仰拔河">${tugAthlete(hero)}</div>` : '<div class="mini-empty">？<small>等待加入</small></div>'}</div>`;
  }).join('');
  const before = [...scores];
  if (effect?.correct) before[playingActor === 'left' ? 0 : 1] = Math.max(0, before[playingActor === 'left' ? 0 : 1] - 1);
  const tug = `<div class="tug-centerline"></div><div class="tug-rope${effect?.correct ? ' is-pulling' : ''}" style="--pull:${tugPosition(scores)}%;--pull-from:${tugPosition(before)}%"><span class="tug-flag">⚑</span></div><div class="mini-status">${state.status === 'ended' ? state.winner ? '拔河結束！' : '勢均力敵！' : '先答對，把旗標拉向自己這一側！'}</div>`;
  const landingPercent=Math.max(10,Math.min(96,26+48*((effect?.landing??240)/(effect?.distance??240))));
  const apexPercent=effect?.power?Math.max(5,56-effect.power**2*Math.sin((effect.angle||45)*Math.PI/180)**2/19.6*480/(effect.distance||240)/3):33;
  const shot = effect && (effect.kind==='shot'||effect.correct) ? `<div class="tank-shot from-${playingActor}${effect.damage===0?' is-miss':''}" style="--shot-end:${landingPercent}%;--shot-apex:${apexPercent}%"><i></i><b>${effect.damage===0?'落空！':effect.damage===5?'擦邊！−5 盾值':'命中！−10 盾值'}</b></div>` : '';
  return `<div class="mini-arena mini-arena-${mode}" aria-label="${DUEL_MODES[mode].title}舞台" style="--mini-scene:url('${escape(sceneUrl)}')"><div class="arena-decor" aria-hidden="true"><div class="arena-bunting">▾ ▾ ▾ ▾ ▾ ▾ ▾ ▾ ▾ ▾ ▾ ▾</div><div class="arena-field"></div><div class="arena-crowd">● ● ● ● ● ● ● ● ● ● ● ●</div></div><div class="arena-round">ROUND ${Math.min(5,state.questionIndex+1)}<small>／5</small></div>${fighters}${mode === 'tug' ? tug : `<div class="tank-center-mark">VS</div>${shot}<div class="mini-status">${state.status === 'ended' ? '本場結束！' : '答對取得砲彈 → 瞄準 → 親手發射！'}</div>`}</div>`;
}
