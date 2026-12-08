import {
  CABINET,
  CLAW,
  MAX_TRIES,
  ROUND_DURATION,
  computeClawReward,
  createClawSimulation,
  dropClaw,
  fastResolveClaw,
  previewAimTarget,
  setClawMove,
  stepClawSimulation,
} from '../../claw-physics.js';
import {
  createAmbientMotes,
  drawAmbientMotes,
  drawSunbeamRays,
  drawWatercolorPaperOverlay,
} from '../art-fx.js';

const VIRT_W = 800;
const VIRT_H = 600;
const WORLD_CENTER_X = 400;
const WORLD_CENTER_Y = 316;
const WORLD_SCALE = 64;
const INK = '#1d3557';

function w2cX(wx) {
  return WORLD_CENTER_X + wx * WORLD_SCALE;
}

function w2cY(wy) {
  return WORLD_CENTER_Y - (wy - 0.2) * WORLD_SCALE;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outerR, innerR, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const rad = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * rad;
    const y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPrizeSprite(ctx, prize, cx, cy, pxR) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(prize.tilt || 0);

  // Soft watercolor ground shadow when resting
  if (!prize.grabbed) {
    ctx.fillStyle = 'rgba(29, 53, 87, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.86, pxR * 0.78, pxR * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (prize.type === 'golden-mascot') {
    // 金品小溪羽布偶 (Golden Phoenix-Chick Mascot)
    const grad = ctx.createRadialGradient(-pxR * 0.25, -pxR * 0.25, pxR * 0.12, 0, 0, pxR);
    grad.addColorStop(0, '#fff4b8');
    grad.addColorStop(0.55, '#ffbe44');
    grad.addColorStop(1, '#f47935');

    // Top crest feathers
    ctx.fillStyle = '#df5d4f';
    ctx.beginPath();
    ctx.moveTo(-pxR * 0.18, -pxR * 0.78);
    ctx.quadraticCurveTo(0, -pxR * 1.24, pxR * 0.2, -pxR * 0.84);
    ctx.quadraticCurveTo(pxR * 0.34, -pxR * 1.12, pxR * 0.32, -pxR * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Little wings
    ctx.fillStyle = '#f48c36';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * pxR * 0.82, pxR * 0.08, pxR * 0.26, pxR * 0.4, side * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Chibi round body
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.04, pxR * 0.86, pxR * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream belly patch
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.28, pxR * 0.52, pxR * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coral scarf ribbon
    ctx.fillStyle = '#df5d4f';
    drawRoundedRect(ctx, -pxR * 0.55, pxR * 0.1, pxR * 1.1, pxR * 0.22, pxR * 0.11);
    ctx.fill();
    ctx.stroke();

    // Eyes & cheeks & beak
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-pxR * 0.28, -pxR * 0.15, pxR * 0.11, 0, Math.PI * 2);
    ctx.arc(pxR * 0.28, -pxR * 0.15, pxR * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-pxR * 0.31, -pxR * 0.19, pxR * 0.04, 0, Math.PI * 2);
    ctx.arc(pxR * 0.25, -pxR * 0.19, pxR * 0.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff8b8b';
    ctx.beginPath();
    ctx.ellipse(-pxR * 0.44, -pxR * 0.02, pxR * 0.13, pxR * 0.08, 0, 0, Math.PI * 2);
    ctx.ellipse(pxR * 0.44, -pxR * 0.02, pxR * 0.13, pxR * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(-pxR * 0.12, -pxR * 0.06);
    ctx.lineTo(pxR * 0.12, -pxR * 0.06);
    ctx.lineTo(0, pxR * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (prize.type === 'campus-bear') {
    // 劍道小隊長玩偶 (Kendo Captain Bear)
    // Round ears
    ctx.fillStyle = '#d49a6a';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * pxR * 0.58, -pxR * 0.56, pxR * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Bear body/head
    const grad = ctx.createRadialGradient(-pxR * 0.2, -pxR * 0.2, pxR * 0.1, 0, 0, pxR);
    grad.addColorStop(0, '#f3cca3');
    grad.addColorStop(1, '#c98650');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.06, pxR * 0.84, pxR * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Navy kendo jacket collar
    ctx.fillStyle = '#26547c';
    ctx.beginPath();
    ctx.moveTo(-pxR * 0.62, pxR * 0.34);
    ctx.quadraticCurveTo(0, pxR * 0.92, pxR * 0.62, pxR * 0.34);
    ctx.lineTo(pxR * 0.44, pxR * 0.74);
    ctx.quadraticCurveTo(0, pxR * 0.94, -pxR * 0.44, pxR * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Headband (tenugui)
    ctx.fillStyle = '#35a7b8';
    drawRoundedRect(ctx, -pxR * 0.76, -pxR * 0.48, pxR * 1.52, pxR * 0.24, pxR * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(-pxR * 0.2, -pxR * 0.45, pxR * 0.4, pxR * 0.18);

    // Muzzle & eyes
    ctx.fillStyle = '#fff5e4';
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.06, pxR * 0.32, pxR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-pxR * 0.26, -pxR * 0.1, pxR * 0.09, 0, Math.PI * 2);
    ctx.arc(pxR * 0.26, -pxR * 0.1, pxR * 0.09, 0, Math.PI * 2);
    ctx.ellipse(0, pxR * 0.01, pxR * 0.11, pxR * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (prize.type === 'owl-plush') {
    // 貓頭鷹學霸布偶 (Scholar Owl)
    // Ear tufts
    ctx.fillStyle = '#5c7fa3';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * pxR * 0.32, -pxR * 0.68);
      ctx.lineTo(side * pxR * 0.72, -pxR * 0.95);
      ctx.lineTo(side * pxR * 0.68, -pxR * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const grad = ctx.createRadialGradient(-pxR * 0.2, -pxR * 0.2, pxR * 0.1, 0, 0, pxR);
    grad.addColorStop(0, '#96b9d9');
    grad.addColorStop(1, '#4c7198');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.06, pxR * 0.84, pxR * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly & feather V marks
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.ellipse(0, pxR * 0.3, pxR * 0.52, pxR * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big glasses + eyes
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * pxR * 0.28, -pxR * 0.14, pxR * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(side * pxR * 0.28, -pxR * 0.14, pxR * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
    }
    ctx.beginPath();
    ctx.moveTo(-pxR * 0.04, -pxR * 0.14);
    ctx.lineTo(pxR * 0.04, -pxR * 0.14);
    ctx.stroke();

    // Tiny mortarboard cap
    ctx.fillStyle = '#1d3557';
    ctx.beginPath();
    ctx.moveTo(0, -pxR * 1.02);
    ctx.lineTo(pxR * 0.48, -pxR * 0.84);
    ctx.lineTo(0, -pxR * 0.68);
    ctx.lineTo(-pxR * 0.48, -pxR * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny beak
    ctx.fillStyle = '#ffbe44';
    ctx.beginPath();
    ctx.moveTo(-pxR * 0.1, -pxR * 0.02);
    ctx.lineTo(pxR * 0.1, -pxR * 0.02);
    ctx.lineTo(0, pxR * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (prize.type === 'story-capsule') {
    // 金彩扭蛋球 (Golden-Teal Story Capsule)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, pxR * 0.88, 0, Math.PI * 2);
    ctx.clip();

    // Top golden dome
    const topGrad = ctx.createLinearGradient(-pxR, -pxR, pxR, 0);
    topGrad.addColorStop(0, '#ffe885');
    topGrad.addColorStop(1, '#f4a236');
    ctx.fillStyle = topGrad;
    ctx.fillRect(-pxR, -pxR, pxR * 2, pxR);

    // Bottom teal dome
    const botGrad = ctx.createLinearGradient(-pxR, 0, pxR, pxR);
    botGrad.addColorStop(0, '#5fd0de');
    botGrad.addColorStop(1, '#268494');
    ctx.fillStyle = botGrad;
    ctx.fillRect(-pxR, 0, pxR * 2, pxR);

    // Center cream band
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(-pxR, -pxR * 0.13, pxR * 2, pxR * 0.26);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, pxR * 0.88, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-pxR * 0.87, -pxR * 0.13);
    ctx.lineTo(pxR * 0.87, -pxR * 0.13);
    ctx.moveTo(-pxR * 0.87, pxR * 0.13);
    ctx.lineTo(pxR * 0.87, pxR * 0.13);
    ctx.stroke();

    // Star seal + specular highlight
    ctx.fillStyle = '#ffcf4d';
    drawStar(ctx, 0, 0, pxR * 0.24, pxR * 0.11, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-pxR * 0.34, -pxR * 0.42, pxR * 0.22, pxR * 0.11, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 校慶道具福袋 (Festival Gift Pouch / Box)
    const boxGrad = ctx.createLinearGradient(-pxR, -pxR, pxR, pxR);
    boxGrad.addColorStop(0, '#ff8e7e');
    boxGrad.addColorStop(1, '#df5d4f');
    ctx.fillStyle = boxGrad;
    drawRoundedRect(ctx, -pxR * 0.82, -pxR * 0.68, pxR * 1.64, pxR * 1.44, pxR * 0.26);
    ctx.fill();
    ctx.stroke();

    // Cream gift ribbon cross
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(-pxR * 0.18, -pxR * 0.68, pxR * 0.36, pxR * 1.44);
    ctx.fillRect(-pxR * 0.82, -pxR * 0.16, pxR * 1.64, pxR * 0.32);
    ctx.strokeRect(-pxR * 0.18, -pxR * 0.68, pxR * 0.36, pxR * 1.44);

    // Golden bow on top
    ctx.fillStyle = '#ffcf4d';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * pxR * 0.28, -pxR * 0.76, pxR * 0.26, pxR * 0.16, side * -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -pxR * 0.74, pxR * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export const clawAdapter = {
  id: 'b23',
  code: 'B23',
  title: 'B23｜夾娃娃大作戰',
  eyebrow: '✦ 大溪校慶嘉年華・技巧夾物攤位',
  markerColor: '#df5d4f',
  stageBgPath: 'art/minigames/k13-stage.jpg',
  supportsQuickStart: true,
  controlsHint: '長按左右移動對準布偶，按下「🎯 抓取！」抓緊擺盪時機（3 次機會，限時 20 秒）。',
  shieldHint: '金色防滑爪套（抓力 ＋0.25、擺盪穩定 40%＋結算 ＋10 金幣）',
  legendHtml: [
    '<span class="mg-legend-pill">🐣 金品小溪羽 30分</span>',
    '<span class="mg-legend-pill">🥋 劍道隊長 22分</span>',
    '<span class="mg-legend-pill">🦉 貓頭鷹 18分</span>',
    '<span class="mg-legend-pill">🔮 扭蛋 16分</span>',
    '<span class="mg-legend-pill">🎁 道具福袋 12分＋道具</span>',
  ].join(''),

  mount(stageEl, _infoEl, actionEl, ctx) {
    const {
      seed = 2026,
      hero = { color: '#f47935', accent: '#fff4df', name: '溪羽' },
      reducedMotion = false,
      getShielded,
      setTicker,
      sfx,
      finish,
    } = ctx || {};

    const sim = createClawSimulation({
      seed,
      shielded: Boolean(getShielded?.()),
    });

    stageEl.innerHTML = `
      <div class="claw-stage-wrap" style="position:relative;width:100%;height:100%;display:grid;place-items:center;overflow:hidden;">
        <canvas id="claw-canvas" aria-label="B23 夾娃娃大作戰遊戲舞台" style="display:block;max-width:100%;max-height:100%;"></canvas>
      </div>
    `;

    const canvas = stageEl.querySelector('#claw-canvas');
    const c2d = canvas?.getContext?.('2d');
    if (!canvas || !c2d) {
      throw new Error('canvas2d_unavailable');
    }

    actionEl.innerHTML = `
      <div class="mg-card claw-controls-card" style="display:grid;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="mg-cap" style="margin:0;">攤位操作台（鍵盤 ← / → / Space）</div>
          <div id="claw-hud-meta" style="font-size:12.5px;font-weight:900;color:#173e72;">
            剩餘 ${MAX_TRIES} 次・目前 0 分
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:10px;align-items:stretch;">
          <button type="button" id="claw-left-btn" class="mg-secondary-btn" style="min-height:54px;font-size:16px;font-weight:900;border-width:2.5px;border-color:#35a7b8;background:#effbff;color:#124c66;touch-action:manipulation;">◀ 左移</button>
          <button type="button" id="claw-drop-btn" class="mg-primary-btn" style="min-height:54px;font-size:16px;padding:10px 8px;touch-action:manipulation;">🎯 抓取！</button>
          <button type="button" id="claw-right-btn" class="mg-secondary-btn" style="min-height:54px;font-size:16px;font-weight:900;border-width:2.5px;border-color:#35a7b8;background:#effbff;color:#124c66;touch-action:manipulation;">右移 ▶</button>
        </div>
      </div>
    `;

    const leftBtn = actionEl.querySelector('#claw-left-btn');
    const dropBtn = actionEl.querySelector('#claw-drop-btn');
    const rightBtn = actionEl.querySelector('#claw-right-btn');
    const hudMeta = actionEl.querySelector('#claw-hud-meta');

    const popups = [];
    const sparkles = [];
    const clawMotes = createAmbientMotes(seed, 12);
    let shakeTimer = 0;
    let rafId = 0;
    let lastTs = 0;
    let settled = false;
    let finishDelayTimer = null;
    let disposed = false;

    const addPopup = (wx, wy, text, color = '#df5d4f') => {
      popups.push({
        x: w2cX(wx),
        y: w2cY(wy),
        text,
        color,
        life: 1.35,
        maxLife: 1.35,
      });
    };

    const addSparkles = (wx, wy, count = 14) => {
      if (reducedMotion) return;
      const cx = w2cX(wx);
      const cy = w2cY(wy);
      const colors = ['#ffcf4d', '#35a7b8', '#df5d4f', '#fffdf4'];
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
        const speed = 75 + (i % 4) * 35;
        sparkles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          r: 4 + (i % 3) * 2,
          color: colors[i % colors.length],
          life: 0.9,
          maxLife: 0.9,
        });
      }
    };

    const resizeCanvas = () => {
      const rect = stageEl.getBoundingClientRect();
      const availW = Math.max(320, rect.width || 800);
      const availH = Math.max(220, rect.height || 450);
      const scale = Math.min(availW / VIRT_W, availH / VIRT_H);
      const cssW = Math.round(VIRT_W * scale);
      const cssH = Math.round(VIRT_H * scale);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const targetW = Math.round(VIRT_W * dpr);
      const targetH = Math.round(VIRT_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(stageEl);
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const updateControlsUi = () => {
      const canAim = !sim.finished && sim.state === 'aiming' && sim.triesLeft > 0;
      if (leftBtn) {
        leftBtn.disabled = !canAim;
        leftBtn.style.opacity = canAim ? '1' : '0.5';
      }
      if (dropBtn) {
        dropBtn.disabled = !canAim;
        dropBtn.style.opacity = canAim ? '1' : '0.55';
      }
      if (rightBtn) {
        rightBtn.disabled = !canAim;
        rightBtn.style.opacity = canAim ? '1' : '0.5';
      }
      if (hudMeta) {
        const remain = Math.max(0, ROUND_DURATION - sim.elapsed).toFixed(1);
        hudMeta.textContent = `剩餘 ${sim.triesLeft} 次・⏱️ ${remain}s・目前 ${sim.score} 分`;
      }
    };

    const handleDrop = () => {
      if (disposed || settled) return;
      if (dropClaw(sim)) {
        sfx?.('click');
        setTicker?.('🎯 爪子下降中！屏氣凝神看準落點…', 'info');
        updateControlsUi();
      }
    };

    const bindHoldButton = (btn, dir) => {
      if (!btn) return;
      const start = ev => {
        ev.preventDefault();
        if (disposed || sim.state !== 'aiming') return;
        try { btn.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
        setClawMove(sim, dir);
      };
      const stop = () => {
        if (sim.moveDir === dir) setClawMove(sim, 0);
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('lostpointercapture', stop);
    };

    bindHoldButton(leftBtn, -1);
    bindHoldButton(rightBtn, 1);
    dropBtn?.addEventListener('click', handleDrop);

    const heldKeys = new Set();
    const syncKeyboardDir = () => {
      const left = heldKeys.has('ArrowLeft') || heldKeys.has('KeyA');
      const right = heldKeys.has('ArrowRight') || heldKeys.has('KeyD');
      if (left && !right) setClawMove(sim, -1);
      else if (right && !left) setClawMove(sim, 1);
      else setClawMove(sim, 0);
    };

    const onKeyDown = ev => {
      if (disposed || settled) return;
      if (ev.code === 'ArrowLeft' || ev.code === 'KeyA' || ev.code === 'ArrowRight' || ev.code === 'KeyD') {
        ev.preventDefault();
        heldKeys.add(ev.code);
        syncKeyboardDir();
      } else if (ev.code === 'Space' || ev.code === 'Enter') {
        if (ev.repeat) return;
        ev.preventDefault();
        handleDrop();
      }
    };

    const onKeyUp = ev => {
      if (heldKeys.delete(ev.code)) {
        syncKeyboardDir();
      }
    };

    const onWindowBlur = () => {
      heldKeys.clear();
      setClawMove(sim, 0);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const handleEvents = events => {
      for (const ev of events) {
        if (ev.type === 'shield_save') {
          sfx?.('boost');
          addPopup(sim.clawX, sim.clawY - 0.8, '🛡️ 金爪防滑救援！', '#c67d10');
          setTicker?.('🛡️ 金色防滑爪套發威！穩穩抓住差點滑掉的獎品！', 'good');
        } else if (ev.type === 'grab') {
          sfx?.('click');
          setTicker?.('✨ 夾住了！正在拉回取物口…', 'info');
        } else if (ev.type === 'slip') {
          sfx?.('oops');
          if (!reducedMotion) shakeTimer = 0.25;
          addPopup(ev.x ?? sim.clawX, (ev.y ?? 0.2) + 0.3, '哎呀滑掉了！', '#df5d4f');
          setTicker?.('💦 哎呀滑掉了！再對準中心試試看！', 'oops');
        } else if (ev.type === 'miss') {
          sfx?.('oops');
          addPopup(sim.clawX, CLAW.minGrabY + 0.7, '差一點點！', '#4c7198');
          setTicker?.('💨 空手而回！對準布偶正上方再出發！', 'info');
        } else if (ev.type === 'score') {
          sfx?.(ev.grantsItem ? 'upgrade' : 'coin');
          addSparkles(-3.25, CABINET.chuteLipY, 16);
          const msg = ev.grantsItem
            ? `🎁 ${ev.name} ＋${ev.points}分＋道具！`
            : `🎉 ${ev.name} ＋${ev.points}分！`;
          addPopup(-3.25, CABINET.chuteLipY + 0.85, msg, '#16653c');
          setTicker?.(`🎉 成功夾出「${ev.name}」！目前累積 ${ev.totalScore} 分！`, 'good');
        }
      }
    };

    const renderFrame = dt => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c2d.save();
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Update particles & popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.life -= dt;
        p.y -= 36 * dt;
        if (p.life <= 0) popups.splice(i, 1);
      }
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 210 * dt;
        if (s.life <= 0) sparkles.splice(i, 1);
      }
      if (shakeTimer > 0) {
        shakeTimer = Math.max(0, shakeTimer - dt);
        const mag = (shakeTimer / 0.25) * 4;
        c2d.translate(Math.sin(sim.elapsed * 55) * mag, Math.cos(sim.elapsed * 48) * mag * 0.6);
      }

      // 1. Soft sunlit radial wash (lets k13 carnival booth surround shine behind)
      c2d.clearRect(0, 0, VIRT_W, VIRT_H);
      const skyGrad = c2d.createRadialGradient(VIRT_W * 0.5, VIRT_H * 0.45, 90, VIRT_W * 0.5, VIRT_H * 0.45, VIRT_W * 0.65);
      skyGrad.addColorStop(0, 'rgba(255, 253, 244, 0.72)');
      skyGrad.addColorStop(1, 'rgba(251, 238, 211, 0.25)');
      c2d.fillStyle = skyGrad;
      c2d.fillRect(0, 0, VIRT_W, VIRT_H);

      drawSunbeamRays(c2d, VIRT_W, VIRT_H, { color: 'rgba(255, 241, 184, 0.22)', rays: 3 });
      drawWatercolorPaperOverlay(c2d, VIRT_W, VIRT_H, 0.055);
      drawAmbientMotes(c2d, clawMotes, VIRT_W, VIRT_H, sim.elapsed, reducedMotion);

      // 2. Cabinet outer frame (Storybook carnival booth)
      const cabLeft = w2cX(CABINET.xMin) - 18;
      const cabRight = w2cX(CABINET.xMax) + 18;
      const cabTop = w2cY(CABINET.yCeiling) - 16;
      const cabBottom = w2cY(CABINET.yFloor) + 28;
      const cabW = cabRight - cabLeft;
      const cabH = cabBottom - cabTop;

      // Drop shadow
      c2d.fillStyle = 'rgba(23, 62, 114, 0.16)';
      drawRoundedRect(c2d, cabLeft + 8, cabTop + 10, cabW, cabH, 24);
      c2d.fill();

      // Cream & teal cabinet body
      c2d.fillStyle = '#fffdf4';
      c2d.strokeStyle = INK;
      c2d.lineWidth = 3.5;
      drawRoundedRect(c2d, cabLeft, cabTop, cabW, cabH, 22);
      c2d.fill();
      c2d.stroke();

      // Interior cabinet glass area
      const inLeft = w2cX(CABINET.xMin);
      const inRight = w2cX(CABINET.xMax);
      const inTop = w2cY(CABINET.yCeiling);
      const inBottom = w2cY(CABINET.yFloor);
      const inW = inRight - inLeft;
      const inH = inBottom - inTop;

      const innerGrad = c2d.createLinearGradient(0, inTop, 0, inBottom);
      innerGrad.addColorStop(0, '#f4fbfe');
      innerGrad.addColorStop(0.75, '#fffdf4');
      innerGrad.addColorStop(1, '#f8ecd4');
      c2d.fillStyle = innerGrad;
      drawRoundedRect(c2d, inLeft, inTop, inW, inH, 12);
      c2d.fill();

      // Cute storybook background motifs inside cabinet (stars, bunting, clouds - ZERO bananas!)
      c2d.fillStyle = 'rgba(53, 167, 184, 0.11)';
      for (let i = 0; i < 6; i++) {
        drawStar(c2d, inLeft + 75 + i * 85, inTop + 95 + (i % 2) * 32, 12, 5, 5);
        c2d.fill();
      }

      // Soft quilted prize pit floor
      c2d.fillStyle = '#f6dfc1';
      c2d.fillRect(w2cX(CABINET.chuteWallX), inBottom - 16, inRight - w2cX(CABINET.chuteWallX), 16);

      // 3. Acrylic Prize Chute (left column)
      const wallX = w2cX(CABINET.chuteWallX);
      const lipY = w2cY(CABINET.chuteLipY);
      const chuteGrad = c2d.createLinearGradient(inLeft, lipY, wallX, inBottom);
      chuteGrad.addColorStop(0, 'rgba(53, 167, 184, 0.24)');
      chuteGrad.addColorStop(1, 'rgba(53, 167, 184, 0.48)');
      c2d.fillStyle = chuteGrad;
      c2d.fillRect(inLeft, lipY, wallX - inLeft, inBottom - lipY);

      // Chute glow rim & acrylic divider wall
      c2d.strokeStyle = '#35a7b8';
      c2d.lineWidth = 4;
      c2d.beginPath();
      c2d.moveTo(wallX, lipY);
      c2d.lineTo(wallX, inBottom);
      c2d.stroke();

      c2d.strokeStyle = INK;
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.moveTo(wallX, lipY);
      c2d.lineTo(wallX, inBottom);
      c2d.stroke();

      // Chute label badge
      c2d.fillStyle = '#fffdf4';
      c2d.strokeStyle = '#35a7b8';
      c2d.lineWidth = 2;
      drawRoundedRect(c2d, inLeft + 14, inBottom - 44, wallX - inLeft - 28, 30, 10);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = '#146270';
      c2d.font = '900 14px system-ui, sans-serif';
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      c2d.fillText('🎁 取物口', (inLeft + wallX) / 2, inBottom - 29);

      // 4. Overhead crane rail
      const railY = w2cY(CLAW.topY) - 22;
      c2d.strokeStyle = '#9bb7c9';
      c2d.lineWidth = 6;
      c2d.beginPath();
      c2d.moveTo(inLeft + 6, railY);
      c2d.lineTo(inRight - 6, railY);
      c2d.stroke();
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2;
      c2d.strokeRect(inLeft + 6, railY - 3, inRight - inLeft - 12, 6);

      // 5. Aiming vertical guide line (while aiming)
      const clawCx = w2cX(sim.clawX);
      const clawCy = w2cY(sim.clawY);
      if (sim.state === 'aiming') {
        c2d.save();
        c2d.setLineDash([7, 7]);
        c2d.strokeStyle = sim.shielded ? 'rgba(244, 162, 54, 0.72)' : 'rgba(53, 167, 184, 0.55)';
        c2d.lineWidth = 2.5;
        c2d.beginPath();
        c2d.moveTo(clawCx, clawCy + 24);
        c2d.lineTo(clawCx, inBottom - 16);
        c2d.stroke();
        c2d.restore();
      }

      // 6. Prizes (uncaught + caught-in-flight, excluding already scored)
      for (const p of sim.prizes) {
        if (p.caught) continue;
        drawPrizeSprite(c2d, p, w2cX(p.x), w2cY(p.y), p.r * WORLD_SCALE);
      }

      // 7. Crane trolley, swinging cable, and articulated claw
      c2d.save();
      // Hero-colored trolley cap on rail
      c2d.fillStyle = hero?.color || '#f47935';
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2.6;
      drawRoundedRect(c2d, clawCx - 26, railY - 14, 52, 22, 8);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = hero?.accent || '#fff4df';
      c2d.beginPath();
      c2d.arc(clawCx, railY - 3, 5, 0, Math.PI * 2);
      c2d.fill();

      // Cable from trolley down to claw pivot
      const pivotX = clawCx + Math.sin(sim.phi) * 24;
      const pivotY = clawCy;
      c2d.strokeStyle = INK;
      c2d.lineWidth = 3;
      c2d.beginPath();
      c2d.moveTo(clawCx, railY + 8);
      c2d.lineTo(pivotX, pivotY);
      c2d.stroke();

      // Articulated claw rotated by sim.phi
      c2d.translate(pivotX, pivotY);
      c2d.rotate(sim.phi);

      const spread = 0.25 + sim.clawOpen * 0.52;
      const armLen = 30;
      const padColor = sim.shielded ? '#ffd447' : '#d8e8f0';
      const padStroke = sim.shielded ? '#b06d0c' : INK;

      for (const side of [-1, 1]) {
        c2d.save();
        c2d.rotate(side * -spread);
        c2d.strokeStyle = INK;
        c2d.lineWidth = 5;
        c2d.beginPath();
        c2d.moveTo(0, 0);
        c2d.lineTo(side * 16, armLen * 0.6);
        c2d.lineTo(side * 6, armLen);
        c2d.stroke();

        // Non-slip claw tip pad
        c2d.fillStyle = padColor;
        c2d.strokeStyle = padStroke;
        c2d.lineWidth = 2.2;
        c2d.beginPath();
        c2d.arc(side * 6, armLen, 6.5, 0, Math.PI * 2);
        c2d.fill();
        c2d.stroke();
        c2d.restore();
      }

      // Claw hub cap
      c2d.fillStyle = sim.shielded ? '#ffcf4d' : (hero?.color || '#f47935');
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.arc(0, 0, 11, 0, Math.PI * 2);
      c2d.fill();
      c2d.stroke();
      c2d.restore();

      // Inner cabinet border & glass diagonal reflection
      c2d.strokeStyle = INK;
      c2d.lineWidth = 3;
      drawRoundedRect(c2d, inLeft, inTop, inW, inH, 12);
      c2d.stroke();

      c2d.save();
      c2d.beginPath();
      drawRoundedRect(c2d, inLeft, inTop, inW, inH, 12);
      c2d.clip();
      c2d.fillStyle = 'rgba(255, 255, 255, 0.16)';
      c2d.beginPath();
      c2d.moveTo(inLeft + 40, inTop);
      c2d.lineTo(inLeft + 110, inTop);
      c2d.lineTo(inLeft, inTop + 170);
      c2d.lineTo(inLeft, inTop + 100);
      c2d.closePath();
      c2d.fill();
      c2d.restore();

      // 8. Carnival Tent Awning & Bunting Flags on Top
      const stripeCount = 12;
      const stripeW = (cabW + 24) / stripeCount;
      const awningY = cabTop - 22;
      for (let i = 0; i < stripeCount; i++) {
        const sx = cabLeft - 12 + i * stripeW;
        c2d.fillStyle = i % 3 === 0 ? '#df5d4f' : i % 3 === 1 ? '#fffdf4' : '#35a7b8';
        c2d.strokeStyle = INK;
        c2d.lineWidth = 2.2;
        c2d.beginPath();
        c2d.moveTo(sx, awningY);
        c2d.lineTo(sx + stripeW, awningY);
        c2d.lineTo(sx + stripeW, awningY + 34);
        c2d.quadraticCurveTo(sx + stripeW / 2, awningY + 46, sx, awningY + 34);
        c2d.closePath();
        c2d.fill();
        c2d.stroke();
      }

      // Bunting flags along the upper sides
      const swayPhase = reducedMotion ? 0 : Math.sin(sim.elapsed * 3) * 2.5;
      const flagColors = ['#ffcf4d', '#df5d4f', '#35a7b8', '#7cd59c'];
      for (let i = 0; i < 6; i++) {
        const fx = 28 + i * 16;
        c2d.fillStyle = flagColors[i % flagColors.length];
        c2d.strokeStyle = INK;
        c2d.lineWidth = 1.8;
        c2d.beginPath();
        c2d.moveTo(fx, 18);
        c2d.lineTo(fx + 14, 18);
        c2d.lineTo(fx + 7 + swayPhase * 0.4, 38);
        c2d.closePath();
        c2d.fill();
        c2d.stroke();
      }

      // Top Center Marquee Sign
      c2d.fillStyle = '#fffdf4';
      c2d.strokeStyle = INK;
      c2d.lineWidth = 3;
      drawRoundedRect(c2d, 250, 12, 300, 44, 22);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = '#df5d4f';
      c2d.font = '900 18px system-ui, sans-serif';
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      c2d.fillText('🎪 B23｜夾娃娃大作戰', 400, 34);

      // Top-Right HUD: Tries & Timer & Score
      const remainTime = Math.max(0, ROUND_DURATION - sim.elapsed).toFixed(1);
      c2d.fillStyle = '#fffdf4';
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2.4;
      drawRoundedRect(c2d, 578, 14, 206, 40, 16);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = INK;
      c2d.font = '900 14px system-ui, sans-serif';
      c2d.fillText(`🎟️ ${sim.triesLeft}次  ⏱️ ${remainTime}s  ⭐ ${sim.score}分`, 681, 34);

      // 9. Live Grip Stability Bar (right pillar)
      const aimPreview = sim.state === 'aiming' ? previewAimTarget(sim) : null;
      const barGrip = sim.state === 'aiming'
        ? (aimPreview ? aimPreview.gripScore : 0)
        : Math.max(0, sim.lastGripScore ?? 0);
      const barFill = Math.max(0, Math.min(1, barGrip));

      const gx = 698;
      const gy = 132;
      const gw = 84;
      const gh = 300;
      c2d.fillStyle = '#fffdf4';
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2.5;
      drawRoundedRect(c2d, gx, gy, gw, gh, 16);
      c2d.fill();
      c2d.stroke();

      c2d.fillStyle = INK;
      c2d.font = '900 13px system-ui, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('抓力', gx + gw / 2, gy + 22);
      c2d.fillText('穩定度', gx + gw / 2, gy + 38);

      const meterX = gx + 25;
      const meterY = gy + 54;
      const meterW = 34;
      const meterH = 200;
      c2d.fillStyle = '#e7eff4';
      drawRoundedRect(c2d, meterX, meterY, meterW, meterH, 10);
      c2d.fill();

      // Safe threshold marker at 0.48
      const safeY = meterY + meterH * (1 - 0.48);
      const fillH = meterH * barFill;
      if (fillH > 0) {
        c2d.fillStyle = barFill >= 0.48 ? '#2ba87c' : barFill >= 0.25 ? '#f4a236' : '#df5d4f';
        drawRoundedRect(c2d, meterX + 2, meterY + meterH - fillH, meterW - 4, fillH, 8);
        c2d.fill();
      }
      c2d.strokeStyle = INK;
      c2d.lineWidth = 2;
      drawRoundedRect(c2d, meterX, meterY, meterW, meterH, 10);
      c2d.stroke();

      c2d.strokeStyle = '#16653c';
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.moveTo(meterX - 5, safeY);
      c2d.lineTo(meterX + meterW + 5, safeY);
      c2d.stroke();

      c2d.fillStyle = barFill >= 0.48 ? '#16653c' : barFill >= 0.25 ? '#b45a13' : '#8f391b';
      c2d.font = '900 12px system-ui, sans-serif';
      c2d.fillText(
        barFill >= 0.48 ? '穩穩夾住' : barFill >= 0.25 ? '可能滑掉' : '先對準！',
        gx + gw / 2,
        gy + gh - 20,
      );

      // Left pillar shield badge
      const lx = 18;
      const ly = 140;
      c2d.fillStyle = sim.shielded ? '#fff3b8' : '#f1f7fa';
      c2d.strokeStyle = sim.shielded ? '#c68a24' : '#8eb3c7';
      c2d.lineWidth = 2.5;
      drawRoundedRect(c2d, lx, ly, 84, 106, 16);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = INK;
      c2d.font = '900 24px system-ui, sans-serif';
      c2d.fillText(sim.shielded ? '🛡️' : '🎪', lx + 42, ly + 32);
      c2d.font = '900 12px system-ui, sans-serif';
      c2d.fillText(sim.shielded ? '金爪護盾' : '標準爪套', lx + 42, ly + 62);
      c2d.fillStyle = sim.shielded ? '#7d480d' : '#4a6b84';
      c2d.font = '800 11px system-ui, sans-serif';
      c2d.fillText(sim.shielded ? '抓力 +0.25' : '穩穩對準', lx + 42, ly + 82);

      // 10. Sparkles & Floating Popups
      for (const s of sparkles) {
        c2d.save();
        c2d.globalAlpha = Math.max(0, s.life / s.maxLife);
        c2d.fillStyle = s.color;
        drawStar(c2d, s.x, s.y, s.r, s.r * 0.45, 4);
        c2d.fill();
        c2d.restore();
      }

      for (const p of popups) {
        c2d.save();
        c2d.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.4);
        c2d.font = '900 17px system-ui, sans-serif';
        const tw = c2d.measureText(p.text).width + 24;
        c2d.fillStyle = '#fffdf4';
        c2d.strokeStyle = p.color;
        c2d.lineWidth = 2.6;
        drawRoundedRect(c2d, p.x - tw / 2, p.y - 17, tw, 34, 14);
        c2d.fill();
        c2d.stroke();
        c2d.fillStyle = p.color;
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        c2d.fillText(p.text, p.x, p.y);
        c2d.restore();
      }

      c2d.restore();
    };

    const completeGame = () => {
      if (settled || disposed) return;
      settled = true;
      updateControlsUi();
      const reward = computeClawReward(sim);
      if (reducedMotion) {
        finish?.(reward);
      } else {
        finishDelayTimer = setTimeout(() => {
          if (!disposed) finish?.(reward);
        }, 420);
      }
    };

    const tick = ts => {
      if (disposed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (!sim.finished) {
        const evs = stepClawSimulation(sim, dt);
        if (evs.length) handleEvents(evs);
        updateControlsUi();
      }

      renderFrame(dt);

      if (sim.finished && !settled) {
        completeGame();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    updateControlsUi();
    renderFrame(0);
    rafId = requestAnimationFrame(tick);

    return {
      onShieldChange(active) {
        sim.shielded = Boolean(active);
      },
      fastSolve() {
        if (disposed) return null;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (finishDelayTimer) {
          clearTimeout(finishDelayTimer);
          finishDelayTimer = null;
        }
        settled = true;
        return fastResolveClaw(sim);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (finishDelayTimer) clearTimeout(finishDelayTimer);
        ro?.disconnect();
        window.removeEventListener('resize', resizeCanvas);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
      },
    };
  },
};
