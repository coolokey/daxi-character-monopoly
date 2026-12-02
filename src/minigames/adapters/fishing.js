import {
  BITE_WINDOW_S,
  CAST_LANES,
  POND,
  REEL_TARGET,
  ROUND_DURATION,
  TENSION,
  castFishingLine,
  computeFishingReward,
  createFishingSimulation,
  fastResolveFishing,
  hookBitingFish,
  selectCastLane,
  setReelingHeld,
  stepFishingSimulation,
} from '../../fishing-physics.js';
import {
  createAmbientMotes,
  drawAmbientMotes,
  drawSoftStageVignette,
  drawSunbeamRays,
  drawWatercolorPaperOverlay,
} from '../art-fx.js';

const LANE_LABELS = Object.freeze([
  '1. 左側荷花灣',
  '2. 中央深水區',
  '3. 右側涼亭畔',
]);

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

export const fishingAdapter = {
  id: 'b08',
  code: 'B08',
  title: 'B08｜瘋狂釣魚',
  eyebrow: '✦ 大溪校慶嘉年華・生態池垂釣攤位',
  markerColor: '#37a9c8',
  stageBgPath: 'art/race-arena-bg.jpg',
  selfHandlesPrep: false,
  supportsQuickStart: true,
  controlsHint: '選好 3 條水路後拋竿，咬鉤瞬間提竿，按住收線並將張力維持在甜蜜金區！',
  shieldHint: '碳纖護線守護（抗斷線 1 次＋減緩張力上升）＋結算 ＋10 金幣',
  legendHtml: [
    '<span class="mg-legend-pill">🐡 金鱗錦鯉 <b>+32</b></span>',
    '<span class="mg-legend-pill">🐟 活力青鯉 <b>+20</b></span>',
    '<span class="mg-legend-pill">🐢 小烏龜 <b>+16</b></span>',
    '<span class="mg-legend-pill">🦆 小黃鴨 <b>+12</b></span>',
    '<span class="mg-legend-pill">🎁 校慶福袋 <b>+10＋道具</b></span>',
    '<span class="mg-legend-pill">♻️ 環保清池 <b>+8</b></span>',
  ].join(''),

  mount(stageEl, _infoEl, actionEl, {
    seed = 2026,
    hero = { color: '#f47935', accent: '#fff4df', name: '溪羽' },
    reducedMotion = false,
    getShielded = () => false,
    setTicker = () => {},
    sfx = () => {},
    finish = () => {},
    reportFallback = () => {},
  } = {}) {
    if (!stageEl || !actionEl) {
      reportFallback('missing_mount_containers');
      return { fastSolve: () => computeFishingReward({ score: 0, shielded: Boolean(getShielded()) }), dispose() {} };
    }

    stageEl.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.className = 'mg-interactive';
    canvas.setAttribute('aria-label', '大溪校園生態池瘋狂釣魚畫布');
    stageEl.append(canvas);

    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) {
      reportFallback('canvas2d_unavailable');
      return { fastSolve: () => computeFishingReward({ score: 0, shielded: Boolean(getShielded()) }), dispose() {} };
    }

    const sim = createFishingSimulation({
      seed,
      shielded: Boolean(getShielded()),
    });

    // Build controls inside actionEl (single .mg-card preserved for host.js reducedMotion button)
    actionEl.innerHTML = `
      <div class="mg-card">
        <div class="mg-cap">選擇拋竿水路（鍵盤 1/2/3 或 ←/→，空白鍵操作）</div>
        <div class="mg-btn-row" id="fishing-lanes" style="margin-top:0;margin-bottom:10px;">
          ${LANE_LABELS.map((lbl, idx) => `
            <button type="button" class="mg-secondary-btn" data-fish-lane="${idx}" style="font-size:12.5px;padding:7px 8px;">
              ${esc(lbl)}
            </button>
          `).join('')}
        </div>
        <button type="button" id="fishing-cta-btn" class="mg-primary-btn" style="touch-action:none;user-select:none;">
          🎣 拋竿下鉤
        </button>
      </div>
    `;

    const laneBtns = [...actionEl.querySelectorAll('[data-fish-lane]')];
    const ctaBtn = actionEl.querySelector('#fishing-cta-btn');

    const popups = [];
    const ripples = [];
    const pondMotes = createAmbientMotes(seed, 18);
    let settled = false;
    let disposed = false;
    let rafId = 0;
    let lastTs = 0;
    let lastUiPhase = '';
    let lastUiLane = -1;

    const addPopup = (text, worldX, worldY, color = '#173e72') => {
      popups.push({ text, x: worldX, y: worldY, life: 1.25, maxLife: 1.25, color });
    };

    const addRipple = (worldX, worldY, maxR = 1.25) => {
      ripples.push({ x: worldX, y: worldY, r: 0.15, maxR, life: 0.9, maxLife: 0.9 });
    };

    const syncControls = () => {
      if (disposed) return;
      const isReady = sim.phase === 'ready' && !sim.finished;
      if (lastUiLane !== sim.laneIndex || lastUiPhase !== sim.phase) {
        laneBtns.forEach((btn, idx) => {
          const active = idx === sim.laneIndex;
          btn.disabled = !isReady;
          btn.style.background = active ? '#ffe89c' : '#ffffff';
          btn.style.borderColor = active ? '#e08b1e' : '#75b9ce';
          btn.style.color = active ? '#5c3106' : '#173e72';
          btn.style.opacity = isReady ? '1' : '0.62';
        });
      }

      if (lastUiPhase !== sim.phase && ctaBtn) {
        ctaBtn.disabled = false;
        ctaBtn.style.boxShadow = '0 4px 0 #bf4566';
        ctaBtn.style.background = 'linear-gradient(135deg, #ff8d7b, #f45b79)';

        if (sim.phase === 'ready') {
          ctaBtn.textContent = '🎣 拋竿下鉤';
          ctaBtn.style.background = 'linear-gradient(135deg, #32a8c7, #1c7ba3)';
          ctaBtn.style.boxShadow = '0 4px 0 #135473';
        } else if (sim.phase === 'casting') {
          ctaBtn.textContent = '🌊 拋竿下水中…';
          ctaBtn.disabled = true;
          ctaBtn.style.background = '#9cc9d8';
          ctaBtn.style.boxShadow = 'none';
        } else if (sim.phase === 'waiting') {
          ctaBtn.textContent = '⏳ 靜待魚兒咬鉤…';
          ctaBtn.disabled = true;
          ctaBtn.style.background = '#7cb3c7';
          ctaBtn.style.boxShadow = 'none';
        } else if (sim.phase === 'biting') {
          ctaBtn.textContent = '⚡ 咬鉤！快提竿！';
          ctaBtn.style.background = 'linear-gradient(135deg, #ffb830, #f45b2a)';
          ctaBtn.style.boxShadow = '0 4px 0 #b83d14';
        } else if (sim.phase === 'reeling') {
          ctaBtn.textContent = '🧵 按住收線（放開降張力）';
          ctaBtn.style.background = 'linear-gradient(135deg, #3bbf8b, #1d8e66)';
          ctaBtn.style.boxShadow = '0 4px 0 #126145';
        } else if (sim.phase === 'caught') {
          ctaBtn.textContent = '✨ 起鉤成功！準備下一竿…';
          ctaBtn.disabled = true;
          ctaBtn.style.background = '#ffd56b';
          ctaBtn.style.boxShadow = 'none';
        } else if (sim.phase === 'line_snap') {
          ctaBtn.textContent = '💥 斷線了！整線再戰…';
          ctaBtn.disabled = true;
          ctaBtn.style.background = '#e38d7e';
          ctaBtn.style.boxShadow = 'none';
        } else {
          ctaBtn.textContent = '🏁 時間到・結算獎勵中…';
          ctaBtn.disabled = true;
          ctaBtn.style.background = '#b5c7d3';
          ctaBtn.style.boxShadow = 'none';
        }
      }

      lastUiPhase = sim.phase;
      lastUiLane = sim.laneIndex;
    };

    const handleTriggerPrimaryDown = () => {
      if (disposed || sim.finished) return;
      if (sim.phase === 'ready') {
        if (castFishingLine(sim)) {
          sfx('splash');
          setTicker('🎣 拋竿落水！留意浮標與水下魚影動態…', 'info');
        }
      } else if (sim.phase === 'biting') {
        if (hookBitingFish(sim)) {
          sfx('click');
          addPopup('提竿成功！', sim.bobberX, sim.bobberY + 0.55, '#b4480b');
          setTicker('🧵 咬穩了！按住收線、張力太高就放開回穩！', 'good');
        }
      } else if (sim.phase === 'reeling') {
        setReelingHeld(sim, true);
      }
      syncControls();
    };

    const handleTriggerPrimaryUp = () => {
      setReelingHeld(sim, false);
    };

    laneBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.fishLane);
        if (selectCastLane(sim, idx)) {
          sfx('click');
          syncControls();
        }
      });
    });

    if (ctaBtn) {
      ctaBtn.addEventListener('pointerdown', ev => {
        ev.preventDefault();
        handleTriggerPrimaryDown();
      });
      ctaBtn.addEventListener('pointerup', handleTriggerPrimaryUp);
      ctaBtn.addEventListener('pointercancel', handleTriggerPrimaryUp);
      ctaBtn.addEventListener('pointerleave', handleTriggerPrimaryUp);
    }

    const onCanvasPointerDown = ev => {
      if (disposed || sim.finished) return;
      ev.preventDefault();
      if (sim.phase === 'ready') {
        const rect = canvas.getBoundingClientRect();
        const relX = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const worldX = relX * 5.2;
        let bestIdx = 1;
        let bestD = Infinity;
        CAST_LANES.forEach((lx, i) => {
          const d = Math.abs(worldX - lx);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        });
        selectCastLane(sim, bestIdx);
        handleTriggerPrimaryDown();
      } else {
        handleTriggerPrimaryDown();
      }
    };

    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    canvas.addEventListener('pointerup', handleTriggerPrimaryUp);
    canvas.addEventListener('pointercancel', handleTriggerPrimaryUp);
    canvas.addEventListener('pointerleave', handleTriggerPrimaryUp);

    const onKeyDown = ev => {
      if (disposed || sim.finished) return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (!ev.repeat) handleTriggerPrimaryDown();
        else if (sim.phase === 'reeling') setReelingHeld(sim, true);
      } else if (sim.phase === 'ready') {
        if (ev.code === 'ArrowLeft' && selectCastLane(sim, sim.laneIndex - 1)) {
          sfx('click');
          syncControls();
        } else if (ev.code === 'ArrowRight' && selectCastLane(sim, sim.laneIndex + 1)) {
          sfx('click');
          syncControls();
        } else if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
          if (selectCastLane(sim, Number(ev.key) - 1)) {
            sfx('click');
            syncControls();
          }
        }
      }
    };

    const onKeyUp = ev => {
      if (ev.code === 'Space') {
        ev.preventDefault();
        handleTriggerPrimaryUp();
      }
    };

    const onWindowBlur = () => handleTriggerPrimaryUp();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const processEvents = events => {
      for (const ev of events) {
        if (ev.type === 'splash') {
          addRipple(ev.x, ev.y, 1.35);
          sfx('splash');
        } else if (ev.type === 'bite') {
          addRipple(sim.bobberX, POND.ySurface, 1.5);
          addPopup('⚡ 咬鉤！', sim.bobberX, POND.ySurface + 0.55, '#c94016');
          sfx('card');
          setTicker('⚡ 有魚上鉤了！快按「咬鉤！快提竿！」（空白鍵）', 'good');
        } else if (ev.type === 'miss_bite') {
          sfx('oops');
          addPopup('溜走了…', sim.bobberX, POND.ySurface + 0.4, '#6b4c35');
          setTicker('💨 差一點！下次看到浮標下沉就快提竿！', 'oops');
        } else if (ev.type === 'shield_save') {
          sfx('upgrade');
          addPopup('🛡️ 碳纖護線救援！', sim.bobberX, sim.bobberY + 0.6, '#146b8c');
          setTicker('🛡️ 碳纖護線吸收斷線危機！張力已回穩至 66！', 'good');
        } else if (ev.type === 'line_snap') {
          sfx('wrong');
          addPopup('💥 斷線！', sim.bobberX, sim.bobberY + 0.55, '#b82525');
          setTicker('💥 釣線張力過高斷裂！記得張力進紅區時放開降壓！', 'oops');
        } else if (ev.type === 'caught') {
          const caughtItem = sim.catches[sim.catches.length - 1];
          const label = caughtItem?.name || '戰利品';
          sfx(caughtItem?.points >= 20 || caughtItem?.grantsItem ? 'upgrade' : 'coin');
          addPopup(`+${ev.points} ${label}！`, POND.dockX, POND.dockY - 0.35, '#136b3e');
          setTicker(`🎉 釣起「${label}」＋${ev.points} 分！目前總分 ${ev.score} 分！`, 'good');
        }
      }
    };

    const resizeCanvas = () => {
      const rect = stageEl.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(220, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      return { w, h, dpr };
    };

    // World (-5.4..5.4, -3.7..3.9) -> Canvas pixels
    const makeProjector = (w, h) => {
      const worldXMin = -5.4;
      const worldXMax = 5.4;
      const worldYMin = -3.7;
      const worldYMax = 3.9;
      const scale = Math.min(w / (worldXMax - worldXMin), h / (worldYMax - worldYMin));
      const cx = w * 0.5;
      const cy = h * 0.5;
      const midY = (worldYMin + worldYMax) * 0.5;
      return {
        scale,
        toPxX: wx => cx + wx * scale,
        toPxY: wy => cy - (wy - midY) * scale,
      };
    };

    const drawEntity = (c, e, proj, t) => {
      const px = proj.toPxX(e.x);
      const py = proj.toPxY(e.y);
      const rPx = e.r * proj.scale;
      const bob = reducedMotion ? 0 : Math.sin(t * 5 + e.phaseOffset) * 2;
      c.save();
      c.translate(px, py + bob);
      c.scale(e.dir >= 0 ? 1 : -1, 1);
      c.lineWidth = 2;
      c.strokeStyle = '#243447';

      if (e.type === 'golden-koi' || e.type === 'azure-carp') {
        const isGold = e.type === 'golden-koi';
        const bodyFill = isGold ? '#ffba3b' : '#35a9c9';
        const finFill = isGold ? '#ff7c2b' : '#7ae1e8';
        const tailWag = reducedMotion ? 0 : Math.sin(t * 9 + e.phaseOffset) * 0.18;

        // Tail fin
        c.save();
        c.translate(-rPx * 0.72, 0);
        c.rotate(tailWag);
        c.fillStyle = finFill;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(-rPx * 0.65, -rPx * 0.52, -rPx * 0.78, -rPx * 0.28);
        c.quadraticCurveTo(-rPx * 0.45, 0, -rPx * 0.78, rPx * 0.28);
        c.quadraticCurveTo(-rPx * 0.65, rPx * 0.52, 0, 0);
        c.fill();
        c.stroke();
        c.restore();

        // Dorsal fin
        c.fillStyle = finFill;
        c.beginPath();
        c.moveTo(-rPx * 0.25, -rPx * 0.35);
        c.quadraticCurveTo(0, -rPx * 0.76, rPx * 0.3, -rPx * 0.32);
        c.closePath();
        c.fill();
        c.stroke();

        // Main body
        c.fillStyle = bodyFill;
        c.beginPath();
        c.ellipse(0, 0, rPx * 0.85, rPx * 0.44, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Belly highlight / koi markings
        c.fillStyle = isGold ? '#fff5cf' : '#e0f9ff';
        c.beginPath();
        c.ellipse(rPx * 0.08, rPx * 0.14, rPx * 0.48, rPx * 0.16, 0, 0, Math.PI * 2);
        c.fill();
        if (isGold) {
          c.fillStyle = '#eb4c2a';
          c.beginPath();
          c.arc(-rPx * 0.1, -rPx * 0.12, rPx * 0.16, 0, Math.PI * 2);
          c.fill();
        }

        // Eye
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(rPx * 0.48, -rPx * 0.08, rPx * 0.12, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#182433';
        c.beginPath();
        c.arc(rPx * 0.52, -rPx * 0.08, rPx * 0.06, 0, Math.PI * 2);
        c.fill();
      } else if (e.type === 'pond-turtle') {
        // Flippers
        c.fillStyle = '#73b868';
        c.beginPath();
        c.ellipse(rPx * 0.3, rPx * 0.38, rPx * 0.24, rPx * 0.14, 0.35, 0, Math.PI * 2);
        c.ellipse(-rPx * 0.35, rPx * 0.38, rPx * 0.22, rPx * 0.13, -0.35, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Head
        c.beginPath();
        c.arc(rPx * 0.72, -rPx * 0.05, rPx * 0.22, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#182433';
        c.beginPath();
        c.arc(rPx * 0.8, -rPx * 0.09, rPx * 0.05, 0, Math.PI * 2);
        c.fill();

        // Shell
        c.fillStyle = '#4e8a47';
        c.beginPath();
        c.arc(0, rPx * 0.12, rPx * 0.64, Math.PI, 0);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#a3cf7a';
        c.beginPath();
        c.arc(0, -rPx * 0.14, rPx * 0.22, 0, Math.PI * 2);
        c.fill();
      } else if (e.type === 'yellow-duckling') {
        // Cute campus pond rubber duckling (zero fruit motifs)
        c.fillStyle = '#ffe14d';
        c.beginPath();
        c.ellipse(-rPx * 0.06, rPx * 0.12, rPx * 0.68, rPx * 0.44, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Head
        c.beginPath();
        c.arc(rPx * 0.36, -rPx * 0.26, rPx * 0.34, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Orange bill
        c.fillStyle = '#ff8426';
        c.beginPath();
        c.ellipse(rPx * 0.72, -rPx * 0.22, rPx * 0.2, rPx * 0.1, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Wing
        c.fillStyle = '#f8c828';
        c.beginPath();
        c.ellipse(-rPx * 0.1, rPx * 0.14, rPx * 0.32, rPx * 0.18, -0.2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Eye
        c.fillStyle = '#182433';
        c.beginPath();
        c.arc(rPx * 0.45, -rPx * 0.32, rPx * 0.065, 0, Math.PI * 2);
        c.fill();
      } else if (e.type === 'eco-bottle') {
        c.rotate(0.28);
        c.fillStyle = '#bfeaf5';
        c.beginPath();
        c.roundRect(-rPx * 0.62, -rPx * 0.3, rPx * 1.15, rPx * 0.6, 5);
        c.fill();
        c.stroke();
        // Bottle neck & cap
        c.fillStyle = '#47a7c2';
        c.fillRect(rPx * 0.5, -rPx * 0.18, rPx * 0.26, rPx * 0.36);
        c.strokeRect(rPx * 0.5, -rPx * 0.18, rPx * 0.26, rPx * 0.36);
        // Eco green band
        c.fillStyle = '#5ac27d';
        c.fillRect(-rPx * 0.25, -rPx * 0.28, rPx * 0.46, rPx * 0.56);
      } else if (e.type === 'treasure-pouch') {
        // Glowing festival lucky pouch
        if (!reducedMotion) {
          c.fillStyle = 'rgba(255, 222, 92, 0.28)';
          c.beginPath();
          c.arc(0, 0, rPx * 1.05 + Math.sin(t * 6) * 3, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#e5484d';
        c.beginPath();
        c.arc(0, rPx * 0.1, rPx * 0.62, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Top tie ribbon
        c.fillStyle = '#ffd24c';
        c.fillRect(-rPx * 0.28, -rPx * 0.52, rPx * 0.56, rPx * 0.22);
        c.strokeRect(-rPx * 0.28, -rPx * 0.52, rPx * 0.56, rPx * 0.22);
        // Star emblem
        c.fillStyle = '#fff5b8';
        c.font = `900 ${Math.max(10, Math.round(rPx * 0.62))}px sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('★', 0, rPx * 0.14);
      }

      c.restore();
    };

    const drawScene = () => {
      const { w, h, dpr } = resizeCanvas();
      ctx.save();
      ctx.scale(dpr, dpr);
      const proj = makeProjector(w, h);
      const surfY = proj.toPxY(POND.ySurface);
      const botY = proj.toPxY(POND.yBottom);
      const t = sim.elapsed;

      // 1. Daxi Campus Sky & Watercolor Greenery Backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, surfY);
      skyGrad.addColorStop(0, '#cceff9');
      skyGrad.addColorStop(0.65, '#f6f3df');
      skyGrad.addColorStop(1, '#c5e8bd');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, surfY);
      drawSunbeamRays(ctx, w, surfY, { color: 'rgba(255, 245, 200, 0.25)', rays: 2 });

      // Soft distant hills & shoreline watercolor shrubs
      ctx.fillStyle = '#97cf96';
      ctx.beginPath();
      ctx.moveTo(0, surfY);
      ctx.quadraticCurveTo(w * 0.24, surfY - 46, w * 0.5, surfY - 18);
      ctx.quadraticCurveTo(w * 0.78, surfY - 52, w, surfY - 8);
      ctx.lineTo(w, surfY);
      ctx.closePath();
      ctx.fill();

      // Bank bushes framing outer edges
      for (const [bx, br, col] of [[w * 0.04, 24, '#6fb875'], [w * 0.16, 18, '#84c982'], [w * 0.84, 20, '#84c982'], [w * 0.96, 26, '#67af6e']]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx, surfY - 2, br, Math.PI, 0);
        ctx.fill();
      }

      // Traditional red campus gazebo pillars & warm eaves on banks
      const drawPillar = x => {
        ctx.fillStyle = '#c94038';
        ctx.strokeStyle = '#243447';
        ctx.lineWidth = 2;
        ctx.fillRect(x - 10, 0, 20, surfY);
        ctx.strokeRect(x - 10, 0, 20, surfY);
        ctx.fillStyle = '#f2be49';
        ctx.fillRect(x - 13, 8, 26, 8);
        ctx.strokeRect(x - 13, 8, 26, 8);
      };
      drawPillar(w * 0.11);
      drawPillar(w * 0.89);

      // 2. Underwater Split-Water Eco-Pond
      const waterGrad = ctx.createLinearGradient(0, surfY, 0, h);
      waterGrad.addColorStop(0, '#62cfe3');
      waterGrad.addColorStop(0.45, '#2b8cad');
      waterGrad.addColorStop(1, '#144e6e');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, surfY, w, h - surfY);
      drawSoftStageVignette(ctx, w, h, 'rgba(10, 42, 66, 0.22)');
      ctx.save();
      ctx.translate(0, surfY);
      drawAmbientMotes(ctx, pondMotes, w, h - surfY, t, reducedMotion, '215, 252, 255');
      ctx.restore();
      drawWatercolorPaperOverlay(ctx, w, h, 0.06);

      // Turquoise underwater light rays
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const rx = w * (0.18 + i * 0.22) + (reducedMotion ? 0 : Math.sin(t * 0.8 + i) * 14);
        const rayGrad = ctx.createLinearGradient(rx, surfY, rx + 35, h);
        rayGrad.addColorStop(0, 'rgba(195, 252, 255, 0.24)');
        rayGrad.addColorStop(1, 'rgba(195, 252, 255, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rx - 18, surfY);
        ctx.lineTo(rx + 22, surfY);
        ctx.lineTo(rx + 78, h);
        ctx.lineTo(rx - 4, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Pond bed sand & pebbles & swaying reeds
      ctx.fillStyle = '#4e7b6a';
      ctx.fillRect(0, botY + 12, w, h - (botY + 12));
      ctx.strokeStyle = '#336b58';
      ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const wx = w * (0.08 + i * 0.105);
        const sway = reducedMotion ? 0 : Math.sin(t * 2 + i) * 8;
        ctx.beginPath();
        ctx.moveTo(wx, h);
        ctx.quadraticCurveTo(wx + sway, h - 28, wx + sway * 1.4, h - 52 - (i % 3) * 12);
        ctx.stroke();
      }

      // 3. Wooden Dock at top-center
      const dockX = proj.toPxX(POND.dockX);
      const dockY = proj.toPxY(POND.dockY);
      ctx.fillStyle = '#a86a3a';
      ctx.strokeStyle = '#243447';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(dockX - 56, dockY - 8, 112, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7d4b26';
      ctx.fillRect(dockX - 38, dockY + 14, 10, surfY - (dockY + 14) + 8);
      ctx.fillRect(dockX + 28, dockY + 14, 10, surfY - (dockY + 14) + 8);

      // 4. Water surface ink line & lily pads + pink lotus flowers
      ctx.strokeStyle = '#e7fbff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const wy = surfY + (reducedMotion ? 0 : Math.sin(x * 0.04 + t * 3) * 2.2);
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      const drawLilyLotus = (wx, hasLotus) => {
        const lx = proj.toPxX(wx);
        ctx.save();
        ctx.translate(lx, surfY + 2);
        ctx.fillStyle = '#5eb054';
        ctx.strokeStyle = '#243447';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 7, 0, 0.25, Math.PI * 1.9);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (hasLotus) {
          ctx.fillStyle = '#ff9ec2';
          ctx.beginPath();
          ctx.arc(-4, -5, 6, 0, Math.PI * 2);
          ctx.arc(4, -5, 6, 0, Math.PI * 2);
          ctx.arc(0, -8, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      };
      drawLilyLotus(-3.65, true);
      drawLilyLotus(-1.25, false);
      drawLilyLotus(1.35, true);
      drawLilyLotus(3.75, false);

      // Lane target rings when ready
      if (sim.phase === 'ready') {
        CAST_LANES.forEach((lx, idx) => {
          const px = proj.toPxX(lx);
          const selected = idx === sim.laneIndex;
          ctx.save();
          ctx.strokeStyle = selected ? '#ffe159' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = selected ? 3 : 1.5;
          ctx.setLineDash(selected ? [] : [5, 5]);
          ctx.beginPath();
          ctx.ellipse(px, surfY + 4, 22, 8, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
      }

      // 5. Swimming entities
      for (const e of sim.entities) {
        if (e.caught && e.id !== sim.hookedEntityId) continue;
        drawEntity(ctx, e, proj, t);
      }

      // 6. Water ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const rx = proj.toPxX(rp.x);
        const ry = proj.toPxY(rp.y);
        const alpha = Math.max(0, rp.life / rp.maxLife);
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rp.r * proj.scale, rp.r * proj.scale * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 7. Bamboo rod + Fishing line + Hero bobber & hook
      const rodBaseX = dockX + 18;
      const rodBaseY = dockY - 4;
      const flex = sim.phase === 'reeling' ? (sim.tension / 100) * 26 : 4;
      const rodTipX = dockX + 2;
      const rodTipY = dockY - 44 + flex;

      ctx.strokeStyle = '#734f24';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rodBaseX, rodBaseY);
      ctx.quadraticCurveTo(dockX + 10, dockY - 34, rodTipX, rodTipY);
      ctx.stroke();

      const bobPx = proj.toPxX(sim.bobberX);
      const bobPy = proj.toPxY(sim.bobberY);
      const hookPx = proj.toPxX(sim.hookX);
      const hookPy = proj.toPxY(sim.hookY);

      if (sim.phase !== 'ready') {
        // Line from rod tip to bobber and down to hook
        ctx.save();
        ctx.strokeStyle = sim.shielded && !sim.shieldSaved ? '#4ee2ff' : '#fffdf0';
        ctx.lineWidth = sim.shielded && !sim.shieldSaved ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.moveTo(rodTipX, rodTipY);
        ctx.lineTo(bobPx, bobPy);
        ctx.lineTo(hookPx, hookPy);
        ctx.stroke();
        ctx.restore();

        // Hook
        ctx.strokeStyle = '#243447';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hookPx, hookPy, 5, 0, Math.PI);
        ctx.stroke();
      }

      // Hero-colored bobber
      ctx.save();
      ctx.translate(bobPx, bobPy);
      ctx.fillStyle = hero.color || '#f47935';
      ctx.strokeStyle = '#243447';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hero.accent || '#fff4df';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
      if (sim.phase === 'biting') {
        const ring = 12 + (1 - sim.biteTimer / BITE_WINDOW_S) * 14;
        ctx.strokeStyle = '#ff5722';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, ring, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 8. Canvas HUD: Timer + Score + Tension Meter + Reel Progress
      const remTime = Math.max(0, ROUND_DURATION - sim.elapsed);
      const overtime = sim.elapsed >= ROUND_DURATION && !sim.finished;
      ctx.fillStyle = 'rgba(18, 48, 82, 0.82)';
      ctx.beginPath();
      ctx.roundRect(12, 10, 178, 48, 12);
      ctx.fill();
      ctx.fillStyle = overtime ? '#ffd166' : '#ffffff';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(overtime ? '⏱ 延長收線決勝！' : `⏱ 剩餘 ${remTime.toFixed(1)} 秒`, 22, 30);
      ctx.fillStyle = '#ffe169';
      ctx.fillText(`🏆 總分 ${sim.score} 分（${sim.catches.length} 尾）`, 22, 48);

      // Tension meter bar during reeling (or faint preview)
      const barW = Math.min(250, w * 0.44);
      const barX = w - barW - 14;
      const barY = 12;
      ctx.fillStyle = 'rgba(18, 48, 82, 0.85)';
      ctx.beginPath();
      ctx.roundRect(barX - 10, barY - 4, barW + 20, sim.phase === 'reeling' ? 68 : 42, 12);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11.5px sans-serif';
      ctx.fillText(
        sim.shielded && !sim.shieldSaved ? '張力計（🛡️ 碳纖救線待命）' : '釣線張力（安全 / 甜蜜金區 / 危險紅區）',
        barX,
        barY + 11,
      );

      const meterY = barY + 18;
      const meterH = 14;
      // 3 zones: [0..30] safe teal, [30..75] sweet gold, [75..100] danger red
      const wSafe = barW * (TENSION.sweetLow / 100);
      const wSweet = barW * ((TENSION.sweetHigh - TENSION.sweetLow) / 100);
      const wDanger = barW - wSafe - wSweet;
      ctx.fillStyle = '#48b8d0';
      ctx.fillRect(barX, meterY, wSafe, meterH);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(barX + wSafe, meterY, wSweet, meterH);
      ctx.fillStyle = '#ef476f';
      ctx.fillRect(barX + wSafe + wSweet, meterY, wDanger, meterH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(barX, meterY, barW, meterH);

      // Tension pointer needle
      const tRatio = Math.max(0, Math.min(1, sim.tension / 100));
      const needleX = barX + barW * tRatio;
      ctx.fillStyle = '#142438';
      ctx.fillRect(needleX - 3, meterY - 3, 6, meterH + 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(needleX - 1.5, meterY - 2, 3, meterH + 4);

      if (sim.phase === 'reeling') {
        const progY = meterY + 22;
        ctx.fillStyle = '#b9eef7';
        ctx.font = '800 11px sans-serif';
        const inSweet = sim.tension >= TENSION.sweetLow && sim.tension <= TENSION.sweetHigh;
        const burstTag = sim.fishState === 'bursting' ? '🔥 魚兒暴衝中' : '🐟 穩定收線';
        ctx.fillText(`${burstTag}${inSweet ? '・✨ 1.35× 甜區加速' : ''}`, barX, progY);

        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(barX, progY + 5, barW, 9);
        ctx.fillStyle = '#52e09b';
        ctx.fillRect(barX, progY + 5, barW * (sim.reelProgress / REEL_TARGET), 9);
      }

      // 9. Floating popups
      for (const p of popups) {
        const px = proj.toPxX(p.x);
        const py = proj.toPxY(p.y) - (1 - p.life / p.maxLife) * 28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, px, py);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, py);
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = ts => {
      if (disposed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const events = stepFishingSimulation(sim, dt);
      processEvents(events);

      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.life -= dt;
        rp.r += (rp.maxR - 0.15) * (dt / rp.maxLife);
        if (rp.life <= 0) ripples.splice(i, 1);
      }

      syncControls();
      drawScene();

      if (sim.finished) {
        rafId = 0;
        if (!settled) {
          settled = true;
          finish(computeFishingReward(sim));
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    syncControls();
    drawScene();
    setTicker('選擇水路後點擊「拋竿下鉤」，為大溪生態池展開一場歡樂釣魚賽！', 'info');
    rafId = window.requestAnimationFrame(tick);

    return {
      onShieldChange(active) {
        sim.shielded = Boolean(active);
      },
      fastSolve() {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (settled) return computeFishingReward(sim);
        settled = true;
        const reward = fastResolveFishing(sim);
        syncControls();
        drawScene();
        return reward;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
        canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        canvas.removeEventListener('pointerup', handleTriggerPrimaryUp);
        canvas.removeEventListener('pointercancel', handleTriggerPrimaryUp);
        canvas.removeEventListener('pointerleave', handleTriggerPrimaryUp);
        stageEl.innerHTML = '';
      },
    };
  },
};
