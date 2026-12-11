import test from 'node:test';
import assert from 'node:assert/strict';

function installMemoryStorage() {
  const map = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
  return () => {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  };
}

test('guest daily blitz persists completion in localStorage, blocks same-day replay, and unlocks next Taipei day', async (t) => {
  const restoreStorage = installMemoryStorage();
  t.after(restoreStorage);

  const client = await import('../src/online-client.js');
  await client.signOut();

  t.mock.timers.enable({
    apis: ['Date'],
    now: new Date('2026-12-11T10:00:00+08:00').getTime(),
  });

  assert.equal(client.hasCompletedTodayBlitz(), false);
  const day1Before = await client.getTodayBlitz();
  assert.equal(day1Before.dateKey, '2026-12-11');
  assert.equal(day1Before.canPlay, true);
  assert.equal(day1Before.completedRun, null);
  assert.equal(day1Before.questions.length, 3);

  const res = await client.submitDailyBlitz({
    questionIds: day1Before.questions.map(q => q.id),
    firstTryCount: 3,
    totalElapsedMs: 12000,
  });
  assert.equal(res.guest, true);
  assert.equal(res.dateKey, '2026-12-11');
  assert.equal(res.coinsAwarded, 75);
  assert.equal(res.pointsAwarded, 120);

  assert.equal(client.hasCompletedTodayBlitz(), true);
  const day1After = await client.getTodayBlitz();
  assert.equal(day1After.canPlay, false);
  assert.ok(day1After.completedRun);
  assert.equal(day1After.completedRun.firstTryCorrect, 3);
  assert.equal(day1After.completedRun.pointsAwarded, 120);

  await assert.rejects(
    () => client.submitDailyBlitz({
      questionIds: day1Before.questions.map(q => q.id),
      firstTryCount: 3,
      totalElapsedMs: 10000,
    }),
    /今天已經完成每日 3 題快閃打卡/
  );

  // Advance clock across Taipei midnight to 2026-12-12
  t.mock.timers.setTime(new Date('2026-12-12T00:05:00+08:00').getTime());
  assert.equal(client.hasCompletedTodayBlitz(), false);
  const day2Before = await client.getTodayBlitz();
  assert.equal(day2Before.dateKey, '2026-12-12');
  assert.equal(day2Before.canPlay, true);
  assert.equal(day2Before.completedRun, null);

  const res2 = await client.submitDailyBlitz({
    questionIds: day2Before.questions.map(q => q.id),
    firstTryCount: 2,
    totalElapsedMs: 15000,
  });
  assert.equal(res2.dateKey, '2026-12-12');
  assert.equal(client.hasCompletedTodayBlitz(), true);
});

test('validateClassPinInput reports empty fields cleanly and local PIN auth hashes PIN without plaintext storage', async (t) => {
  const restoreStorage = installMemoryStorage();
  t.after(restoreStorage);

  const client = await import('../src/online-client.js');
  await client.signOut();

  const emptyCheck = client.validateClassPinInput({ classCode: '', seatNo: '', pin: '', nickname: '' });
  assert.equal(emptyCheck.ok, false);
  assert.ok(emptyCheck.fields.classCode);
  assert.ok(emptyCheck.fields.seatNo);
  assert.ok(emptyCheck.fields.pin);
  assert.ok(emptyCheck.fields.nickname);
  assert.match(emptyCheck.message, /班級、座號、4 碼 PIN、排行榜暱稱/);

  const prof = await client.signInWithClassPin({
    classCode: '803',
    seatNo: 12,
    pin: '2468',
    nickname: '溪羽神算',
    heroId: 'basketball-ace',
  });
  assert.equal(prof.classCode, '803');
  assert.equal(prof.pin, undefined);

  const rawStoreText = globalThis.localStorage.getItem('daxi-online-v1') || '';
  assert.equal(rawStoreText.includes('"2468"'), false);
  const parsed = JSON.parse(rawStoreText);
  const savedAccount = parsed.accounts[prof.userId];
  assert.equal(savedAccount.pin, undefined);
  assert.equal(typeof savedAccount.pinHash, 'string');
  assert.ok(savedAccount.pinHash.length >= 10);

  await client.signOut();
  await assert.rejects(
    () => client.signInWithClassPin({
      classCode: '803',
      seatNo: 12,
      pin: '9999',
      nickname: '溪羽神算',
    }),
    /PIN 碼不相符/
  );

  const reAuth = await client.signInWithClassPin({
    classCode: '803',
    seatNo: 12,
    pin: '2468',
    nickname: '溪羽神算',
  });
  assert.equal(reAuth.userId, prof.userId);
});
