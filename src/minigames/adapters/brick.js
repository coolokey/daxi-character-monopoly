import {
  ARENA_BOTTOM_Y,
  ARENA_HALF_W,
  ARENA_TOP_Y,
  BALL_R,
  BLITZ_DURATION,
  PADDLE_HALF_H,
  PADDLE_HALF_W,
  PADDLE_MAX_SPEED,
  PADDLE_Y,
  SHIELD_BARRIER_Y,
  computeBrickReward,
  createBrickSimulation,
  fastResolveBrick,
  launchBrickBall,
  setPaddleTarget,
  stepBrickSimulation,
} from '../../brick-physics.js';
import {
  drawSoftStageVignette,
  drawWatercolorPaperOverlay,
} from '../art-fx.js';

const CRYSTAL_COLORS = Object.freeze({
  cyan: { fill: '#6ce8f7', edge: '#b8f9ff', glow: '#38bdf8' },
  coral: { fill: '#ff8da1', edge: '#ffd2dc', glow: '#fb7185' },
  mint: { fill: '#6ee7b7', edge: '#c6fced', glow: '#34d399' },
  lavender: { fill: '#c4b5fd', edge: '#ede9fe', glow: '#a78bfa' },
  gold: { fill: '#ffd86b', edge: '#fff3c4', glow: '#fbbf24' },
});

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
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

function drawPaperStar(ctx, cx, cy, outerR, innerR, points, fill, stroke) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function buildStars(seed) {
  let state = (Number(seed) || 2026) >>> 0;
  const rnd = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const stars = [];
  for (let i = 0; i < 42; i++) {
    stars.push({
      nx: rnd(),
      ny: rnd(),
      r: 0.9 + rnd() * 1.7,
      phase: rnd() * Math.PI * 2,
      fourPoint: i % 7 === 0,
    });
  }
  return stars;
}

