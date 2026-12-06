import { HEROES } from '../characters.js';
import { DUEL_STARTING_HEALTH } from './state.js';
import { DD2P_ATTACKS } from './dd2p-attacks.js';
import { DUEL_MODES, modeForMatch, validMode, buildMiniArena } from './modes.js';
import './modes.css';
import {calculateTankShot,tankDistance} from './tank.js';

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

export function createDuelView({ onAnswer, onAccept, onCancel, onExit, onSound, onFire } = {}) {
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
  let aimAngle=45,aimPower=45;
  let scene3d=null,sceneMode=null,sceneLoading=null,sceneState=null;
  const sceneHost=document.createElement('div');sceneHost.className='mini-3d-host';
  sceneHost.addEventListener('scene-ready',()=>{sceneHost.parentElement?.classList.add('has-3d');scene3d?.setAim(aimAngle,aimPower);});
  sceneHost.addEventListener('scene-error',()=>sceneHost.parentElement?.classList.remove('has-3d'));
  function syncScene(mode,state){
    sceneState=state;
    if(mode==='duel'){scene3d?.dispose();scene3d=null;sceneMode=null;return;}
    const arena=root.querySelector('.mini-arena');if(!arena)return;
    arena.append(sceneHost);if(sceneHost.dataset.ready==='true')arena.classList.add('has-3d');
    if(scene3d && sceneMode!==mode){scene3d.dispose();scene3d=null;}
    sceneMode=mode;
    if(scene3d){scene3d.update(state);return;}
    if(!sceneLoading){sceneLoading=import('./scene3d.js').then(({createDuelScene})=>{
      if(!root.isConnected||sceneMode==='duel')return;
      try{scene3d=createDuelScene(sceneHost,sceneMode,HEROES,{reduced:document.body.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches});scene3d.update(sceneState);}catch(error){sceneHost.dataset.ready='error';sceneHost.dataset.error=error.message;}
    }).catch(()=>{sceneHost.dataset.ready='error';sceneHost.parentElement?.classList.remove('has-3d');}).finally(()=>{sceneLoading=null;});}
  }

  function update(state, myUserId, { localMode = false, gameMode = null } = {}) {
    if (!state) return;
    latest = [state, myUserId, { localMode, gameMode }];
    const mode = validMode(gameMode || state.gameMode || modeForMatch(state.id));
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
    if (state.pendingShot && seq===lastEventSeq && active) return;
    if (newEvent?.kind==='aim') {currentEffect=null;clearTimeout(effectTimer);}
    if (currentEffect && seq === lastEventSeq && !newEvent && active) return;
    if (!active) { currentEffect = null; clearTimeout(effectTimer); }
    lastEventSeq = seq;
    if (newEvent && newEvent.kind!=='aim' && root.isConnected) {
      clearTimeout(impactTimer);
      if (mode !== 'duel' && (newEvent.correct || newEvent.kind==='shot')) {
        onSound?.(mode === 'tug' ? 'tug-pull' : 'tank-fire');
        if (mode === 'tank' && newEvent.correct) impactTimer = setTimeout(() => onSound?.('tank-hit'), 300);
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
    const prompt = active && state.question && !state.pendingShot ? `<div class="duel-question"><span>第 ${Math.min(5,state.questionIndex+1)}／5 題</span>
      <h2>${escapeHtml(state.question.prompt)}</h2>${localMode ? `<div class="duel-local-choices">${choicesFor(0,challenger)}${choicesFor(1,opponent)}</div>` : choicesFor(mySeat, mySeat === 0 ? challenger : opponent)}
      <p>${localMode ? '兩位玩家各按自己的答案；先按的人取得作答權。' : eligible ? mode === 'tug' ? '搶先答對，往自己這側用力拉！' : mode === 'tank' ? '搶先答對，裝填發射！' : '搶先選出答案，答對就發動攻擊！' : '等待對手作答或下一題……'}</p></div>` : '';
    const canFire=state.pendingShot && (localMode || state.pendingShot.player===myUserId);
    const aiming=active && state.pendingShot ? `<section class="tank-aim-panel"><span class="aim-label">${canFire?'答對了！輪到你瞄準':'對手瞄準中，準備迎擊'}</span><h2>目標距離 ${tankDistance(state.questionIndex)} 公尺</h2>${canFire?`<div class="aim-inputs"><label>砲管角度 <output id="aim-angle-value">${aimAngle}°</output><input id="tank-angle" type="range" min="15" max="75" step="1" value="${aimAngle}"></label><label>發射火力 <output id="aim-power-value">${aimPower}</output><input id="tank-power" type="range" min="30" max="75" step="1" value="${aimPower}"></label></div><p id="tank-aim-readout" aria-live="polite"></p><button type="button" id="tank-fire" class="duel-primary">發射！</button>`:'<p>對手答對取得一發砲彈，發射後會自動進入下一題。</p>'}</section>`:'';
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
      <p class="duel-mode-note">${DUEL_MODES[mode].note}</p>${waiting}${aiming}${prompt}${result ? `<div class="duel-result"><h2>${escapeHtml(result)}</h2><p>${state.kind === 'formal' && state.winner ? '勝者取得 30 枚金幣，敗者不扣金幣。' : '謝謝一起練習！'}</p><button type="button" id="duel-done" class="duel-primary">返回${state.kind === 'formal' ? '棋盤' : '練習區'}</button></div>` : ''}
    </div>`;
    syncScene(mode,state);
    root.querySelectorAll('[data-duel-choice]').forEach(button => button.addEventListener('click', () => {
      root.querySelectorAll('[data-duel-choice]').forEach(choice => { choice.disabled = true; });
      onAnswer?.(state.questionIndex, Number(button.dataset.duelChoice), Number(button.dataset.duelSeat));
    }));
    if(canFire && active){
      const preview=()=>{
        const shot=calculateTankShot(aimAngle,aimPower,state.questionIndex);scene3d?.setAim(aimAngle,aimPower);
        root.querySelector('#aim-angle-value').textContent=aimAngle+'°';root.querySelector('#aim-power-value').textContent=aimPower;
        root.querySelector('#tank-aim-readout').textContent=`預估落點 ${Math.round(shot.landing)} 公尺 · ${shot.damage===10?'瞄準中心！':shot.damage===5?'可能擦邊，再調整一下！':'距離還不準，試試角度與火力。'}`;
        const arena=root.querySelector('.mini-arena-tank');let svg=arena?.querySelector('.tank-trajectory');
        if(arena&&!svg){arena.insertAdjacentHTML('beforeend','<svg class="tank-trajectory" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-label="預估彈道"><path/><circle r="10"/></svg>');svg=arena.querySelector('.tank-trajectory');}
        if(svg){const right=state.pendingShot.player===opponent?.id;const scale=480/shot.distance;const rad=aimAngle*Math.PI/180;const flight=2*aimPower*Math.sin(rad)/9.8;
          const points=Array.from({length:31},(_,i)=>{const t=flight*i/30;return [260+aimPower*Math.cos(rad)*t*scale,190-(aimPower*Math.sin(rad)*t-4.9*t*t)*scale];});
          svg.style.transform=right?'scaleX(-1)':'';svg.querySelector('path').setAttribute('d',points.map(([x,y],i)=>(i?'L':'M')+x+','+y).join(' '));svg.querySelector('circle').setAttribute('cx',String(points.at(-1)[0]));svg.querySelector('circle').setAttribute('cy','190');
          arena.style.setProperty('--aim-angle',aimAngle+'deg');}
      };
      root.querySelector('#tank-angle').addEventListener('input',e=>{aimAngle=Number(e.target.value);preview();});
      root.querySelector('#tank-power').addEventListener('input',e=>{aimPower=Number(e.target.value);preview();});
      root.querySelector('#tank-fire').onclick=e=>{e.currentTarget.disabled=true;onFire?.(aimAngle,aimPower);};preview();
    }
    root.querySelector('#duel-accept')?.addEventListener('click', () => onAccept?.());
    root.querySelector('#duel-leave')?.addEventListener('click', () => active ? onCancel?.() : onExit?.());
    root.querySelector('#duel-done')?.addEventListener('click', () => onExit?.());
  }

  return { root, update, dispose: () => { clearTimeout(effectTimer); clearTimeout(impactTimer); scene3d?.dispose();sceneMode='duel';root.remove(); } };
}
