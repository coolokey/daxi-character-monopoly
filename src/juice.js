let fxLayer = null;

function ensureLayer(target = 'auto') {
  if (typeof document === 'undefined') return null;
  const host = target === 'board'
    ? (document.getElementById('app') || document.body)
    : (document.querySelector('dialog[open]') || document.getElementById('app') || document.body);
  if (!host) return null;
  if (!fxLayer) {
    fxLayer = document.createElement('div');
    fxLayer.id = 'fx-layer';
    fxLayer.setAttribute('aria-hidden', 'true');
  }
  if (fxLayer.parentNode !== host) host.appendChild(fxLayer);
  return fxLayer;
}

/** Shows a bold, silent-friendly floating text callout in the overlay FX layer. */
export function spawnFloatText(text, { tone = 'gold', x = 50, y = 44, reduced = false, target = 'auto' } = {}) {
  const layer = ensureLayer(target);
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `fx-float tone-${tone}${reduced ? ' reduced' : ''}`;
  el.textContent = text;
  el.style.left = `${x}%`;
  el.style.top = `${y}%`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), reduced ? 950 : 1250);
}

/** Emits lightweight DOM confetti/star particles (capped <= 18 for mobile performance). */
export function spawnParticles(count = 14, { x = 50, y = 48, palette, reduced = false } = {}) {
  if (reduced) return;
  const layer = ensureLayer();
  if (!layer) return;
  const colors = palette || ['#ffd447', '#ff7b7b', '#5ed4e3', '#7fe08e', '#c196f5'];
  const total = Math.min(18, Math.max(4, count));
  for (let i = 0; i < total; i++) {
    const p = document.createElement('i');
    p.className = 'fx-particle';
    const angle = (i / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const dist = 55 + Math.random() * 95;
    p.style.left = `${x}%`;
    p.style.top = `${y}%`;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 24}px`);
    p.style.setProperty('--rot', `${Math.round(Math.random() * 360)}deg`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 820);
  }
}

/** A lightweight paper burst reserved for successful classroom claims and upgrades. */
export function spawnConfetti({x=50,y=44,reduced=false}={}){
  if(reduced)return;
  const layer=ensureLayer();if(!layer)return;
  const colors=['#ffcf43','#ff6f7d','#4fd4cf','#7ad883','#b78df0','#fff8d6'];
  for(let i=0;i<30;i++){
    const p=document.createElement('i'),angle=(i/30)*Math.PI*2,dist=75+Math.random()*125;
    p.className='fx-confetti';p.style.left=`${x}%`;p.style.top=`${y}%`;
    p.style.background=colors[i%colors.length];
    p.style.setProperty('--dx',`${Math.cos(angle)*dist}px`);
    p.style.setProperty('--dy',`${Math.sin(angle)*dist-25}px`);
    p.style.setProperty('--rot',`${Math.round((Math.random()-.5)*1080)}deg`);
    p.style.animationDelay=`${i%5*16}ms`;
    layer.appendChild(p);setTimeout(()=>p.remove(),1250);
  }
}

/** Briefly pulses a soft viewport edge glow on key moments. */
export function pulseScreen(tone = 'gold', { reduced = false } = {}) {
  if (reduced) return;
  const layer = ensureLayer();
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `fx-pulse tone-${tone}`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 380);
}

/** Plays an animated capsule reveal for Golden Pa Award landmark gacha draws. */
export function playGachaReveal(landmark, { reduced = false } = {}) {
  const layer = ensureLayer();
  if (!layer || !landmark || reduced) return Promise.resolve();
  return new Promise(resolve => {
    const card = document.createElement('div');
    card.className = 'fx-gacha-reveal';
    card.style.setProperty('--lm-color', landmark.color || '#ffd447');
    card.innerHTML = `<div class="fx-gacha-capsule">🎰</div><div class="fx-gacha-result"><small>🏆 大溪金品獎限定地形卡</small><b>${landmark.icon} ${landmark.cardName}</b><span>→ ${landmark.name}</span></div>`;
    layer.appendChild(card);
    setTimeout(() => {
      card.classList.add('opened');
      spawnParticles(16, { x: 50, y: 46 });
    }, 340);
    setTimeout(() => {
      card.remove();
      resolve();
    }, 1150);
  });
}
