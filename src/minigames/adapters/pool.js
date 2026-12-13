import {
  BALL_R,
  BARREL_BUMPERS,
  CHEST_POCKETS,
  MAX_DURATION,
  MAX_SHOTS,
  TABLE_HALF_H,
  TABLE_HALF_W,
  computePoolReward,
  createPoolSimulation,
  fastResolvePool,
  shootCueBall,
  stepPoolSimulation,
} from '../../pool-physics.js';
import {
  drawSoftStageVignette,
  drawWatercolorPaperOverlay,
} from '../art-fx.js';

const AIM_STEP_RAD = 0.085;
const DRAG_CANCEL_PX = 14;
const DRAG_MAX_PX = 132;

function raycastAim(sim, angleRad) {
  const ox = sim.cue.x;
  const oy = sim.cue.y;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  let bestT = 18;
  let hitType = 'cushion';
  let hitTarget = null;

  const minX = -TABLE_HALF_W + BALL_R;
  const maxX = TABLE_HALF_W - BALL_R;
  const minY = -TABLE_HALF_H + BALL_R;
  const maxY = TABLE_HALF_H - BALL_R;

  if (dx > 1e-6) bestT = Math.min(bestT, (maxX - ox) / dx);
  else if (dx < -1e-6) bestT = Math.min(bestT, (minX - ox) / dx);
  if (dy > 1e-6) bestT = Math.min(bestT, (maxY - oy) / dy);
  else if (dy < -1e-6) bestT = Math.min(bestT, (minY - oy) / dy);

  const checkCircle = (cx, cy, sumR, type, obj) => {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - sumR * sumR;
    const disc = b * b - 4 * c;
    if (disc < 0) return;
    const t = (-b - Math.sqrt(disc)) * 0.5;
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      hitType = type;
      hitTarget = obj;
    }
  };

  for (const bumper of BARREL_BUMPERS) {
    checkCircle(bumper.x, bumper.y, bumper.r + BALL_R, 'bumper', bumper);
  }
  for (const ball of sim.balls) {
    if (ball.pocketed) continue;
    checkCircle(ball.x, ball.y, BALL_R * 2, 'ball', ball);
  }

  return {
    t: Math.max(0.1, bestT),
    x: ox + dx * bestT,
    y: oy + dy * bestT,
    hitType,
    hitTarget,
  };
}

