import {
  BASE_WIDTH,
  BLOCK_HEIGHT,
  MAX_DURATION,
  PERFECT_TOLERANCE,
  STAGE_HALF_W,
  TARGET_FLOORS,
  computeTowerReward,
  createTowerSimulation,
  dropTowerBlock,
  fastResolveTower,
  stepTowerSimulation,
} from '../../tower-physics.js';

const INK = '#173e72';

const BLOCK_PALETTES = Object.freeze({
  base: { fill: '#f6e7cb', trim: '#d8634f', roof: '#c44b38', label: '大溪校門基座' },
  homeroom: { fill: '#fff5dd', trim: '#e67e5f', window: '#8bd3f0', label: '1F 班級教室' },
  art: { fill: '#ffe5d0', trim: '#f28b66', window: '#a6e3d0', label: '2F 美術工坊' },
  library: { fill: '#f4ebd9', trim: '#70a87c', window: '#b7dff2', label: '3F 晨光書屋' },
  music: { fill: '#fde8cc', trim: '#d88848', window: '#ffd984', label: '4F 音樂琴房' },
  lab: { fill: '#e6f4fb', trim: '#4b9ec9', window: '#b4ecff', label: '5F 自然探索室' },
  woodwork: { fill: '#f0d7b5', trim: '#9e6234', window: '#fce8c8', label: '6F 大溪木藝室' },
  observatory: { fill: '#dce4fb', trim: '#5f73c2', window: '#ffe588', label: '7F 星空觀測台' },
  'clock-crown': { fill: '#ece3fc', trim: '#8b72d1', window: '#ffcf4d', label: '8F 最高鐘樓冠' },
});

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(hexA, hexB, t) {
  const pa = parseInt(hexA.slice(1), 16);
  const pb = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const b = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${b})`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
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

function drawStar4(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFloorBlock(ctx, x, y, w, h, kind, options = {}) {
  const pal = BLOCK_PALETTES[kind] || BLOCK_PALETTES.homeroom;
  const { perfect = false, rescued = false, alpha = 1 } = options;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const left = x - w / 2;
  const top = y - h / 2;
  const radius = Math.min(8, w * 0.12, h * 0.2);

  // Soft watercolor drop shadow
  ctx.fillStyle = 'rgba(23, 62, 114, 0.14)';
  drawRoundedRect(ctx, left + 2, top + 3, w, h, radius);
  ctx.fill();

  // Main body
  ctx.fillStyle = pal.fill;
  drawRoundedRect(ctx, left, top, w, h, radius);
  ctx.fill();

  // Top trim band (storybook eave / cornice)
  const trimH = Math.max(5, h * 0.24);
  ctx.save();
  drawRoundedRect(ctx, left, top, w, h, radius);
  ctx.clip();
  ctx.fillStyle = pal.trim;
  ctx.fillRect(left, top, w, trimH);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(left, top + trimH, w, Math.max(2, h * 0.08));

  // Architectural details scaled gently by block width
  if (kind === 'base') {
    // Stone blocks + arched school gate
    ctx.fillStyle = pal.roof;
    ctx.fillRect(left, top, w, trimH);
    if (w >= 54) {
      const archW = Math.min(26, w * 0.24);
      const archH = h * 0.56;
      ctx.fillStyle = '#385d8a';
      ctx.beginPath();
      ctx.arc(x, top + h - archH * 0.45, archW / 2, Math.PI, 0);
      ctx.lineTo(x + archW / 2, top + h);
      ctx.lineTo(x - archW / 2, top + h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  } else {
    const winCount = Math.max(1, Math.min(4, Math.floor((w - 14) / 24)));
    const span = w / (winCount + 1);
    const winW = Math.min(13, Math.max(6, span * 0.48));
    const winH = Math.max(7, h * 0.42);
    const winY = top + trimH + (h - trimH - winH) * 0.5;

    for (let i = 1; i <= winCount; i++) {
      const wx = left + span * i - winW / 2;
      if (kind === 'clock-crown' && i === Math.ceil(winCount / 2) && w >= 42) {
        // Clock face centerpiece
        const r = Math.min(h * 0.3, winW * 0.68);
        const cx = left + w / 2;
        const cy = top + trimH + (h - trimH) * 0.52;
        ctx.fillStyle = '#fffdf2';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - r * 0.62);
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + r * 0.48, cy + r * 0.12);
        ctx.stroke();
        continue;
      }

      ctx.fillStyle = pal.window || '#b8e8fa';
      if (kind === 'observatory' || kind === 'lab') {
        ctx.beginPath();
        ctx.arc(wx + winW / 2, winY + winH / 2, Math.min(winW, winH) * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        drawRoundedRect(ctx, wx, winY, winW, winH, 3);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }

    if (kind === 'woodwork' && w >= 44) {
      // Daxi timber cross-beam accents
      ctx.strokeStyle = 'rgba(125, 72, 26, 0.38)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(left + 6, top + trimH);
      ctx.lineTo(left + 6, top + h);
      ctx.moveTo(left + w - 6, top + trimH);
      ctx.lineTo(left + w - 6, top + h);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Outer storybook ink outline
  ctx.strokeStyle = rescued ? '#2b9ec2' : perfect ? '#b87614' : INK;
  ctx.lineWidth = perfect || rescued ? 2.6 : 2.1;
  drawRoundedRect(ctx, left, top, w, h, radius);
  ctx.stroke();

  if (perfect) {
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, left + 2, top + 2, Math.max(2, w - 4), Math.max(2, h - 4), Math.max(2, radius - 2));
    ctx.stroke();
  }

  // Rescued umbrella brace badge
  if (rescued) {
    ctx.fillStyle = '#dff7ff';
    ctx.strokeStyle = '#1d7a9c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, top + h + 2, Math.min(w * 0.42, 22), Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export const towerAdapter = {
  id: 'k08',
  code: 'K08',
  title: 'K08｜最高之塔',
  eyebrow: '✦ 大溪山嵐建築工坊・校舍疊疊樂',
  markerColor: '#aa9bea',
  controlsHint: '抓準中心光環時機「點擊／按空白鍵放下校舍積木」，連擊 Perfect 可微幅回寬！',
  shieldHint: '緊急防風支架救回 1 次失誤＋結算 ＋10 金幣',
  legendHtml: [
    '<span class="mg-legend-pill">🏰 8 層封頂</span>',
    '<span class="mg-legend-pill">✨ 2+ Perfect 回寬</span>',
    '<span class="mg-legend-pill">☂️ 防風支架救回 1 次</span>',
  ].join(''),

  mount(stageEl, _infoEl, actionEl, ctx) {
    if (!stageEl || !actionEl) {
      throw new Error('tower_missing_mount_containers');
    }

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', '最高之塔校園建築工坊舞台');
    stageEl.innerHTML = '';
    stageEl.append(canvas);

    const g2d = canvas.getContext('2d');
    if (!g2d) {
      ctx?.reportFallback?.('canvas_2d_unavailable');
      return {
        fastSolve() {
          const fallbackSim = createTowerSimulation({
            seed: ctx?.seed ?? 2026,
            shielded: Boolean(ctx?.getShielded?.()),
          });
          return fastResolveTower(fallbackSim);
        },
        dispose() {},
      };
    }

    const sim = createTowerSimulation({
      seed: ctx?.seed ?? 2026,
      shielded: Boolean(ctx?.getShielded?.()),
    });

    const reducedMotion = Boolean(ctx?.reducedMotion);
    const heroColor = ctx?.hero?.color || '#f47935';
    const heroAccent = ctx?.hero?.accent || '#fff4df';

    actionEl.innerHTML = `
      <div class="mg-card">
        <div class="mg-cap">即時工坊狀態・節奏控制</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <strong id="k08-floor-label" style="font-size:15px;color:#173e72;">樓層：0 / ${TARGET_FLOORS}</strong>
          <span id="k08-perfect-label" style="font-size:12.5px;font-weight:800;color:#9e6212;">✨ Perfect ×0</span>
          <span id="k08-timer-label" style="font-size:12.5px;font-weight:800;color:#2c5f8a;">⏱️ ${MAX_DURATION.toFixed(1)}s</span>
        </div>
        <div style="height:8px;border-radius:999px;background:#e5f1f6;overflow:hidden;margin-bottom:10px;border:1px solid #c5deea;">
          <div id="k08-timer-fill" style="height:100%;width:100%;background:linear-gradient(90deg,#52c4a8,#ffcf4d);transform-origin:left center;"></div>
        </div>
        <button type="button" id="k08-drop-btn" class="mg-primary-btn" style="touch-action:manipulation;">📦 放下這一層！</button>
        <p class="mg-note" style="margin:8px 0 0;font-size:12px;">點擊畫布任意處、按下「放下這一層！」或敲擊空白鍵即可瞬間落定。</p>
      </div>
    `;

    const floorLabel = actionEl.querySelector('#k08-floor-label');
    const perfectLabel = actionEl.querySelector('#k08-perfect-label');
    const timerLabel = actionEl.querySelector('#k08-timer-label');
    const timerFill = actionEl.querySelector('#k08-timer-fill');
    const dropBtn = actionEl.querySelector('#k08-drop-btn');

    let disposed = false;
    let settled = false;
    let rafId = 0;
    let finishTimer = 0;
    let lastTs = 0;
    let viewW = 640;
    let viewH = 380;
    let camY = 1.35;
    let shakeTime = 0;
    let shakeAmp = 0;
    let shieldFlashUntil = -1;

    const sparkles = [];
    const callouts = [];

    const resizeCanvas = () => {
      const rect = stageEl.getBoundingClientRect();
      viewW = Math.max(280, Math.round(rect.width || 640));
      viewH = Math.max(220, Math.round(rect.height || 360));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      g2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resizeCanvas);
      ro.observe(stageEl);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    const syncHud = () => {
      if (floorLabel) floorLabel.textContent = `樓層：${sim.floor} / ${TARGET_FLOORS}`;
      if (perfectLabel) {
        perfectLabel.textContent = sim.perfectStreak >= 2
          ? `✨ Perfect ×${sim.perfectCount}（🔥 ${sim.perfectStreak} 連擊！）`
          : `✨ Perfect ×${sim.perfectCount}`;
      }
      const rem = Math.max(0, MAX_DURATION - sim.elapsed);
      if (timerLabel) timerLabel.textContent = `⏱️ ${rem.toFixed(1)}s`;
      if (timerFill) {
        const pct = Math.max(0, Math.min(1, rem / MAX_DURATION));
        timerFill.style.width = `${(pct * 100).toFixed(1)}%`;
        timerFill.style.background = pct < 0.25
          ? 'linear-gradient(90deg,#f46b6b,#ffb469)'
          : 'linear-gradient(90deg,#52c4a8,#ffcf4d)';
      }
      if (dropBtn) {
        dropBtn.disabled = sim.finished || sim.phase !== 'swinging';
      }
    };

    const spawnBurst = (wx, wy, count, color) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.25;
        const spd = 1.4 + (i % 3) * 0.8;
        sparkles.push({
          x: wx,
          y: wy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd + 1.1,
          size: 4 + (i % 3) * 2,
          color,
          life: 0,
          maxLife: 0.75,
        });
      }
    };

    const pushCallout = (wx, wy, text, color) => {
      if (reducedMotion) return;
      callouts.push({ x: wx, y: wy, text, color, life: 0, maxLife: 1.05 });
    };

    const handleEvents = events => {
      for (const ev of events) {
        if (ev.type === 'perfect') {
          ctx?.sfx?.(ev.streak >= 2 ? 'upgrade' : 'correct');
          ctx?.setTicker?.(
            ev.expanded
              ? `✨ 連擊 Perfect ×${ev.streak}！校舍積木微幅回寬！`
              : `✨ 精準對齊！Perfect ×${ev.streak}！`,
            'good',
          );
          if (!reducedMotion) {
            shakeTime = 0.14;
            shakeAmp = 3.5;
          }
          spawnBurst(ev.x, ev.y + 0.18, 10, '#ffcf4d');
          pushCallout(ev.x, ev.y + 0.45, ev.expanded ? '✨ Perfect＋回寬!' : '✨ Perfect!', '#ffd95e');
        } else if (ev.type === 'slice') {
          ctx?.sfx?.('build');
          ctx?.setTicker?.(`🪵 成功堆疊第 ${ev.floor} 層！抓準中心就能維持寬度！`, 'info');
          if (!reducedMotion) {
            shakeTime = 0.1;
            shakeAmp = 2.5;
          }
          pushCallout(ev.x, ev.y + 0.4, `第 ${ev.floor} 層`, '#fff7dc');
        } else if (ev.type === 'shield_save') {
          ctx?.sfx?.('upgrade');
          shieldFlashUntil = sim.elapsed + 1.4;
          ctx?.setTicker?.('☂️ 泡泡晴天傘緊急防風支架展開！驚險救回一層！', 'good');
          spawnBurst(ev.x, ev.y, 12, '#6ce2ff');
          pushCallout(ev.x, ev.y + 0.5, '☂️ 防風支架救援！', '#7ef0ff');
        } else if (ev.type === 'collapse') {
          ctx?.sfx?.('wrong');
          ctx?.setTicker?.('💥 哎呀！積木偏離重心滑落了，準備進行結算…', 'oops');
          if (!reducedMotion) {
            shakeTime = 0.28;
            shakeAmp = 6;
          }
        } else if (ev.type === 'topped_out') {
          ctx?.sfx?.('win');
          ctx?.setTicker?.('🏰 最高之塔 8 層封頂竣工！太厲害啦！', 'good');
          spawnBurst(0, sim.floor * BLOCK_HEIGHT + 0.6, 18, '#ffcf4d');
          pushCallout(0, sim.floor * BLOCK_HEIGHT + 0.85, '🏰 8 層竣工！', '#ffe374');
        } else if (ev.type === 'timeout') {
          ctx?.sfx?.('land');
          ctx?.setTicker?.('⏱️ 工坊挑戰時間到！正在統計完工獎勵…', 'info');
        }
      }
    };

    const scheduleFinish = () => {
      if (settled || disposed) return;
      settled = true;
      syncHud();
      const delay = reducedMotion ? 120 : 650;
      finishTimer = window.setTimeout(() => {
        if (disposed) return;
        ctx?.finish?.(computeTowerReward(sim));
      }, delay);
    };

    const triggerDrop = () => {
      if (disposed || sim.finished) return;
      if (dropTowerBlock(sim)) {
        ctx?.sfx?.('click');
        syncHud();
      }
    };

    const onCanvasPointerDown = ev => {
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault();
      triggerDrop();
    };

    const onBtnPointerDown = ev => {
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault();
      triggerDrop();
    };

    const onBtnClick = ev => {
      // Allow keyboard-activated button clicks (detail === 0), ignore mouse click duplicate after pointerdown
      if (ev.detail === 0) {
        triggerDrop();
      }
    };

    const onKeyDown = ev => {
      if (disposed || sim.finished) return;
      if (ev.code === 'Space' || ev.key === ' ' || ev.key === 'Enter') {
        if (ev.repeat) return;
        ev.preventDefault();
        triggerDrop();
      }
    };

    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    dropBtn?.addEventListener('pointerdown', onBtnPointerDown);
    dropBtn?.addEventListener('click', onBtnClick);
    window.addEventListener('keydown', onKeyDown);

    const renderScene = (dt) => {
      const pxPerUnit = Math.min(viewW / (STAGE_HALF_W * 2 + 1.4), viewH / 5.15);
      const targetCamY = Math.max(1.35, sim.floor * BLOCK_HEIGHT + 1.12);
      camY = reducedMotion ? targetCamY : lerp(camY, targetCamY, Math.min(1, dt * 6.5));

      let shakeX = 0;
      let shakeY = 0;
      if (!reducedMotion && shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const factor = shakeTime / 0.25;
        shakeX = Math.sin(sim.elapsed * 95) * shakeAmp * factor;
        shakeY = Math.cos(sim.elapsed * 80) * shakeAmp * 0.6 * factor;
      }

      const toScreenX = wx => viewW * 0.5 + wx * pxPerUnit + shakeX;
      const toScreenY = wy => viewH * 0.53 - (wy - camY) * pxPerUnit + shakeY;

      // Sky gradient shifting smoothly toward violet twilight as floor climbs toward 8
      const skyT = Math.max(0, Math.min(1, sim.floor / TARGET_FLOORS));
      const skyTop = lerpColor('#78cef0', '#48509a', skyT);
      const skyMid = lerpColor('#c9eff7', '#9b8ad6', skyT);
      const skyBot = lerpColor('#f8f1d4', '#f4c6a4', skyT);
      const skyGrad = g2d.createLinearGradient(0, 0, 0, viewH);
      skyGrad.addColorStop(0, skyTop);
      skyGrad.addColorStop(0.62, skyMid);
      skyGrad.addColorStop(1, skyBot);
      g2d.fillStyle = skyGrad;
      g2d.fillRect(0, 0, viewW, viewH);

      // Subtle twilight stars on upper floors
      if (skyT > 0.35) {
        const starAlpha = (skyT - 0.35) / 0.65;
        for (let i = 0; i < 12; i++) {
          const sx = ((i * 97 + 41) % 100) * 0.01 * viewW;
          const sy = ((i * 53 + 19) % 45) * 0.01 * viewH;
          const tw = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(sim.elapsed * 2.5 + i);
          g2d.globalAlpha = starAlpha * tw * 0.85;
          drawStar4(g2d, sx, sy, 4.2, 1.5, '#fff6c2');
        }
        g2d.globalAlpha = 1;
      }

      // Warm sun / twilight moon orb
      const orbX = viewW * 0.83;
      const orbY = lerp(viewH * 0.18, viewH * 0.24, skyT);
      const orbR = Math.max(18, Math.min(30, viewW * 0.042));
      g2d.save();
      g2d.fillStyle = skyT > 0.65 ? 'rgba(255, 240, 178, 0.32)' : 'rgba(255, 232, 138, 0.38)';
      g2d.beginPath();
      g2d.arc(orbX, orbY, orbR * 1.55, 0, Math.PI * 2);
      g2d.fill();
      g2d.fillStyle = skyT > 0.65 ? '#fff6cc' : '#ffe374';
      g2d.beginPath();
      g2d.arc(orbX, orbY, orbR, 0, Math.PI * 2);
      g2d.fill();
      g2d.restore();

      // Soft storybook clouds
      for (let i = 0; i < 4; i++) {
        const drift = reducedMotion ? 0 : sim.elapsed * (6 + i * 2);
        const cx = ((i * 190 + drift) % (viewW + 140)) - 70;
        const cy = viewH * (0.14 + (i % 3) * 0.1);
        g2d.save();
        g2d.fillStyle = 'rgba(255, 253, 244, 0.72)';
        g2d.beginPath();
        g2d.arc(cx, cy, 18, 0, Math.PI * 2);
        g2d.arc(cx + 16, cy - 5, 21, 0, Math.PI * 2);
        g2d.arc(cx + 34, cy + 1, 15, 0, Math.PI * 2);
        g2d.fill();
        g2d.restore();
      }

      // Daxi terraced hills & red-tiled roofs near campus ground
      const groundScreenY = toScreenY(-BLOCK_HEIGHT * 0.5);
      if (groundScreenY < viewH + 140) {
        const hillBase = groundScreenY;
        // Back ridge
        g2d.fillStyle = '#7ec58a';
        g2d.beginPath();
        g2d.moveTo(0, viewH);
        g2d.lineTo(0, hillBase - 46);
        g2d.quadraticCurveTo(viewW * 0.28, hillBase - 96, viewW * 0.55, hillBase - 44);
        g2d.quadraticCurveTo(viewW * 0.82, hillBase - 90, viewW, hillBase - 50);
        g2d.lineTo(viewW, viewH);
        g2d.closePath();
        g2d.fill();

        // Foreground terraced hill
        g2d.fillStyle = '#5ba771';
        g2d.beginPath();
        g2d.moveTo(0, viewH);
        g2d.lineTo(0, hillBase - 14);
        g2d.quadraticCurveTo(viewW * 0.25, hillBase - 36, viewW * 0.5, hillBase - 10);
        g2d.quadraticCurveTo(viewW * 0.78, hillBase - 34, viewW, hillBase - 12);
        g2d.lineTo(viewW, viewH);
        g2d.closePath();
        g2d.fill();

        // Cozy red-tiled Daxi campus side roofs flanking the tower plaza
        const cottages = [
          { rx: viewW * 0.14, rw: 56, rh: 24 },
          { rx: viewW * 0.82, rw: 62, rh: 26 },
        ];
        for (const c of cottages) {
          const cy = hillBase - 6;
          g2d.save();
          g2d.lineJoin = 'round';
          g2d.fillStyle = '#fff6e0';
          g2d.strokeStyle = INK;
          g2d.lineWidth = 1.6;
          g2d.fillRect(c.rx - c.rw * 0.42, cy - c.rh, c.rw * 0.84, c.rh);
          g2d.strokeRect(c.rx - c.rw * 0.42, cy - c.rh, c.rw * 0.84, c.rh);
          // Red tiled gable roof
          g2d.fillStyle = '#df5d4f';
          g2d.beginPath();
          g2d.moveTo(c.rx - c.rw * 0.55, cy - c.rh + 2);
          g2d.lineTo(c.rx, cy - c.rh - 18);
          g2d.lineTo(c.rx + c.rw * 0.55, cy - c.rh + 2);
          g2d.closePath();
          g2d.fill();
          g2d.stroke();
          g2d.restore();
        }

        // Campus stone terrace ground
        g2d.fillStyle = '#e7d9bc';
        g2d.fillRect(0, hillBase, viewW, Math.max(0, viewH - hillBase));
        g2d.strokeStyle = INK;
        g2d.lineWidth = 2.2;
        g2d.beginPath();
        g2d.moveTo(0, hillBase);
        g2d.lineTo(viewW, hillBase);
        g2d.stroke();
      }

      // Draw stacked tower blocks
      const blockHpx = BLOCK_HEIGHT * pxPerUnit;
      for (const blk of sim.stack) {
        const bx = toScreenX(blk.x);
        const by = toScreenY(blk.y);
        if (by - blockHpx > viewH + 20 || by + blockHpx < -20) continue;
        drawFloorBlock(g2d, bx, by, blk.w * pxPerUnit, blockHpx, blk.kind, {
          perfect: blk.perfect,
          rescued: blk.rescued,
        });
      }

      // Target alignment halo above current top block while playing
      const topBlk = sim.stack[sim.stack.length - 1];
      if (!sim.finished && topBlk) {
        const nextY = (sim.floor + 1) * BLOCK_HEIGHT;
        const hx = toScreenX(topBlk.x);
        const hy = toScreenY(nextY);
        const hw = topBlk.w * pxPerUnit;
        const pulse = reducedMotion ? 0.85 : 0.65 + 0.35 * Math.sin(sim.elapsed * 5.2);

        g2d.save();
        g2d.strokeStyle = `rgba(255, 215, 79, ${0.72 * pulse})`;
        g2d.fillStyle = `rgba(255, 238, 158, ${0.18 * pulse})`;
        g2d.lineWidth = 2;
        g2d.setLineDash([6, 4]);
        drawRoundedRect(g2d, hx - hw / 2, hy - blockHpx / 2, hw, blockHpx, 6);
        g2d.fill();
        g2d.stroke();

        // Center Perfect bullseye guide
        g2d.setLineDash([]);
        const tolPx = Math.max(4, PERFECT_TOLERANCE * pxPerUnit * 2);
        g2d.strokeStyle = `rgba(255, 248, 198, ${0.9 * pulse})`;
        g2d.lineWidth = 2;
        g2d.beginPath();
        g2d.moveTo(hx - tolPx / 2, hy - blockHpx * 0.5 - 6);
        g2d.lineTo(hx + tolPx / 2, hy - blockHpx * 0.5 - 6);
        g2d.moveTo(hx, hy - blockHpx * 0.5 - 11);
        g2d.lineTo(hx, hy + blockHpx * 0.5 + 3);
        g2d.stroke();
        g2d.restore();
      }

      // Crane pulley & active swinging/dropping block
      if (sim.active) {
        const ax = toScreenX(sim.active.x);
        const ay = toScreenY(sim.active.y);
        const aw = sim.active.w * pxPerUnit;
        const beamY = Math.max(12, ay - blockHpx * 0.5 - 38);

        if (sim.phase === 'swinging') {
          // Overhead crane rail + pulley + hero pennant
          g2d.save();
          g2d.strokeStyle = INK;
          g2d.lineWidth = 3;
          g2d.beginPath();
          g2d.moveTo(ax, 0);
          g2d.lineTo(ax, ay - blockHpx * 0.5);
          g2d.stroke();

          // Pulley wheel
          g2d.fillStyle = '#ffcf4d';
          g2d.beginPath();
          g2d.arc(ax, beamY, 8, 0, Math.PI * 2);
          g2d.fill();
          g2d.strokeStyle = INK;
          g2d.lineWidth = 2;
          g2d.stroke();

          // Hero pennant flag on hook
          const hookY = ay - blockHpx * 0.5 - 12;
          g2d.fillStyle = heroColor;
          g2d.beginPath();
          g2d.moveTo(ax, hookY - 12);
          g2d.lineTo(ax + 18, hookY - 6);
          g2d.lineTo(ax, hookY);
          g2d.closePath();
          g2d.fill();
          g2d.strokeStyle = heroAccent;
          g2d.lineWidth = 1.2;
          g2d.stroke();
          g2d.restore();
        }

        drawFloorBlock(g2d, ax, ay, aw, blockHpx, sim.active.kind, {});
      }

      // Crown pennant when 8 floors topped out
      if (sim.toppedOut && topBlk) {
        const tx = toScreenX(topBlk.x);
        const ty = toScreenY(topBlk.y) - blockHpx * 0.5;
        g2d.save();
        g2d.strokeStyle = INK;
        g2d.lineWidth = 2.4;
        g2d.beginPath();
        g2d.moveTo(tx, ty);
        g2d.lineTo(tx, ty - 34);
        g2d.stroke();
        g2d.fillStyle = heroColor;
        g2d.beginPath();
        g2d.moveTo(tx, ty - 34);
        g2d.lineTo(tx + 28, ty - 24);
        g2d.lineTo(tx, ty - 14);
        g2d.closePath();
        g2d.fill();
        g2d.stroke();
        g2d.restore();
      }

      // Tumbling sliced fragments
      for (const frag of sim.fallingFragments) {
        const fx = toScreenX(frag.x);
        const fy = toScreenY(frag.y);
        const fw = Math.max(6, frag.w * pxPerUnit);
        const fade = Math.max(0, 1 - frag.life / 2.2);
        g2d.save();
        g2d.translate(fx, fy);
        g2d.rotate(frag.rot);
        drawFloorBlock(g2d, 0, 0, fw, blockHpx, frag.kind, { alpha: fade });
        g2d.restore();
      }

      // Umbrella shield rescue aura
      if (sim.elapsed < shieldFlashUntil) {
        const top = sim.stack[sim.stack.length - 1];
        if (top) {
          const sx = toScreenX(top.x);
          const sy = toScreenY(top.y);
          g2d.save();
          g2d.strokeStyle = 'rgba(104, 229, 255, 0.85)';
          g2d.fillStyle = 'rgba(186, 247, 255, 0.25)';
          g2d.lineWidth = 3;
          g2d.beginPath();
          g2d.arc(sx, sy, Math.max(26, top.w * pxPerUnit * 0.65), Math.PI, 0);
          g2d.fill();
          g2d.stroke();
          g2d.restore();
        }
      }

      // Sparkles & floating callouts
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparkles.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy -= 4.5 * dt;
        const alpha = 1 - sp.life / sp.maxLife;
        g2d.save();
        g2d.globalAlpha = alpha;
        drawStar4(g2d, toScreenX(sp.x), toScreenY(sp.y), sp.size, sp.size * 0.35, sp.color);
        g2d.restore();
      }

      for (let i = callouts.length - 1; i >= 0; i--) {
        const c = callouts[i];
        c.life += dt;
        if (c.life >= c.maxLife) {
          callouts.splice(i, 1);
          continue;
        }
        const alpha = 1 - c.life / c.maxLife;
        const cy = toScreenY(c.y + c.life * 0.65);
        const cx = toScreenX(c.x);
        g2d.save();
        g2d.globalAlpha = alpha;
        g2d.font = '900 15px sans-serif';
        g2d.textAlign = 'center';
        g2d.lineWidth = 4;
        g2d.strokeStyle = INK;
        g2d.strokeText(c.text, cx, cy);
        g2d.fillStyle = c.color;
        g2d.fillText(c.text, cx, cy);
        g2d.restore();
      }

      // Compact stage corner badges
      g2d.save();
      g2d.font = '900 13px sans-serif';
      const floorText = `🏰 第 ${sim.floor} / ${TARGET_FLOORS} 層`;
      const shieldText = sim.shieldAvailable
        ? '☂️ 防風支架待命'
        : sim.shieldSaved
          ? '☂️ 已觸發救援'
          : sim.shielded
            ? '🛡️ 護盾加成＋10'
            : '';

      g2d.fillStyle = 'rgba(255, 253, 242, 0.9)';
      g2d.strokeStyle = INK;
      g2d.lineWidth = 2;
      drawRoundedRect(g2d, 14, 12, 126, 28, 14);
      g2d.fill();
      g2d.stroke();
      g2d.fillStyle = INK;
      g2d.textBaseline = 'middle';
      g2d.fillText(floorText, 26, 26);

      if (shieldText) {
        const badgeW = 136;
        drawRoundedRect(g2d, viewW - badgeW - 14, 12, badgeW, 28, 14);
        g2d.fillStyle = sim.shieldAvailable ? '#dff7ff' : '#fff3b8';
        g2d.fill();
        g2d.strokeStyle = INK;
        g2d.stroke();
        g2d.fillStyle = '#124c66';
        g2d.fillText(shieldText, viewW - badgeW - 2, 26);
      }
      g2d.restore();
    };

    const tick = (ts) => {
      if (disposed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (!sim.finished) {
        const events = stepTowerSimulation(sim, dt);
        if (events.length) handleEvents(events);
        syncHud();
        if (sim.finished) scheduleFinish();
      }

      renderScene(dt);
      if (!disposed) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    ctx?.setTicker?.('🏗️ 對準金色中心光環，點擊舞台或按空白鍵放下第 1 層校舍！', 'info');
    syncHud();
    renderScene(0);
    rafId = window.requestAnimationFrame(tick);

    return {
      fastSolve() {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (finishTimer) {
          window.clearTimeout(finishTimer);
          finishTimer = 0;
        }
        const reward = fastResolveTower(sim);
        syncHud();
        renderScene(0);
        return reward;
      },
      onShieldChange(active) {
        if (sim.finished || sim.shieldSaved) return;
        sim.shielded = Boolean(active);
        sim.shieldAvailable = Boolean(active);
        renderScene(0);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (finishTimer) window.clearTimeout(finishTimer);
        ro?.disconnect?.();
        window.removeEventListener('resize', resizeCanvas);
        canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        dropBtn?.removeEventListener('pointerdown', onBtnPointerDown);
        dropBtn?.removeEventListener('click', onBtnClick);
        window.removeEventListener('keydown', onKeyDown);
      },
    };
  },
};