export const brickAdapter = {
  id: 'b21',
  code: 'B21',
  title: 'B21｜Zorblitz 外星打磚塊',
  eyebrow: '✦ 大溪校慶天文社攤位・星空打磚塊',
  markerColor: '#48c9d8',
  supportsQuickStart: true,
  controlsHint: '拖曳底部控球滑軌（或左右鍵／A D）移動彈板，點擊舞台／空白鍵發射光球！',
  shieldHint: '底部泡泡氣墊彈救 1 次＋結算 ＋10 金幣',
  legendHtml: [
    '<span class="mg-legend-pill">💎 水晶磚 +1</span>',
    '<span class="mg-legend-pill">👾 軟泥外星磚 2HP</span>',
    '<span class="mg-legend-pill">🛸 巡航飛碟 +3</span>',
    '<span class="mg-legend-pill">🛡️ 泡泡氣墊救球</span>',
  ].join(''),

  mount(stageEl, _infoEl, actionEl, {
    seed = 2026,
    hero = { color: '#38bdf8', accent: '#fff4df', name: '溪羽' },
    reducedMotion = false,
    getShielded,
    setTicker,
    sfx,
    finish,
    reportFallback,
  } = {}) {
    const initialShield = Boolean(getShielded?.());
    const sim = createBrickSimulation({ seed, shielded: initialShield });
    const stars = buildStars(seed);

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'Zorblitz 外星打磚塊天文台遊戲機');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    stageEl.innerHTML = '';
    stageEl.append(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reportFallback?.('canvas_2d_unavailable');
      return {
        fastSolve: () => fastResolveBrick(sim),
        dispose() {},
      };
    }

    actionEl.innerHTML = `
      <div class="mg-card">
        <div class="mg-cap">天文社星空彈珠打磚塊・20 秒極速挑戰</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12.5px;font-weight:800;color:#173e72;">
          <span class="mg-legend-pill">⏱ <b id="b21-time">${BLITZ_DURATION.toFixed(1)}s</b></span>
          <span class="mg-legend-pill">🧱 <b id="b21-bricks">0/24</b></span>
          <span class="mg-legend-pill">🛸 <b id="b21-ufo">0/2</b></span>
          <span class="mg-legend-pill">🟡 <b id="b21-balls">×${sim.ballsLeft}</b></span>
          <span class="mg-legend-pill" id="b21-shield-pill">${sim.shieldBarrierActive ? '🛡️ 氣墊待命' : '🛡️ 無氣墊'}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:6px;margin-top:6px;">
          <button type="button" id="b21-left-btn" class="mg-secondary-btn" aria-label="向左移動彈板">◀ 左移</button>
          <button type="button" id="b21-launch-btn" class="mg-primary-btn" style="padding:9px 8px;font-size:13.5px;">🚀 發射光球</button>
          <button type="button" id="b21-right-btn" class="mg-secondary-btn" aria-label="向右移動彈板">右移 ▶</button>
        </div>
      </div>
    `;

    const timeEl = actionEl.querySelector('#b21-time');
    const bricksEl = actionEl.querySelector('#b21-bricks');
    const ufoEl = actionEl.querySelector('#b21-ufo');
    const ballsEl = actionEl.querySelector('#b21-balls');
    const shieldPillEl = actionEl.querySelector('#b21-shield-pill');
    const leftBtn = actionEl.querySelector('#b21-left-btn');
    const rightBtn = actionEl.querySelector('#b21-right-btn');
    const launchBtn = actionEl.querySelector('#b21-launch-btn');

    let disposed = false;
    let settled = false;
    let rafId = 0;
    let lastTs = 0;
    let layout = {
      width: 640,
      height: 420,
      dpr: 1,
      cabX: 40,
      cabY: 12,
      cabW: 560,
      cabH: 396,
      playX: 60,
      playY: 50,
      playW: 520,
      playH: 300,
      trackX: 60,
      trackY: 360,
      trackW: 520,
      trackH: 36,
    };

    const trail = [];
    const sparks = [];
    let shieldPopFlash = 0;

    const addSparks = (wx, wy, color, count = 8) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (i % 2) * 0.25;
        const spd = 1.6 + (i % 3) * 0.9;
        sparks.push({
          x: wx,
          y: wy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.34,
          maxLife: 0.34,
          color,
        });
      }
      if (sparks.length > 72) sparks.splice(0, sparks.length - 72);
    };

    const computeLayout = () => {
      const rect = stageEl.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width || stageEl.clientWidth || 640));
      const h = Math.max(220, Math.round(rect.height || stageEl.clientHeight || 420));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const arenaAspect = (ARENA_HALF_W * 2) / (ARENA_TOP_Y - ARENA_BOTTOM_Y);
      const padOuter = Math.max(8, Math.min(18, Math.round(Math.min(w, h) * 0.03)));
      const headerH = Math.max(28, Math.min(36, Math.round(h * 0.085)));
      const trackH = Math.max(32, Math.min(44, Math.round(h * 0.11)));
      const bezelSide = Math.max(12, Math.min(22, Math.round(w * 0.03)));
      const bezelTop = 10;
      const bezelBottom = 10;

      const maxPlayW = w - padOuter * 2 - bezelSide * 2;
      const maxPlayH = h - padOuter * 2 - bezelTop - headerH - trackH - bezelBottom - 14;
      let playW = maxPlayW;
      let playH = playW / arenaAspect;
      if (playH > maxPlayH) {
        playH = Math.max(120, maxPlayH);
        playW = playH * arenaAspect;
      }

      const cabW = playW + bezelSide * 2;
      const cabH = bezelTop + headerH + playH + 8 + trackH + bezelBottom;
      const cabX = (w - cabW) / 2;
      const cabY = (h - cabH) / 2;
      const playX = cabX + bezelSide;
      const playY = cabY + bezelTop + headerH;
      const trackX = playX;
      const trackY = playY + playH + 8;

      layout = {
        width: w,
        height: h,
        dpr,
        cabX,
        cabY,
        cabW,
        cabH,
        headerH,
        playX,
        playY,
        playW,
        playH,
        trackX,
        trackY,
        trackW: playW,
        trackH,
      };
    };

    const toCanvasX = wx =>
      layout.playX + ((wx + ARENA_HALF_W) / (ARENA_HALF_W * 2)) * layout.playW;
    const toCanvasY = wy =>
      layout.playY + ((ARENA_TOP_Y - wy) / (ARENA_TOP_Y - ARENA_BOTTOM_Y)) * layout.playH;
    const toWorldX = clientX => {
      const rect = canvas.getBoundingClientRect();
      const localX = clientX - rect.left;
      const norm = (localX - layout.playX) / Math.max(1, layout.playW);
      return -ARENA_HALF_W + norm * (ARENA_HALF_W * 2);
    };

    // Input state
    const keys = { left: false, right: false };
    let holdDir = 0;
    let pointerActive = false;
    let pointerStartX = 0;
    let pointerStartY = 0;
    let pointerMoved = false;

    const triggerLaunch = () => {
      if (settled || disposed) return;
      if (launchBrickBall(sim)) {
        sfx?.('click');
        setTicker?.('🚀 光球發射！瞄準水晶磚與巡航飛碟！', 'info');
      }
    };

    const onPointerDown = ev => {
      if (settled || disposed) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      pointerActive = true;
      pointerStartX = ev.clientX;
      pointerStartY = ev.clientY;
      pointerMoved = false;
      try {
        canvas.setPointerCapture?.(ev.pointerId);
      } catch { /* ignore */ }
      setPaddleTarget(sim, toWorldX(ev.clientX));
    };

    const onPointerMove = ev => {
      if (!pointerActive || settled || disposed) return;
      if (Math.hypot(ev.clientX - pointerStartX, ev.clientY - pointerStartY) > 6) {
        pointerMoved = true;
      }
      setPaddleTarget(sim, toWorldX(ev.clientX));
    };

    const onPointerUp = ev => {
      if (!pointerActive) return;
      pointerActive = false;
      try {
        canvas.releasePointerCapture?.(ev.pointerId);
      } catch { /* ignore */ }
      if (ev.type === 'pointerup' && sim.ballAttached) {
        triggerLaunch();
      }
    };

    const onKeyDown = ev => {
      if (settled || disposed) return;
      if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
        keys.left = true;
        ev.preventDefault();
      } else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
        keys.right = true;
        ev.preventDefault();
      } else if (ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Enter') {
        if (sim.ballAttached) {
          ev.preventDefault();
          triggerLaunch();
        }
      }
    };

    const onKeyUp = ev => {
      if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') keys.left = false;
      else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') keys.right = false;
    };

    const bindHoldBtn = (btn, dir) => {
      if (!btn) return;
      const start = ev => {
        ev.preventDefault();
        try { btn.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
        holdDir = dir;
        setPaddleTarget(sim, sim.paddle.targetX + dir * 0.9);
      };
      const stop = () => {
        if (holdDir === dir) holdDir = 0;
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('pointerleave', stop);
      btn.addEventListener('lostpointercapture', stop);
    };

    const onWindowBlur = () => {
      keys.left = false;
      keys.right = false;
      holdDir = 0;
      pointerActive = false;
    };
    window.addEventListener('blur', onWindowBlur);

    bindHoldBtn(leftBtn, -1);
    bindHoldBtn(rightBtn, 1);
    launchBtn?.addEventListener('click', triggerLaunch);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => computeLayout());
      ro.observe(stageEl);
    }
    window.addEventListener('resize', computeLayout);
    computeLayout();

    const syncHudDom = () => {
      const timeLeft = Math.max(0, BLITZ_DURATION - sim.elapsed);
      if (timeEl) timeEl.textContent = `${timeLeft.toFixed(1)}s`;
      if (bricksEl) bricksEl.textContent = `${sim.clearedBricks}/24`;
      if (ufoEl) ufoEl.textContent = `${sim.ufoHits}/2`;
      if (ballsEl) ballsEl.textContent = `×${sim.ballsLeft}`;
      if (shieldPillEl) {
        if (sim.shieldBarrierActive) shieldPillEl.textContent = '🛡️ 氣墊待命';
        else if (sim.shieldSaved) shieldPillEl.textContent = '✨ 氣墊已救球';
        else shieldPillEl.textContent = '🛡️ 無氣墊';
      }
      if (launchBtn) {
        launchBtn.disabled = !sim.ballAttached || sim.finished;
        launchBtn.textContent = sim.ballAttached ? '🚀 發射光球' : '⚡ 彈珠巡航中';
      }
    };

    const handleSimEvents = events => {
      for (const ev of events) {
        if (ev.type === 'brick_break') {
          sfx?.('coin');
          const c = ev.kind === 'slime' ? '#6ee7b7' : (CRYSTAL_COLORS[ev.colorKey]?.fill || '#6ce8f7');
          addSparks(ev.x, ev.y, c, 9);
          if (ev.kind === 'slime') {
            setTicker?.('👾 擊破外星軟泥磚！觸發 3 秒能量加速連擊！', 'good');
          }
        } else if (ev.type === 'brick_hit') {
          sfx?.('hit');
          addSparks(ev.x, ev.y, '#ffd86b', 6);
        } else if (ev.type === 'ufo_hit') {
          sfx?.('upgrade');
          addSparks(ev.x, ev.y, '#ffe066', 14);
          setTicker?.(
            ev.destroyed
              ? '🛸 精準命中巡航飛碟第 2 擊（積分 ＋3）！飛碟撤退啦！'
              : '🛸 命中巡航飛碟！積分 ＋3，再擊 1 次徹底擊退！',
            'good',
          );
        } else if (ev.type === 'paddle') {
          sfx?.('click');
          addSparks(ev.x, ev.y, '#75e4ef', 4);
        } else if (ev.type === 'shield_barrier') {
          sfx?.('correct');
          shieldPopFlash = 0.65;
          addSparks(ev.x, ev.y, '#7be8ff', 14);
          setTicker?.('🛡️ 金品泡泡氣墊發動！成功彈救光球直擊上方磚塊！', 'good');
        } else if (ev.type === 'ball_lost') {
          sfx?.('wrong');
          if (sim.ballsLeft > 0) {
            setTicker?.(`💫 光球漏接！還剩 ${sim.ballsLeft} 顆光球，點擊發射繼續！`, 'oops');
          }
        }
      }
    };

    const render = () => {
      const {
        width,
        height,
        dpr,
        cabX,
        cabY,
        cabW,
        cabH,
        headerH,
        playX,
        playY,
        playW,
        playH,
        trackX,
        trackY,
        trackW,
        trackH,
      } = layout;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Soft warm storybook astronomy dusk rooftop backdrop behind cabinet
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#13315c');
      bgGrad.addColorStop(0.68, '#234a8a');
      bgGrad.addColorStop(1, '#3b578d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle astronomy observatory dome & Daxi hills silhouette along lower flanks
      ctx.save();
      ctx.fillStyle = 'rgba(13, 31, 61, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height * 0.84);
      ctx.quadraticCurveTo(width * 0.25, height * 0.76, width * 0.5, height * 0.86);
      ctx.quadraticCurveTo(width * 0.78, height * 0.77, width, height * 0.84);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(width * 0.12, height * 0.82, 26, Math.PI, 0);
      ctx.fill();
      ctx.restore();
      drawSoftStageVignette(ctx, width, height, 'rgba(10, 22, 46, 0.25)');
      drawWatercolorPaperOverlay(ctx, width, height, 0.06);

      // Honey-oak tabletop arcade cabinet outer frame
      const oakGrad = ctx.createLinearGradient(cabX, cabY, cabX, cabY + cabH);
      oakGrad.addColorStop(0, '#edc17b');
      oakGrad.addColorStop(0.5, '#d99e52');
      oakGrad.addColorStop(1, '#bd8038');
      roundRectPath(ctx, cabX, cabY, cabW, cabH, 18);
      ctx.fillStyle = oakGrad;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2d1e12';
      ctx.stroke();

      // Teal astronomy club inner bezel
      roundRectPath(ctx, cabX + 7, cabY + 7, cabW - 14, cabH - 14, 13);
      ctx.strokeStyle = '#33a5b6';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Paper cutout stars & astronomy club rivets on bezel corners
      drawPaperStar(ctx, cabX + 18, cabY + 18, 7, 3.3, 5, '#fff4b8', '#7d5218');
      drawPaperStar(ctx, cabX + cabW - 18, cabY + 18, 7, 3.3, 5, '#fff4b8', '#7d5218');
      drawPaperStar(ctx, cabX + 18, cabY + cabH - 18, 6, 2.8, 4, '#b8f3ff', '#1b5f73');
      drawPaperStar(ctx, cabX + cabW - 18, cabY + cabH - 18, 6, 2.8, 4, '#b8f3ff', '#1b5f73');

      // Top cabinet title & live HUD strip
      const hudY = cabY + 11;
      const hudH = headerH - 6;
      roundRectPath(ctx, playX, hudY, playW, hudH, 9);
      ctx.fillStyle = '#153463';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#6fe3ef';
      ctx.stroke();

      const timeLeft = Math.max(0, BLITZ_DURATION - sim.elapsed);
      const effectiveScore = sim.clearedBricks + sim.ufoHits * 3;
      const narrowHud = playW < 280;
      ctx.font = `800 ${narrowHud ? 10.5 : 12}px system-ui, -apple-system, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(narrowHud ? `ZORBLITZ・${effectiveScore}分` : `ZORBLITZ  •  積分 ${effectiveScore}`, playX + 10, hudY + hudH / 2);

      ctx.textAlign = 'right';
      ctx.fillStyle = sim.slimeComboTimer > 0 ? '#7ef9c6' : '#e6f8ff';
      const comboTag = sim.slimeComboTimer > 0 ? '⚡ ' : '';
      ctx.fillText(
        `${comboTag}●×${sim.ballsLeft}  ${timeLeft.toFixed(1)}s`,
        playX + playW - 10,
        hudY + hudH / 2,
      );

      // Deep indigo starry nightfield (#153768 -> #23479a)
      ctx.save();
      roundRectPath(ctx, playX, playY, playW, playH, 10);
      ctx.clip();

      const skyGrad = ctx.createLinearGradient(playX, playY, playX, playY + playH);
      skyGrad.addColorStop(0, '#153768');
      skyGrad.addColorStop(0.55, '#1c4084');
      skyGrad.addColorStop(1, '#23479a');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(playX, playY, playW, playH);

      // Watercolor nebula soft aura
      const neb = ctx.createRadialGradient(
        playX + playW * 0.3,
        playY + playH * 0.28,
        8,
        playX + playW * 0.3,
        playY + playH * 0.28,
        playW * 0.55,
      );
      neb.addColorStop(0, 'rgba(118, 224, 245, 0.16)');
      neb.addColorStop(1, 'rgba(35, 71, 154, 0)');
      ctx.fillStyle = neb;
      ctx.fillRect(playX, playY, playW, playH);

      // Subtle constellation lines
      ctx.strokeStyle = 'rgba(165, 232, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(playX + playW * 0.14, playY + playH * 0.18);
      ctx.lineTo(playX + playW * 0.26, playY + playH * 0.12);
      ctx.lineTo(playX + playW * 0.39, playY + playH * 0.21);
      ctx.lineTo(playX + playW * 0.54, playY + playH * 0.14);
      ctx.stroke();

      // Starfield
      for (const s of stars) {
        const sx = playX + s.nx * playW;
        const sy = playY + s.ny * playH;
        const twinkle = reducedMotion ? 0.72 : 0.48 + 0.45 * Math.sin(sim.elapsed * 2.8 + s.phase);
        ctx.fillStyle = `rgba(255, 250, 220, ${twinkle.toFixed(2)})`;
        if (s.fourPoint) {
          drawPaperStar(ctx, sx, sy, s.r * 2.1, s.r * 0.75, 4, ctx.fillStyle, null);
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const pxScaleX = playW / (ARENA_HALF_W * 2);
      const pxScaleY = playH / (ARENA_TOP_Y - ARENA_BOTTOM_Y);

      // Bubble shield barrier at y = -5.78
      if (sim.shieldBarrierActive || shieldPopFlash > 0) {
        const by = toCanvasY(SHIELD_BARRIER_Y);
        const alpha = sim.shieldBarrierActive ? 0.85 : Math.max(0, shieldPopFlash);
        ctx.save();
        ctx.globalAlpha = alpha;
        const barGrad = ctx.createLinearGradient(playX, by - 5, playX, by + 5);
        barGrad.addColorStop(0, 'rgba(126, 244, 255, 0.85)');
        barGrad.addColorStop(1, 'rgba(255, 224, 120, 0.65)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(playX + 4, by - 4, playW - 8, 8);
        ctx.strokeStyle = '#e0fbff';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(playX + 4, by - 4, playW - 8, 8);
        const bubbleCount = 11;
        for (let i = 0; i < bubbleCount; i++) {
          const bx = playX + ((i + 0.5) / bubbleCount) * playW;
          const bob = reducedMotion ? 0 : Math.sin(sim.elapsed * 4 + i) * 2;
          ctx.beginPath();
          ctx.arc(bx, by + bob, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(220, 252, 255, 0.55)';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Bricks (16 neon crystal + 8 cute slime alien bricks)
      for (const b of sim.bricks) {
        if (!b.alive) continue;
        const bw = b.w * pxScaleX;
        const bh = b.h * pxScaleY;
        const bx = toCanvasX(b.x) - bw / 2;
        const by = toCanvasY(b.y) - bh / 2;

        if (b.kind === 'neon') {
          const pal = CRYSTAL_COLORS[b.colorKey] || CRYSTAL_COLORS.cyan;
          ctx.save();
          roundRectPath(ctx, bx, by, bw, bh, 6);
          ctx.fillStyle = pal.fill;
          ctx.globalAlpha = 0.92;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#14264c';
          ctx.stroke();

          // Faceted crystal inner shine
          ctx.fillStyle = pal.edge;
          ctx.globalAlpha = 0.55;
          roundRectPath(ctx, bx + 3, by + 2.5, bw - 6, bh * 0.38, 4);
          ctx.fill();
          ctx.restore();
        } else {
          // Cute slime alien brick (2 HP)
          const damaged = b.hp === 1;
          const mainFill = damaged ? '#fbbf24' : '#4ade80';
          const topSheen = damaged ? '#fef08a' : '#bbf7d0';
          ctx.save();
          // Tiny alien antenna nubs
          ctx.strokeStyle = '#14264c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx + bw * 0.34, by + 2);
          ctx.lineTo(bx + bw * 0.28, by - 4);
          ctx.moveTo(bx + bw * 0.66, by + 2);
          ctx.lineTo(bx + bw * 0.72, by - 4);
          ctx.stroke();

          roundRectPath(ctx, bx, by, bw, bh, Math.min(10, bh * 0.45));
          ctx.fillStyle = mainFill;
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#14264c';
          ctx.stroke();

          // Glossy highlight
          ctx.fillStyle = topSheen;
          ctx.globalAlpha = 0.55;
          roundRectPath(ctx, bx + 4, by + 2.5, bw - 8, bh * 0.32, 5);
          ctx.fill();
          ctx.globalAlpha = 1;

          // Cute alien eyes & smile
          const eyeY = by + bh * 0.5;
          const leftEyeX = bx + bw * 0.36;
          const rightEyeX = bx + bw * 0.64;
          ctx.fillStyle = '#14264c';
          if (damaged) {
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(leftEyeX - 2.5, eyeY - 2);
            ctx.lineTo(leftEyeX + 1.5, eyeY);
            ctx.lineTo(leftEyeX - 2.5, eyeY + 2);
            ctx.moveTo(rightEyeX + 2.5, eyeY - 2);
            ctx.lineTo(rightEyeX - 1.5, eyeY);
            ctx.lineTo(rightEyeX + 2.5, eyeY + 2);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(leftEyeX, eyeY, 2.3, 0, Math.PI * 2);
            ctx.arc(rightEyeX, eyeY, 2.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(bx + bw * 0.5, eyeY + 2, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.strokeStyle = '#14264c';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Cruising Saucer UFO
      if (sim.ufo.hp > 0) {
        const uw = sim.ufo.w * pxScaleX;
        const uh = sim.ufo.h * pxScaleY;
        const ux = toCanvasX(sim.ufo.x);
        const uy = toCanvasY(sim.ufo.y);
        const blink = sim.ufo.cooldown > 0 && !reducedMotion && Math.floor(sim.elapsed * 14) % 2 === 0;
        ctx.save();
        if (blink) ctx.globalAlpha = 0.48;

        // Dome
        ctx.beginPath();
        ctx.ellipse(ux, uy - uh * 0.25, uw * 0.28, uh * 0.48, 0, Math.PI, 0);
        ctx.fillStyle = '#99f6ff';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#14264c';
        ctx.stroke();

        // Cute tiny alien pilot in dome
        ctx.beginPath();
        ctx.arc(ux, uy - uh * 0.34, Math.max(2.5, uh * 0.2), 0, Math.PI * 2);
        ctx.fillStyle = '#6ee7b7';
        ctx.fill();

        // Saucer disk
        ctx.beginPath();
        ctx.ellipse(ux, uy + uh * 0.08, uw * 0.5, uh * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = sim.ufo.hp === 2 ? '#fcd34d' : '#fb923c';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#14264c';
        ctx.stroke();

        // Rim lights
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(ux + i * uw * 0.24, uy + uh * 0.08, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? '#ffffff' : '#38bdf8';
          ctx.fill();
        }
        ctx.restore();
      }

      // Solar cyan/gold spring paddle + hero emblem
      {
        const pw = PADDLE_HALF_W * 2 * pxScaleX;
        const ph = PADDLE_HALF_H * 2 * pxScaleY;
        const px = toCanvasX(sim.paddle.x) - pw / 2;
        const py = toCanvasY(PADDLE_Y) - ph / 2;

        // Coiled spring mounts under paddle
        ctx.strokeStyle = '#ffe074';
        ctx.lineWidth = 2;
        for (const offset of [-0.28, 0.28]) {
          const sx = toCanvasX(sim.paddle.x) + pw * offset;
          ctx.beginPath();
          ctx.moveTo(sx - 4, py + ph);
          ctx.lineTo(sx + 4, py + ph + 4);
          ctx.lineTo(sx - 4, py + ph + 8);
          ctx.stroke();
        }

        const pGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
        pGrad.addColorStop(0, '#38bdf8');
        pGrad.addColorStop(0.5, '#67e8f9');
        pGrad.addColorStop(1, '#fbbf24');
        roundRectPath(ctx, px, py, pw, ph, ph / 2);
        ctx.fillStyle = pGrad;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#14264c';
        ctx.stroke();

        // Hero emblem center badge
        const badgeR = Math.max(7, ph * 0.62);
        const cx = toCanvasX(sim.paddle.x);
        const cy = py + ph / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = hero?.color || '#f47935';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = hero?.accent || '#fff4df';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(9, Math.round(badgeR * 1.05))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((hero?.name || '星')[0], cx, cy + 0.5);
      }

      // Comet trail (hidden when reducedMotion is true)
      if (!reducedMotion && trail.length > 1) {
        for (let i = 0; i < trail.length; i++) {
          const pt = trail[i];
          const ratio = (i + 1) / trail.length;
          const tr = Math.max(1.5, BALL_R * pxScaleX * ratio * 0.85);
          ctx.beginPath();
          ctx.arc(toCanvasX(pt.x), toCanvasY(pt.y), tr, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(125, 240, 255, ${(ratio * 0.36).toFixed(2)})`;
          ctx.fill();
        }
      }

      // Burst sparks (hidden when reducedMotion is true)
      if (!reducedMotion && sparks.length > 0) {
        for (const sp of sparks) {
          const alpha = Math.max(0, sp.life / sp.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(toCanvasX(sp.x), toCanvasY(sp.y), 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Comet ball
      {
        const bx = toCanvasX(sim.ball.x);
        const by = toCanvasY(sim.ball.y);
        const br = Math.max(5, BALL_R * ((pxScaleX + pxScaleY) * 0.5));
        const bGrad = ctx.createRadialGradient(bx - br * 0.25, by - br * 0.25, 1, bx, by, br);
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.55, '#fff394');
        bGrad.addColorStop(1, '#38bdf8');
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = bGrad;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#14264c';
        ctx.stroke();
      }

      // Aim / Launch hint when attached
      if (sim.ballAttached && !sim.finished) {
        ctx.fillStyle = 'rgba(255, 250, 215, 0.92)';
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('點擊舞台或按空白鍵發射光球！', playX + playW / 2, playY + playH * 0.68);
      }

      ctx.restore(); // end playfield clip

      // Playfield crisp ink & gold border
      roundRectPath(ctx, playX, playY, playW, playH, 10);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#ffcf5c';
      ctx.stroke();

      // Dedicated bottom touch control track strip (thumb never covers ball!)
      roundRectPath(ctx, trackX, trackY, trackW, trackH, 12);
      ctx.fillStyle = '#13315c';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#53cedc';
      ctx.stroke();

      // Rail line
      const railY = trackY + trackH / 2;
      const railMargin = 58;
      ctx.strokeStyle = 'rgba(126, 232, 250, 0.45)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trackX + railMargin, railY);
      ctx.lineTo(trackX + trackW - railMargin, railY);
      ctx.stroke();

      ctx.fillStyle = 'rgba(220, 248, 255, 0.78)';
      ctx.font = '800 10.5px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('◀ 左滑', trackX + 10, railY);
      ctx.textAlign = 'right';
      ctx.fillText('右滑 ▶', trackX + trackW - 10, railY);

      // Slider thumb aligned with paddle.x
      const maxPaddleOffset = Math.max(0.1, ARENA_HALF_W - PADDLE_HALF_W);
      const normPaddle = (sim.paddle.x + maxPaddleOffset) / (maxPaddleOffset * 2);
      const thumbX = trackX + railMargin + normPaddle * (trackW - railMargin * 2);
      roundRectPath(ctx, thumbX - 24, railY - 11, 48, 22, 11);
      ctx.fillStyle = '#ffd55e';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#14264c';
      ctx.stroke();

      ctx.restore();
    };

    const tick = ts => {
      if (disposed || settled) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + holdDir;
      if (dir !== 0) {
        const clampedDir = Math.max(-1, Math.min(1, dir));
        setPaddleTarget(sim, sim.paddle.targetX + clampedDir * PADDLE_MAX_SPEED * dt);
      }

      const events = stepBrickSimulation(sim, dt);
      if (events.length) handleSimEvents(events);

      if (!reducedMotion && !sim.ballAttached) {
        trail.push({ x: sim.ball.x, y: sim.ball.y });
        if (trail.length > 12) trail.shift();
      } else if (reducedMotion || sim.ballAttached) {
        trail.length = 0;
      }

      if (shieldPopFlash > 0) shieldPopFlash = Math.max(0, shieldPopFlash - dt);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
        if (sp.life <= 0) sparks.splice(i, 1);
      }

      syncHudDom();
      render();

      if (sim.finished && !settled) {
        settled = true;
        finish?.(computeBrickReward(sim));
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    syncHudDom();
    render();
    rafId = requestAnimationFrame(tick);

    return {
      onShieldChange(active) {
        sim.shielded = Boolean(active);
        if (!sim.shieldSaved) {
          sim.shieldBarrierActive = Boolean(active);
        }
        syncHudDom();
      },
      fastSolve() {
        settled = true;
        if (rafId) cancelAnimationFrame(rafId);
        const result = fastResolveBrick(sim);
        syncHudDom();
        render();
        return result;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        ro?.disconnect();
        window.removeEventListener('blur', onWindowBlur);
        window.removeEventListener('resize', computeLayout);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
      },
    };
  },
};
