// 隔離的模擬 Supabase：走真正首頁按鈕，不讀寫正式資料庫或帳號。
import { chromium, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {calculateTankShot} from '../src/duel/tank.js';
const selectedMode=process.env.QA_MODE||'duel';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const env = readFileSync('.env.local', 'utf8');
const service = new URL(env.match(/^VITE_SUPABASE_URL=["']?([^\s"']+)/m)[1]);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const host = { id: '11111111-1111-4111-8111-111111111111', name: '測試甲', hero: 'basketball-ace' };
const guest = { id: '22222222-2222-4222-8222-222222222222', name: '測試乙', hero: 'track-sprinter' };
const initialCreates = Number(process.env.QA_MATCH_START || 0);
let match, failNext = false, creates = initialCreates;
const fresh = () => ({ ok: true, id: `test-match-${creates}`, kind: 'practice', code: 'ABC123', status: 'waiting', challenger: host,
  opponent: null, health: [50, 50], scores: [0, 0], eligible: [], questionIndex: 0, question: null, eventSeq: 0 });
const question = { prompt: '7 × 8 = ?', choices: ['54', '55', '56', '57'] };
const errors = [];
async function player(person, viewport) {
  const context = await browser.newContext({ viewport });
  const user = { id: person.id, aud: 'authenticated', role: 'authenticated', email: 'synthetic@example.invalid', user_metadata: {} };
  const jwt = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: person.id, exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url')}.synthetic`;
  await context.addInitScript(({ key, session }) => {
    localStorage.setItem(key, JSON.stringify(session));
    localStorage.setItem('daxi-settings', JSON.stringify({ muted: true, reduced: true }));
  }, { key: `sb-${service.hostname.split('.')[0]}-auth-token`, session: { access_token: jwt, refresh_token: 'synthetic', token_type: 'bearer', expires_at: Math.floor(Date.now()/1000)+3600, expires_in: 3600, user } });
  await context.route(`${service.origin}/**`, async route => {
    const url = new URL(route.request().url());
    let body = [];
    if (url.pathname.includes('/auth/v1/user')) body = user;
    else if (url.pathname.includes('/auth/v1/settings')) body = { external: { email: true } };
    else if (url.pathname.includes('/rest/v1/public_profiles')) body = { user_id: person.id, class_code: '999', nickname: person.name, hero_id: person.hero };
    else if (url.pathname.includes('/rest/v1/rpc/')) {
      const rpc = url.pathname.split('/').pop();
      if (rpc === 'duel_create_practice_mode') { creates++; match = {...fresh(),gameMode:route.request().postDataJSON().p_game_mode}; body = { ok: true, id: match.id }; }
      else if (rpc === 'duel_get_state') {
        if (failNext) { failNext = false; return route.fulfill({ status: 500, json: { message: '模擬暫時無法連線' } }); }
        body = match;
      }
      else if (rpc === 'duel_join_practice') { match = { ...match, opponent: guest, status: 'playing', question, eligible: [host.id, guest.id] }; body = { ok: true, id: match.id }; }
      else if (rpc === 'duel_tank_fire') {
        const args=route.request().postDataJSON();const shot=calculateTankShot(args.p_angle,args.p_power,match.questionIndex);
        const q=match.questionIndex+1;
        match={...match,pendingShot:null,eligible:[host.id,guest.id],questionIndex:q,eventSeq:match.eventSeq+1,scores:[q,0],health:[50,50-q*10],status:q===5?'ended':'playing',winner:q===5?host.id:null,lastEvent:{...shot,kind:'shot',correct:shot.hit,player:host.id,seq:match.eventSeq+1}};
        body=match;
      }
      else if (rpc === 'duel_answer' && match.gameMode==='tank') {
        match={...match,pendingShot:{player:host.id},eligible:[],eventSeq:match.eventSeq+1,lastEvent:{kind:'aim',correct:true,player:host.id,seq:match.eventSeq+1}};body=match;
      }
      else if (rpc === 'duel_answer') {
        const seq = match.eventSeq + 1;
        match = { ...match, eventSeq: seq, questionIndex: seq, scores: [seq, 0], health: [50, 50-seq*10],
          status: seq === 5 ? 'ended' : 'playing', winner: seq === 5 ? host.id : null,
          lastEvent: { seq, player: host.id, correct: true } };
        body = match;
      }
      else if (rpc === 'duel_cancel') { match = { ...match, status: 'cancelled' }; body = { ok: true }; }
      else body = { ok: true };
    }
    await route.fulfill({ status: 200, json: body });
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  return page;
}
try {
  const a = await player(host, { width: 390, height: 844 });
  const b = await player(guest, { width: 1280, height: 800 });
  await expect(a.locator(`#practice-${selectedMode}-create`)).toHaveText('建立對戰房');
  await a.locator(`#practice-${selectedMode}-create`).click();
  await expect(a.locator('.duel-waiting')).toContainText('ABC123');
  await expect(a.locator('.duel-empty-seat, .mini-empty')).toBeVisible();
  await expect(a.locator('#modal')).not.toBeVisible();
  await b.locator(`#practice-${selectedMode==='duel'?'tank':'duel'}-join`).click();
  await b.locator('#duel-practice-code').fill('ABC123');
  await b.locator('#duel-practice-join').click();
  await expect(a.locator('.duel-question')).toBeVisible();
  await expect(b.locator('.duel-question')).toBeVisible();
  await expect(a.locator('.duel-overlay')).toHaveAttribute('data-game-mode',selectedMode);
  const sharedMode = await a.locator('.duel-overlay').getAttribute('data-game-mode');
  if(selectedMode!=='duel'){
    await expect(a.locator('.mini-fx-host')).toHaveAttribute('data-ready','true',{timeout:15000});
    await expect(b.locator('.mini-fx-host')).toHaveAttribute('data-ready','true',{timeout:15000});
    await a.evaluate(()=>window.qaCanvas=document.querySelector('.mini-fx-host canvas'));
  }
  await expect(b.locator('.duel-overlay')).toHaveAttribute('data-game-mode', sharedMode);
  for (let i=1; i<=5; i++) {
    await a.locator('.duel-choices button').filter({ hasText: /^56$/ }).click();
    if(selectedMode==='tank'){
      await expect(a.locator('#tank-fire')).toBeVisible();
      await expect(b.locator('#tank-fire')).toHaveCount(0);
      await a.locator('#tank-power').fill(String(Math.round(Math.sqrt((240+((i-1)%3)*30)*9.8))));
      if(i===1){await a.waitForTimeout(850);await expect(a.locator('#tank-power')).toHaveValue(String(Math.round(Math.sqrt(240*9.8))));}
      await a.locator('#tank-fire').click();
    }
    if (i<5) await expect(a.locator('.duel-question>span')).toHaveText(`第 ${i+1}／5 題`);
  }
  await expect(a.locator('.duel-result h2')).toHaveText('你贏了！');
  await expect(b.locator('.duel-result h2')).toContainText('對手勝出');
  if(selectedMode!=='duel'){
    expect(await a.evaluate(()=>window.qaCanvas===document.querySelector('.mini-fx-host canvas'))).toBe(true);
    await expect(a.locator('.mini-fx-host canvas')).toHaveCount(1);
  }
  await a.locator('#duel-done').click();
  await expect(a.locator('.mini-fx-host canvas')).toHaveCount(0);
  await b.locator('#duel-done').click();
  await a.locator(`#practice-${selectedMode}-create`).click();
  await expect(a.locator('.duel-waiting')).toBeVisible();
  await a.locator('#duel-leave').click();
  await expect(a.locator(`#practice-${selectedMode}-create`)).toBeVisible();
  failNext = true;
  await a.locator(`#practice-${selectedMode}-create`).click();
  await expect(a.locator(`#practice-${selectedMode}-create`)).toBeVisible();
  await expect(a.locator('.duel-overlay')).toHaveCount(0);
  await a.locator(`#practice-${selectedMode}-create`).click();
  await expect(a.locator('.duel-waiting')).toContainText('ABC123');
  await a.locator('#duel-leave').click();
  expect(creates).toBe(initialCreates+4);
  expect(errors).toEqual([]);
  console.log(JSON.stringify({ status: 'passed', mockedService: true, mode: sharedMode, creates, rounds: 5, pageErrors: errors.length }));
} finally { await browser.close(); }
