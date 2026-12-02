import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';

const base = process.env.QA_URL || 'http://127.0.0.1:4190/';
const out = process.env.QA_OUT || 'daxi-character-monopoly/qa/minigames-preview';
await fs.mkdir(out, { recursive: true });

const GAME_IDS = ['b05', 'k08', 'b23', 'b08', 'b20', 'b21'];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const summary = [];

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base, { waitUntil: 'networkidle' });

    for (const gameId of GAME_IDS) {
      const result = await page.evaluate(async id => {
        document.querySelector('#modal')?.close();
        window.__mgQaHost?.dispose?.();
        const { mountBoothMinigame } = await import('/src/minigames/host.js');
        const { getMinigameAdapter } = await import('/src/minigames/registry.js');
        const { HEROES } = await import('/src/characters.js');
        const adapter = getMinigameAdapter(id);
        if (!adapter) throw new Error(`Missing adapter: ${id}`);

        let collectedPayload = null;
        const host = mountBoothMinigame({
          adapter,
          playerName: '測試探險家',
          hero: HEROES[0],
          question: {
            id: `qa-${id}`,
            title: '校園品德測試',
            action: '在園遊會排隊體驗攤位時，最友善的做法是？',
            options: [
              { text: '依序排隊並向服務同學道謝', good: true, feedback: '有禮貌又體貼，獲得防護加成！' },
              { text: '插隊搶在最前面', good: false, feedback: '大家輪流排隊才好玩喔！' },
            ],
          },
          hasBoardShield: false,
          hasUmbrellaItem: false,
          seed: 4242,
          reducedMotion: false,
          onComplete: payload => {
            collectedPayload = payload;
          },
        });
        window.__mgQaHost = host;
        window.__mgQaCollected = () => collectedPayload;
        return {
          title: adapter.title,
          appInert: Boolean(document.getElementById('app')?.inert),
        };
      }, gameId);

      // Step 1: Answer warmup question right -> unlock shield -> start gameplay
      await page.waitForSelector('#minigame-host [data-mg-q="0"]', { timeout: 5000 });
      await page.click('#minigame-host [data-mg-q="0"]');
      await page.waitForSelector('#mg-start-btn', { timeout: 5000 });
      await page.click('#mg-start-btn');
      await page.waitForTimeout(850);

      // Step 2: Capture active playing state screenshot on real canvas
      const stageStats = await page.evaluate(() => {
        const cv = document.querySelector('#minigame-host canvas');
        const style = cv ? getComputedStyle(cv) : null;
        const rect = cv ? cv.getBoundingClientRect() : null;
        return {
          hasCanvas: Boolean(cv),
          canvasW: rect?.width || 0,
          canvasH: rect?.height || 0,
          touchAction: style?.touchAction || null,
          overflow: document.documentElement.scrollWidth > innerWidth,
          shieldActive: document.querySelector('#mg-shield-pill')?.classList.contains('is-active') || false,
        };
      });

      await page.screenshot({ path: `${out}/${gameId}-${viewport.width}x${viewport.height}.png` });

      // Step 3: Trigger deterministic fastSolve & verify collect flow clears host cleanly
      const settledText = await page.evaluate(() => {
        window.__mgQaHost.fastSolve();
        return document.querySelector('.mg-prize-text')?.textContent || '';
      });
      await page.waitForSelector('#mg-collect-btn', { timeout: 5000 });
      await page.click('#mg-collect-btn');

      const cleanupCheck = await page.evaluate(() => {
        const payload = window.__mgQaCollected?.();
        window.__mgQaHost?.dispose?.();
        window.__mgQaHost = null;
        return {
          collectedCoins: payload?.coins ?? null,
          hostRemoved: !document.getElementById('minigame-host'),
          appInertRestored: !document.getElementById('app')?.inert,
        };
      });

      summary.push({
        gameId,
        viewport: `${viewport.width}x${viewport.height}`,
        title: result.title,
        appInertDuringPlay: result.appInert,
        ...stageStats,
        settledText,
        ...cleanupCheck,
        errors: [...errors],
      });
    }

    await page.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(summary, null, 2));
if (summary.some(r => r.errors.length > 0 || r.overflow || !r.hasCanvas || r.canvasW < 100 || r.canvasH < 100 || !r.hostRemoved || !r.appInertRestored)) {
  process.exitCode = 1;
}
