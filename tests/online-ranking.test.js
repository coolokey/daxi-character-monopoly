import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTION_BANK } from '../src/room-questions.js';
import {
  MIN_READ_MS,
  DAILY_BOARD_PTS_CAP,
  BLITZ_MAX_PTS,
  getTaipeiDateKey,
  getTaipeiWeekKey,
  getNextMondayCountdown,
  validateClassCode,
  validateSeatNo,
  validatePin,
  validateNickname,
  buildClassPinCredentials,
  pickDailyBlitzQuestions,
  advanceStreak,
  evaluateBlitzRun,
  clampDailyBoardPoints,
  TEST_LEADERBOARD_CLASS_CODES,
  isTestLeaderboardEntry,
  assignCompetitionRanks,
  computeClassHonorBoard,
  computeWeeklyLeague,
  computeHelperBoard,
  computeExplorerBoard,
} from '../src/online-logic.js';
import {
  initOnline,
  signInWithClassPin,
  getProfile,
  getTodayBlitz,
  getGuestBlitzSummary,
  recordBoardActivity,
  submitDailyBlitz,
} from '../src/online-client.js';

test('Taipei date, Monday-start week key, and countdown stay consistent across boundaries', () => {
  // 2026-11-29T18:00:00+08:00 is Sunday night in Taipei
  const sunNight = new Date('2026-11-29T18:00:00+08:00');
  assert.equal(getTaipeiDateKey(sunNight), '2026-11-29');
  assert.equal(getTaipeiWeekKey(sunNight), '2026-W48');

  const monMidnight = new Date('2026-11-30T00:05:00+08:00');
  assert.equal(getTaipeiDateKey(monMidnight), '2026-11-30');
  assert.equal(getTaipeiWeekKey(monMidnight), '2026-W49');

  const cd = getNextMondayCountdown(sunNight);
  assert.equal(cd.days, 0);
  assert.equal(cd.hours, 6);
  assert.equal(cd.minutes, 0);
  assert.ok(cd.label.includes('週一 00:00'));
});

test('validators and class-PIN credential builder enforce safe ranges and zero PII email format', () => {
  assert.equal(validateClassCode('803'), '803');
  assert.equal(validateClassCode('601'), null);
  assert.equal(validateSeatNo('12'), 12);
  assert.equal(validateSeatNo('0'), null);
  assert.equal(validateSeatNo('46'), null);
  assert.equal(validatePin('2468'), '2468');
  assert.equal(validatePin('12a4'), null);
  assert.equal(validateNickname('  <溪羽神算> '), '溪羽神算');

  const creds = buildClassPinCredentials('803', 5, '2468');
  assert.equal(creds.email, 'c803s05@daxi-pin.app');
  assert.equal(creds.password, 'daxi-pin-v1:803:05:2468');
  assert.throws(() => buildClassPinCredentials('501', 5, '2468'));
});

test('pickDailyBlitzQuestions deterministically picks 3 distinct choice questions per date', () => {
  const dayA1 = pickDailyBlitzQuestions('2026-11-29', QUESTION_BANK);
  const dayA2 = pickDailyBlitzQuestions('2026-11-29', QUESTION_BANK);
  const dayB = pickDailyBlitzQuestions('2026-11-30', QUESTION_BANK);

  assert.equal(dayA1.length, 3);
  assert.deepEqual(dayA1.map(q => q.id), dayA2.map(q => q.id));
  assert.equal(new Set(dayA1.map(q => q.id)).size, 3);
  assert.notDeepEqual(dayA1.map(q => q.id), dayB.map(q => q.id));
  assert.ok(dayA1.every(q => q.kind === 'choice'));
});

test('advanceStreak supports daily increment, idempotency, and once-per-week umbrella freeze', () => {
  const s1 = advanceStreak({ streakDays: 0, lastBlitzDate: null, freezeUsedWeek: null }, '2026-11-27', '2026-W48');
  assert.equal(s1.streakDays, 1);
  assert.equal(s1.usedFreeze, false);

  // Same day does not double count
  const sameDay = advanceStreak(s1, '2026-11-27', '2026-W48');
  assert.equal(sameDay.alreadyDone, true);
  assert.equal(sameDay.streakDays, 1);

  // Consecutive day increments normally
  const s2 = advanceStreak(s1, '2026-11-28', '2026-W48');
  assert.equal(s2.streakDays, 2);

  // Missed 1 day (2026-11-29 skipped -> 2026-11-30) triggers weekly umbrella freeze!
  const s3 = advanceStreak(s2, '2026-11-30', '2026-W49');
  assert.equal(s3.streakDays, 3);
  assert.equal(s3.usedFreeze, true);
  assert.equal(s3.freezeUsedWeek, '2026-W49');

  // Skipping another day in the SAME week resets streak to 1
  const sReset = advanceStreak(s3, '2026-12-02', '2026-W49');
  assert.equal(sReset.streakDays, 1);
  assert.equal(sReset.usedFreeze, false);
});