function drawFivePointStar(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawShipWheelEmblem(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#4a2b0d';
  ctx.fillStyle = '#e8bc5c';
  ctx.lineWidth = Math.max(1.2, r * 0.14);

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18, r * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#f5ce6c';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
  ctx.strokeStyle = '#e8bc5c';
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
  ctx.strokeStyle = '#5b3610';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe59c';
  ctx.fill();
  ctx.strokeStyle = '#5b3610';
  ctx.stroke();
  ctx.restore();
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

export const poolAdapter = {
  id: 'b20',
  code: 'B20',
  title: 'B20｜海盜撞球',
  eyebrow: '✦ 大溪校慶嘉年華・海盜甲板撞球',
  markerColor: '#2d7c74',
  stageBgPath: 'art/minigames/k13-stage.jpg',
  supportsQuickStart: true,
  controlsHint: '在球桌拖曳往後拉蓄力出桿（放回 ≤14px 取消），或用右側按鈕調角度發射！',
  shieldHint: '救援 1 次洗袋＋加贈 1 桿＋結算 ＋10 金幣',
  legendHtml: [
    '<span class="mg-legend-pill">🎨 彩球 +1分</span>',
    '<span class="mg-legend-pill">⭐ 黑星 +2分</span>',
    '<span class="mg-legend-pill">🛢️ 木桶彈跳</span>',
    '<span class="mg-legend-pill">🧰 寶箱袋口</span>',
  ].join(''),

  mount(stageEl, _infoEl, actionEl, {
    seed = 1,
    reducedMotion = false,
    getShielded = () => false,
    setTicker = () => {},
    sfx = () => {},
    finish = () => {},
    reportFallback = () => {},
  } = {}) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'B20 海盜撞球桌面');
    stageEl.innerHTML = '';
    stageEl.append(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reportFallback('canvas2d_unavailable');
      return {
        fastSolve: () => fastResolvePool(createPoolSimulation({ seed, shielded: getShielded() })),
        dispose: () => {},
      };
    }

    const sim = createPoolSimulation({ seed, shielded: Boolean(getShielded()) });
    let aimAngle = Math.PI / 2;
    let powerRatio = 0.78;
    let isDragging = false;
    let dragStart = null;
    let dragDist = 0;
    let disposed = false;
    let finishing = false;
    let finishTimer = null;
    let rafId = 0;
    let lastTs = 0;
    const popups = [];

    if (actionEl) {
      actionEl.innerHTML = `
        <div class="mg-card">
          <div class="mg-cap">操作海盜木桿・共 ${MAX_SHOTS} 桿（限時 ${MAX_DURATION} 秒）</div>
          <div id="pool-hud-row" class="mg-legend-row" style="margin-bottom:8px;">
            <span class="mg-legend-pill" id="pool-shots-pill">🎯 剩餘 ${sim.shotsLeft} 桿</span>
            <span class="mg-legend-pill" id="pool-score-pill">⭐ 得分 0 分</span>
            <span class="mg-legend-pill" id="pool-time-pill">⏱️ ${MAX_DURATION.toFixed(1)}s</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <label for="pool-power-range" style="font-size:12px;font-weight:800;color:#173e72;white-space:nowrap;">蓄力 <span id="pool-power-pct">78%</span></label>
            <input id="pool-power-range" type="range" min="10" max="100" value="78" style="flex:1;accent-color:#9c602b;cursor:pointer;">
          </div>
          <div class="mg-btn-row">
            <button type="button" id="pool-left-btn" class="mg-secondary-btn">⟲ 左轉</button>
            <button type="button" id="pool-right-btn" class="mg-secondary-btn">⟳ 右轉</button>
            <button type="button" id="pool-shoot-btn" class="mg-primary-btn">🎯 蓄力出桿！</button>
          </div>
        </div>
      `;
    }

    const shotsPill = actionEl?.querySelector('#pool-shots-pill');
    const scorePill = actionEl?.querySelector('#pool-score-pill');
    const timePill = actionEl?.querySelector('#pool-time-pill');
    const powerRange = actionEl?.querySelector('#pool-power-range');
    const powerPct = actionEl?.querySelector('#pool-power-pct');
    const leftBtn = actionEl?.querySelector('#pool-left-btn');
    const rightBtn = actionEl?.querySelector('#pool-right-btn');
    const shootBtn = actionEl?.querySelector('#pool-shoot-btn');

    const syncHud = () => {
      if (shotsPill) shotsPill.textContent = `🎯 剩餘 ${sim.shotsLeft} 桿`;
      if (scorePill) scorePill.textContent = `⭐ 得分 ${sim.score} 分`;
      if (timePill) {
        const rem = Math.max(0, MAX_DURATION - sim.elapsed);
        timePill.textContent = `⏱️ ${rem.toFixed(1)}s`;
      }
      const pct = Math.round(powerRatio * 100);
      if (powerRange && Number(powerRange.value) !== pct) powerRange.value = String(pct);
      if (powerPct) powerPct.textContent = `${pct}%`;

      const canShoot = !sim.finished && sim.phase === 'aiming' && sim.shotsLeft > 0;
      if (leftBtn) leftBtn.disabled = !canShoot;
      if (rightBtn) rightBtn.disabled = !canShoot;
      if (shootBtn) shootBtn.disabled = !canShoot;
      if (powerRange) powerRange.disabled = !canShoot;
    };

    const addPopup = (wx, wy, text, color = '#ffe58a') => {
      if (reducedMotion) return;
      popups.push({ wx, wy, text, color, life: 1.05, maxLife: 1.05 });
    };

    const fireShot = (angle, power) => {
      if (disposed || sim.finished || sim.phase !== 'aiming') return false;
      const ok = shootCueBall(sim, angle, power);
      if (ok) {
        sfx('click');
        setTicker('💥 出桿！海盜彩球在甲板球桌上滾動碰撞中…', 'info');
        syncHud();
      }
      return ok;
    };

    if (powerRange) {
      powerRange.addEventListener('input', () => {
        powerRatio = Math.max(0.1, Math.min(1, Number(powerRange.value) / 100));
        if (powerPct) powerPct.textContent = `${Math.round(powerRatio * 100)}%`;
      });
    }

    if (leftBtn) {
      leftBtn.addEventListener('click', () => {
        if (sim.phase !== 'aiming') return;
        aimAngle += AIM_STEP_RAD;
        sfx('click');
      });
    }
    if (rightBtn) {
      rightBtn.addEventListener('click', () => {
        if (sim.phase !== 'aiming') return;
        aimAngle -= AIM_STEP_RAD;
        sfx('click');
      });
    }
    if (shootBtn) {
      shootBtn.addEventListener('click', () => {
        fireShot(aimAngle, powerRatio);
      });
    }

    const onKeyDown = ev => {
      if (disposed || sim.finished || sim.phase !== 'aiming') return;
      if (document.activeElement === powerRange) return;
      const step = ev.shiftKey ? 0.025 : 0.075;
      if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
        ev.preventDefault();
        aimAngle += step;
      } else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
        ev.preventDefault();
        aimAngle -= step;
      } else if (ev.key === 'ArrowUp' || ev.key === 'w' || ev.key === 'W') {
        ev.preventDefault();
        powerRatio = Math.min(1, powerRatio + 0.05);
        syncHud();
      } else if (ev.key === 'ArrowDown' || ev.key === 's' || ev.key === 'S') {
        ev.preventDefault();
        powerRatio = Math.max(0.1, powerRatio - 0.05);
        syncHud();
      } else if ((ev.key === ' ' || ev.key === 'Enter') && document.activeElement !== shootBtn) {
        if (document.activeElement?.tagName === 'BUTTON') return;
        ev.preventDefault();
        fireShot(aimAngle, powerRatio);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const onPointerDown = ev => {
      if (disposed || sim.finished || sim.phase !== 'aiming') return;
      ev.preventDefault();
      isDragging = true;
      dragDist = 0;
      dragStart = { x: ev.clientX, y: ev.clientY, pointerId: ev.pointerId };
      try { canvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
    };

    const onPointerMove = ev => {
      if (!isDragging || !dragStart || disposed) return;
      if (ev.pointerId !== dragStart.pointerId) return;
      const dx = ev.clientX - dragStart.x;
      const dy = ev.clientY - dragStart.y;
      dragDist = Math.hypot(dx, dy);
      if (dragDist > DRAG_CANCEL_PX) {
        aimAngle = Math.atan2(dy, -dx);
        powerRatio = Math.max(0.08, Math.min(1, (dragDist - DRAG_CANCEL_PX) / (DRAG_MAX_PX - DRAG_CANCEL_PX)));
        syncHud();
      }
    };

    const endDrag = (ev, cancelled = false) => {
      if (!isDragging || !dragStart) return;
      if (ev.pointerId !== dragStart.pointerId) return;
      const finalDist = dragDist;
      isDragging = false;
      dragStart = null;
      dragDist = 0;
      try { canvas.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      if (cancelled || sim.phase !== 'aiming' || sim.finished) return;
      if (finalDist > DRAG_CANCEL_PX) {
        fireShot(aimAngle, powerRatio);
      } else {
        setTicker('拉桿距離 ≤14px 已安全取消，拖遠一點即可出桿！', 'info');
      }
    };

    const onPointerUp = ev => endDrag(ev, false);
    const onPointerCancel = ev => endDrag(ev, true);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);

    let cssW = 360;
    let cssH = 420;
    const updateSize = () => {
      const rect = stageEl.getBoundingClientRect();
      cssW = Math.max(220, Math.floor(rect.width || stageEl.clientWidth || 360));
      cssH = Math.max(220, Math.floor(rect.height || stageEl.clientHeight || 420));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    resizeObs?.observe(stageEl);
    window.addEventListener('resize', updateSize);

    const handleEvents = events => {
      for (const ev of events) {
        if (ev.type === 'bumper') {
          sfx('hit');
          const b = BARREL_BUMPERS.find(item => item.id === ev.id);
          if (b) addPopup(b.x, b.y + 0.45, '木桶反彈!', '#ffd88a');
          setTicker('🛢️ 哐噹！球撞上橡木酒桶彈射轉向！', 'info');
        } else if (ev.type === 'potted') {
          const p = CHEST_POCKETS.find(item => item.id === ev.pocketId);
          if (ev.isBlackStar) {
            sfx('upgrade');
            if (p) addPopup(p.x * 0.85, p.y * 0.85, '★黑星 +2!', '#ffe26a');
            setTicker('⭐ 神準！海盜黑星落入寶箱袋口 ＋2 分！', 'good');
          } else {
            sfx('coin');
            if (p) addPopup(p.x * 0.85, p.y * 0.85, '+1 分', '#aef5d6');
            setTicker('🧰 進球得分！海盜彩球入袋 ＋1 分！', 'good');
          }
        } else if (ev.type === 'double_shot') {
          sfx('upgrade');
          addPopup(0, 0.4, '🔥 一桿雙進!', '#ffd97a');
          setTicker('🔥 一桿雙進！全場水手歡呼喝采！', 'good');
        } else if (ev.type === 'scratch') {
          sfx('wrong');
          addPopup(0, -2.1, '💦 白球洗袋', '#ffb09e');
          setTicker('💦 哎呀！白球掉進寶箱袋口洗袋了…', 'oops');
        } else if (ev.type === 'shield_rescue') {
          sfx('upgrade');
          addPopup(sim.cue.x, sim.cue.y + 0.55, '🛡️ 救回 +1桿!', '#fff0a8');
          setTicker('🛡️ 金品護盾發威！安全擺回白球並加贈 ＋1 桿！', 'good');
        } else if (ev.type === 'ball_hit') {
          sfx('hit');
        } else if (ev.type === 'ready_aim') {
          setTicker(`輪到第 ${sim.shotsTaken + 1} 桿（剩 ${sim.shotsLeft} 桿），拖曳或微調角度瞄準！`, 'info');
        }
      }
    };

    const drawBall = (toX, toY, scale, ball) => {
      if (ball.pocketed) return;
      const sx = toX(ball.x);
      const sy = toY(ball.y);
      const r = BALL_R * scale;

      // Felt drop shadow
      ctx.beginPath();
      ctx.arc(sx + r * 0.16, sy + r * 0.2, r * 1.02, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(7, 22, 22, 0.36)';
      ctx.fill();

      const grad = ctx.createRadialGradient(sx - r * 0.32, sy - r * 0.32, r * 0.12, sx, sy, r);
      if (ball.isCue) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#f6eedb');
        grad.addColorStop(1, '#cbbca0');
      } else {
        grad.addColorStop(0, ball.rim || '#ffffff');
        grad.addColorStop(0.28, ball.color);
        grad.addColorStop(1, ball.shade);
      }

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Storybook ink outline
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.strokeStyle = ball.isCue ? '#463726' : '#1b1410';
      ctx.stroke();

      // Black star emblem (no numbers)
      if (ball.isBlackStar) {
        drawFivePointStar(ctx, sx, sy, r * 0.58, r * 0.25);
        ctx.fillStyle = '#ffd65c';
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.strokeStyle = '#6f4809';
        ctx.stroke();
      }

      // Specular gloss highlight
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.32, sy - r * 0.34, r * 0.28, r * 0.16, -0.55, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.fill();

      // Active shield ring around cue ball
      if (ball.isCue && sim.shieldScratchAvailable) {
        ctx.beginPath();
        ctx.arc(sx, sy, r * 1.28, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 226, 118, 0.85)';
        ctx.lineWidth = Math.max(1.4, r * 0.11);
        ctx.stroke();
      }
    };

    const drawTable = () => {
      ctx.clearRect(0, 0, cssW, cssH);

      const railPad = 0.56;
      const totalW = (TABLE_HALF_W + railPad + 0.24) * 2;
      const totalH = (TABLE_HALF_H + railPad + 0.24) * 2;
      const scale = Math.min(cssW / totalW, cssH / totalH);
      const cx = cssW * 0.5;
      const cy = cssH * 0.5;
      const toX = wx => cx + wx * scale;
      const toY = wy => cy - wy * scale;

      const feltLeft = toX(-TABLE_HALF_W);
      const feltTop = toY(TABLE_HALF_H);
      const feltW = TABLE_HALF_W * 2 * scale;
      const feltH = TABLE_HALF_H * 2 * scale;
      const railPx = railPad * scale;

      // Ambient shadow beneath pirate pool table
      ctx.save();
      drawRoundedRectPath(
        ctx,
        feltLeft - railPx + 4,
        feltTop - railPx + 8,
        feltW + railPx * 2,
        feltH + railPx * 2,
        railPx * 0.72,
      );
      ctx.fillStyle = 'rgba(10, 20, 26, 0.42)';
      ctx.fill();
      ctx.restore();

      // Walnut wood rails (#9c602b)
      const railGrad = ctx.createLinearGradient(
        feltLeft - railPx,
        feltTop - railPx,
        feltLeft + feltW + railPx,
        feltTop + feltH + railPx,
      );
      railGrad.addColorStop(0, '#b57237');
      railGrad.addColorStop(0.5, '#9c602b');
      railGrad.addColorStop(1, '#75441a');

      drawRoundedRectPath(
        ctx,
        feltLeft - railPx,
        feltTop - railPx,
        feltW + railPx * 2,
        feltH + railPx * 2,
        railPx * 0.68,
      );
      ctx.fillStyle = railGrad;
      ctx.fill();
      ctx.lineWidth = Math.max(2, scale * 0.05);
      ctx.strokeStyle = '#331c0c';
      ctx.stroke();

      // Inner warm wood bevel + subtle grain accents
      drawRoundedRectPath(
        ctx,
        feltLeft - railPx * 0.35,
        feltTop - railPx * 0.35,
        feltW + railPx * 0.7,
        feltH + railPx * 0.7,
        railPx * 0.32,
      );
      ctx.strokeStyle = '#cf8f4e';
      ctx.lineWidth = Math.max(1.2, scale * 0.03);
      ctx.stroke();

      drawSoftStageVignette(ctx, cssW, cssH, 'rgba(18, 28, 38, 0.16)');
      drawWatercolorPaperOverlay(ctx, cssW, cssH, 0.055);

      // Brass diamond sights on side rails
      for (const syWorld of [-2.4, 2.4]) {
        for (const sxWorld of [-TABLE_HALF_W - railPad * 0.5, TABLE_HALF_W + railPad * 0.5]) {
          const sx = toX(sxWorld);
          const sy = toY(syWorld);
          const d = Math.max(3, scale * 0.08);
          ctx.beginPath();
          ctx.moveTo(sx, sy - d);
          ctx.lineTo(sx + d * 0.7, sy);
          ctx.lineTo(sx, sy + d);
          ctx.lineTo(sx - d * 0.7, sy);
          ctx.closePath();
          ctx.fillStyle = '#f2c968';
          ctx.fill();
          ctx.strokeStyle = '#5c3812';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Brass ship-wheel emblems on top & bottom rails
      const wheelR = Math.max(8, railPx * 0.38);
      drawShipWheelEmblem(ctx, toX(0), toY(TABLE_HALF_H + railPad * 0.5), wheelR);
      drawShipWheelEmblem(ctx, toX(0), toY(-TABLE_HALF_H - railPad * 0.5), wheelR);

      // Emerald felt (#2d7c74)
      const feltGrad = ctx.createRadialGradient(cx, cy, feltW * 0.1, cx, cy, feltH * 0.65);
      feltGrad.addColorStop(0, '#369087');
      feltGrad.addColorStop(0.6, '#2d7c74');
      feltGrad.addColorStop(1, '#205b55');

      drawRoundedRectPath(ctx, feltLeft, feltTop, feltW, feltH, scale * 0.12);
      ctx.fillStyle = feltGrad;
      ctx.fill();

      // Inner cushion rim border
      ctx.strokeStyle = '#14403c';
      ctx.lineWidth = Math.max(1.8, scale * 0.045);
      ctx.stroke();

      // Subtle compass emblem & baulk chalk line on felt
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.82, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232, 249, 244, 0.14)';
      ctx.lineWidth = Math.max(1.2, scale * 0.03);
      ctx.stroke();

      ctx.beginPath();
      ctx.setLineDash([scale * 0.16, scale * 0.14]);
      ctx.moveTo(feltLeft + scale * 0.15, toY(-2.85));
      ctx.lineTo(feltLeft + feltW - scale * 0.15, toY(-2.85));
      ctx.strokeStyle = 'rgba(244, 240, 218, 0.22)';
      ctx.lineWidth = Math.max(1, scale * 0.025);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(toX(0), toY(-2.85), Math.max(3, scale * 0.08), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 240, 218, 0.28)';
      ctx.fill();
      ctx.restore();

      // Treasure-chest pockets
      for (const p of CHEST_POCKETS) {
        const px = toX(p.x);
        const py = toY(p.y);
        const pr = p.r * scale;
        const flashing = (sim.pocketFlashes[p.id] || 0) > sim.elapsed;

        // Brass chest trim ring
        ctx.beginPath();
        ctx.arc(px, py, pr * 1.18, 0, Math.PI * 2);
        ctx.fillStyle = flashing ? '#ffe173' : '#c9933b';
        ctx.fill();
        ctx.lineWidth = Math.max(1.4, scale * 0.03);
        ctx.strokeStyle = '#3c210b';
        ctx.stroke();

        // Dark chest pocket opening
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = '#0d1a1c';
        ctx.fill();

        // Brass corner rivet dots
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * pr * 1.05, py + Math.sin(a) * pr * 1.05, Math.max(1.5, pr * 0.09), 0, Math.PI * 2);
          ctx.fillStyle = '#ffe59c';
          ctx.fill();
        }
      }

      // Twin wooden barrel bumpers
      for (const b of BARREL_BUMPERS) {
        const bx = toX(b.x);
        const by = toY(b.y);
        const br = b.r * scale;
        const flashing = (sim.bumperFlashes[b.id] || 0) > sim.elapsed;

        if (flashing) {
          ctx.beginPath();
          ctx.arc(bx, by, br * 1.32, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 224, 118, 0.85)';
          ctx.lineWidth = Math.max(2, scale * 0.05);
          ctx.stroke();
        }

        // Shadow
        ctx.beginPath();
        ctx.arc(bx + br * 0.14, by + br * 0.16, br * 1.03, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7, 22, 22, 0.38)';
        ctx.fill();

        // Iron outer hoop
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = '#4a3a2f';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, scale * 0.04);
        ctx.strokeStyle = '#1f130b';
        ctx.stroke();

        // Oak barrel top
        const oakGrad = ctx.createRadialGradient(bx - br * 0.25, by - br * 0.25, br * 0.1, bx, by, br * 0.84);
        oakGrad.addColorStop(0, flashing ? '#ffd98a' : '#cf8a46');
        oakGrad.addColorStop(1, '#854b1f');
        ctx.beginPath();
        ctx.arc(bx, by, br * 0.84, 0, Math.PI * 2);
        ctx.fillStyle = oakGrad;
        ctx.fill();
        ctx.strokeStyle = '#3b1f0c';
        ctx.lineWidth = Math.max(1, scale * 0.025);
        ctx.stroke();

        // Plank lines + brass center hub
        ctx.beginPath();
        ctx.moveTo(bx - br * 0.55, by - br * 0.22);
        ctx.lineTo(bx + br * 0.55, by - br * 0.22);
        ctx.moveTo(bx - br * 0.55, by + br * 0.22);
        ctx.lineTo(bx + br * 0.55, by + br * 0.22);
        ctx.strokeStyle = 'rgba(42, 20, 8, 0.55)';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(bx, by, br * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = '#e7bd5d';
        ctx.fill();
        ctx.strokeStyle = '#4a2b0d';
        ctx.stroke();
      }

      // Aim trajectory & wooden cue stick during aiming
      if (!sim.finished && sim.phase === 'aiming' && !sim.cue.pocketed) {
        const ray = raycastAim(sim, aimAngle);
        const cueSx = toX(sim.cue.x);
        const cueSy = toY(sim.cue.y);
        const hitSx = toX(ray.x);
        const hitSy = toY(ray.y);

        // White dotted trajectory line
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([Math.max(4, scale * 0.12), Math.max(5, scale * 0.14)]);
        ctx.moveTo(cueSx, cueSy);
        ctx.lineTo(hitSx, hitSy);
        ctx.strokeStyle = 'rgba(12, 34, 34, 0.45)';
        ctx.lineWidth = Math.max(3, scale * 0.075);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 253, 240, 0.94)';
        ctx.lineWidth = Math.max(1.8, scale * 0.045);
        ctx.stroke();
        ctx.setLineDash([]);

        // Ghost impact circle
        ctx.beginPath();
        ctx.arc(hitSx, hitSy, BALL_R * scale, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 253, 240, 0.16)';
        ctx.fill();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(255, 253, 240, 0.92)';
        ctx.lineWidth = Math.max(1.4, scale * 0.032);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target ball deflection hint
        if (ray.hitType === 'ball' && ray.hitTarget) {
          const nx = ray.hitTarget.x - ray.x;
          const ny = ray.hitTarget.y - ray.y;
          const len = Math.hypot(nx, ny) || 1;
          const tx = toX(ray.hitTarget.x + (nx / len) * 0.95);
          const ty = toY(ray.hitTarget.y + (ny / len) * 0.95);
          ctx.beginPath();
          ctx.setLineDash([3, 3]);
          ctx.moveTo(toX(ray.hitTarget.x), toY(ray.hitTarget.y));
          ctx.lineTo(tx, ty);
          ctx.strokeStyle = '#ffe58a';
          ctx.lineWidth = Math.max(1.6, scale * 0.038);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Drag-back cancel indicator ring when pointer is inside 14px cancel zone
        if (isDragging && dragDist <= DRAG_CANCEL_PX) {
          ctx.beginPath();
          ctx.arc(cueSx, cueSy, BALL_R * scale * 1.9, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 195, 130, 0.78)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Wooden cue stick behind cue ball
        const dirScreenX = Math.cos(aimAngle);
        const dirScreenY = -Math.sin(aimAngle);
        const pullBack = (0.36 + powerRatio * 0.92) * scale;
        const stickLen = 3.2 * scale;
        const tipX = cueSx - dirScreenX * pullBack;
        const tipY = cueSy - dirScreenY * pullBack;
        const buttX = tipX - dirScreenX * stickLen;
        const buttY = tipY - dirScreenY * stickLen;

        // Stick shadow
        ctx.beginPath();
        ctx.moveTo(tipX + 2, tipY + 4);
        ctx.lineTo(buttX + 2, buttY + 4);
        ctx.strokeStyle = 'rgba(10, 20, 20, 0.35)';
        ctx.lineWidth = Math.max(5, scale * 0.14);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Dark wood shaft
        const stickGrad = ctx.createLinearGradient(tipX, tipY, buttX, buttY);
        stickGrad.addColorStop(0, '#f3dec0');
        stickGrad.addColorStop(0.45, '#be7a3a');
        stickGrad.addColorStop(1, '#4c2610');
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(buttX, buttY);
        ctx.strokeStyle = '#251307';
        ctx.lineWidth = Math.max(5.5, scale * 0.15);
        ctx.stroke();
        ctx.strokeStyle = stickGrad;
        ctx.lineWidth = Math.max(3.5, scale * 0.1);
        ctx.stroke();

        // Chalked blue tip
        ctx.beginPath();
        ctx.arc(tipX, tipY, Math.max(2, scale * 0.055), 0, Math.PI * 2);
        ctx.fillStyle = '#4fbbe0';
        ctx.fill();
        ctx.restore();
      }

      // Target balls + cue ball
      for (const ball of sim.balls) {
        drawBall(toX, toY, scale, ball);
      }
      drawBall(toX, toY, scale, sim.cue);

      // Floating score / status popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        const px = toX(p.wx);
        const py = toY(p.wy) - (1 - alpha) * 24;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.max(12, Math.round(scale * 0.34))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1b1410';
        ctx.strokeText(p.text, px, py);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, py);
        ctx.restore();
      }
    };

    const tick = ts => {
      if (disposed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }

      if (!sim.finished) {
        const events = stepPoolSimulation(sim, dt);
        if (events.length) handleEvents(events);
        syncHud();
      }

      drawTable();

      if (sim.finished && !finishing) {
        finishing = true;
        sfx(sim.score >= 5 ? 'win' : 'coin');
        const reward = computePoolReward(sim);
        const delayMs = reducedMotion ? 80 : 620;
        finishTimer = setTimeout(() => {
          if (!disposed) finish(reward);
        }, delayMs);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    syncHud();
    setTicker(
      sim.shielded
        ? '🛡️ 金品護盾已就緒（可救回 1 次洗袋＋加贈 1 桿），拖曳或按鈕出桿吧！'
        : '🎱 共 3 桿，拖曳白球往後拉瞄準出桿，目標搶下中央 ★ 黑星球！',
      'info',
    );
    rafId = requestAnimationFrame(tick);

    return {
      onShieldChange(active) {
        const next = Boolean(active);
        sim.shielded = next;
        if (next && !sim.consumedShield && !sim.shieldSaved) {
          sim.shieldScratchAvailable = true;
        }
      },
      fastSolve() {
        finishing = true;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (finishTimer) {
          clearTimeout(finishTimer);
          finishTimer = null;
        }
        const reward = fastResolvePool(sim);
        syncHud();
        drawTable();
        return reward;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (finishTimer) clearTimeout(finishTimer);
        resizeObs?.disconnect();
        window.removeEventListener('resize', updateSize);
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerCancel);
      },
    };
  },
};