test('evaluateBlitzRun and clampDailyBoardPoints enforce anti-grind daily caps', () => {
  const maxBlitz = evaluateBlitzRun({ firstTryCount: 3, totalElapsedMs: 9000 });
  assert.equal(maxBlitz.points, BLITZ_MAX_PTS);
  assert.equal(maxBlitz.points, 120);
  assert.equal(maxBlitz.coins, 75);

  const partial = evaluateBlitzRun({ firstTryCount: 1, totalElapsedMs: 100 });
  assert.equal(partial.points, 100);
  assert.equal(partial.totalElapsedMs, 3 * MIN_READ_MS);

  const c1 = clampDailyBoardPoints({ dailyBoardDate: null, dailyBoardPoints: 0 }, '2026-11-29', 150);
  assert.equal(c1.granted, 150);
  assert.equal(c1.capped, false);

  const c2 = clampDailyBoardPoints(c1, '2026-11-29', 80);
  assert.equal(c2.granted, 50);
  assert.equal(c2.dailyBoardPoints, DAILY_BOARD_PTS_CAP);
  assert.equal(c2.capped, true);
});

test('leaderboard aggregators rank class honor fairly alongside league, helper, and explorer boards', () => {
  const entries = [
    { userId: 'u1', classCode: '803', nickname: '小甲', heroId: 'basketball-ace', weeklyPoints: 200, helperPoints: 12, uniqueCorrectCount: 50, unlockedLandmarks: ['wishing-well', 'balloon'], leagueGroup: 1, streakDays: 3 },
    { userId: 'u2', classCode: '803', nickname: '小乙', heroId: 'kendo-captain', weeklyPoints: 180, helperPoints: 5, uniqueCorrectCount: 40, unlockedLandmarks: ['wishing-well', 'star-dome'], leagueGroup: 1, streakDays: 2 },
    { userId: 'u3', classCode: '705', nickname: '孤勇者', heroId: 'science-maker', weeklyPoints: 250, helperPoints: 20, uniqueCorrectCount: 70, unlockedLandmarks: ['star-dome'], leagueGroup: 1, streakDays: 5 },
  ];

  // 803: avg=190, active=2 (+30), unique landmarks=3 (+60) => 280
  // 705: avg=250, active=1 (+15), unique landmarks=1 (+20) => 285
  const clsBoard = computeClassHonorBoard(entries, '803');
  assert.equal(clsBoard.length, 2);
  assert.equal(clsBoard[0].classCode, '705');
  assert.equal(clsBoard[0].honorScore, 285);
  assert.equal(clsBoard[1].classCode, '803');
  assert.equal(clsBoard[1].honorScore, 280);
  assert.equal(clsBoard[1].isMyClass, true);

  const league = computeWeeklyLeague(entries, 'u1');
  assert.equal(league[0].userId, 'u3');
  assert.equal(league[1].isMe, true);

  const helpers = computeHelperBoard(entries, 'u1');
  assert.equal(helpers[0].userId, 'u3');
  assert.equal(helpers[1].userId, 'u1');

  const explorers = computeExplorerBoard(entries, 208, 'u2');
  assert.equal(explorers[0].userId, 'u3');
  assert.equal(explorers[2].coveragePct, Math.round((40 / 208) * 100));
  assert.equal(explorers[2].isMe, true);
});

test('leaderboards exclude test accounts and 0-score entries while assigning tied competition ranks', () => {
  assert.equal(TEST_LEADERBOARD_CLASS_CODES.has('888'), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '888', nickname: '普通學生' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '998', nickname: '正常人' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '801', nickname: '測試玩家A' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '803', nickname: '溪羽驗證' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '803', nickname: '戲中神算' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '805', nickname: '⋯' }), true);
  assert.equal(isTestLeaderboardEntry({ classCode: '803', nickname: '小甲' }), false);

  const ranked = assignCompetitionRanks(
    [{ id: 'a', weeklyPoints: 200 }, { id: 'b', weeklyPoints: 200 }, { id: 'c', weeklyPoints: 150 }],
    row => row.weeklyPoints
  );
  assert.deepEqual(ranked.map(r => r.rank), [1, 1, 3]);

  const entries = [
    { userId: 't1', classCode: '888', nickname: '戲中神算', weeklyPoints: 999, helperPoints: 99, uniqueCorrectCount: 50, unlockedLandmarks: ['star-dome'], leagueGroup: 1 },
    { userId: 't2', classCode: '801', nickname: '測試玩家A', weeklyPoints: 500, helperPoints: 50, uniqueCorrectCount: 30, leagueGroup: 1 },
    { userId: 't3', classCode: '805', nickname: '⋯', weeklyPoints: 400, leagueGroup: 1 },
    { userId: 'z1', classCode: '702', nickname: '零分新生', weeklyPoints: 0, helperPoints: 0, uniqueCorrectCount: 0, leagueGroup: 1 },
    { userId: 'u1', classCode: '803', nickname: '阿明', weeklyPoints: 200, helperPoints: 10, uniqueCorrectCount: 15, unlockedLandmarks: ['wishing-well'], leagueGroup: 1, streakDays: 2 },
    { userId: 'u2', classCode: '803', nickname: '阿華', weeklyPoints: 200, helperPoints: 10, uniqueCorrectCount: 15, unlockedLandmarks: ['balloon'], leagueGroup: 1, streakDays: 1 },
    { userId: 'u3', classCode: '705', nickname: '阿珍', weeklyPoints: 150, helperPoints: 5, uniqueCorrectCount: 8, leagueGroup: 1, streakDays: 1 },
  ];

  const cls = computeClassHonorBoard(entries);
  assert.deepEqual(cls.map(c => c.classCode), ['803', '705']);

  const league = computeWeeklyLeague(entries);
  assert.deepEqual(league.map(r => [r.userId, r.rank]), [['u1', 1], ['u2', 1], ['u3', 3]]);

  const helpers = computeHelperBoard(entries);
  assert.deepEqual(helpers.map(r => [r.userId, r.rank]), [['u1', 1], ['u2', 1], ['u3', 3]]);

  const explorers = computeExplorerBoard(entries, 208);
  assert.deepEqual(explorers.map(r => [r.userId, r.rank]), [['u1', 1], ['u2', 1], ['u3', 3]]);
});

test('recordBoardActivity advances streakDays without claiming Daily Blitz or double-counting same-day Blitz', async () => {
  const prevStorage = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: key => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, val) => mem.set(key, String(val)),
    removeItem: key => mem.delete(key),
  };

  try {
    await initOnline();
    await signInWithClassPin({
      classCode: '803',
      seatNo: 18,
      pin: '2468',
      nickname: '連勝測試生',
      heroId: 'basketball-ace',
    });

    await recordBoardActivity({ pointsDelta: 30, solvedQuestionId: 'test-q-1', firstTryCorrect: true });
    const afterBoard = getProfile();
    assert.equal(afterBoard.streakDays, 1);
    assert.equal(afterBoard.lastBlitzDate, null);

    const beforeBlitz = await getTodayBlitz();
    assert.equal(beforeBlitz.canPlay, true);

    const res = await submitDailyBlitz({
      questionIds: beforeBlitz.questions.map(q => q.id),
      firstTryCount: 3,
      firstTryResults: [true, true, true],
      totalElapsedMs: 18000,
    });
    assert.equal(res.streakDays, 1);

    const afterBlitz = await getTodayBlitz();
    assert.equal(afterBlitz.canPlay, false);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('guest Daily Blitz persists 3/3 completion in localStorage, blocks same-day replay, and advances streak on next day', async () => {
  const prevStorage = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: key => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, val) => mem.set(key, String(val)),
    removeItem: key => mem.delete(key),
  };

  try {
    await initOnline();
    assert.equal(getProfile(), null);

    const todayKey = getTaipeiDateKey();
    const yesterdayKey = getTaipeiDateKey(new Date(Date.now() - 86400_000));

    // Seed a completed yesterday guest blitz run in localStorage to verify next-day reset + consecutive streak.
    mem.set('daxi-online-v1', JSON.stringify({
      activeUserId: null,
      accounts: {},
      weeklyRows: {},
      blitzRuns: {},
      guestBlitz: {
        lastBlitzDate: yesterdayKey,
        streakDays: 1,
        freezeUsedWeek: null,
        runs: {
          [yesterdayKey]: { blitzDate: yesterdayKey, pointsAwarded: 120, streakDays: 1 },
        },
      },
    }));

    const summaryBefore = getGuestBlitzSummary();
    assert.equal(summaryBefore.doneToday, false);
    assert.equal(summaryBefore.streakDays, 1);

    const nextDayBlitz = await getTodayBlitz();
    assert.equal(nextDayBlitz.canPlay, true);
    assert.equal(nextDayBlitz.completedRun, null);

    const submitRes = await submitDailyBlitz({
      questionIds: nextDayBlitz.questions.map(q => q.id),
      firstTryCount: 3,
      firstTryResults: [true, true, true],
      totalElapsedMs: 15000,
    });
    assert.equal(submitRes.guest, true);
    assert.equal(submitRes.dateKey, todayKey);
    assert.equal(submitRes.streakDays, 2);

    const summaryAfter = getGuestBlitzSummary();
    assert.equal(summaryAfter.doneToday, true);
    assert.equal(summaryAfter.streakDays, 2);

    const sameDayReload = await getTodayBlitz();
    assert.equal(sameDayReload.canPlay, false);
    assert.equal(sameDayReload.dateKey, todayKey);
    assert.ok(sameDayReload.completedRun);
    assert.equal(sameDayReload.guestStreakDays, 2);

    await assert.rejects(
      () => submitDailyBlitz({
        questionIds: nextDayBlitz.questions.map(q => q.id),
        firstTryCount: 3,
        totalElapsedMs: 12000,
      }),
      /已經完成每日 3 題快閃/
    );
  } finally {
    globalThis.localStorage = prevStorage;
  }
});
