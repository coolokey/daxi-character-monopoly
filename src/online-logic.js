export const DAILY_BLITZ_COUNT = 3;
export const MIN_READ_MS = 1500;
export const BLITZ_BASE_PTS = 20;
export const BLITZ_FIRST_TRY_BONUS = 10;
export const BLITZ_COMPLETE_BONUS_PTS = 30;
export const BLITZ_QUESTION_COINS = 15;
export const BLITZ_COMPLETE_COINS = 30;
export const DAILY_BOARD_PTS_CAP = 200;
export const BLITZ_MAX_PTS = DAILY_BLITZ_COUNT * (BLITZ_BASE_PTS + BLITZ_FIRST_TRY_BONUS) + BLITZ_COMPLETE_BONUS_PTS;
export const LEAGUE_GROUP_SIZE = 20;

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function taipeiShifted(now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  return new Date(ts + TAIPEI_OFFSET_MS);
}

/**
 * 取得台北時間（UTC+8）日期字串 YYYY-MM-DD。
 */
export function getTaipeiDateKey(now = new Date()) {
  const d = taipeiShifted(now);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 取得台北時間 ISO 週別（週一為首日）YYYY-Www。
 */
export function getTaipeiWeekKey(now = new Date()) {
  const shifted = taipeiShifted(now);
  const d = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * 計算距離下週一 00:00（台北時間）之剩餘時間。
 */
export function getNextMondayCountdown(now = new Date()) {
  const shifted = taipeiShifted(now);
  const day = shifted.getUTCDay(); // 0=Sun..6=Sat
  const daysToNextMonday = day === 0 ? 1 : 8 - day;
  const nextMondayUtcMs = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + daysToNextMonday,
    0,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, nextMondayUtcMs - shifted.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  return {
    days,
    hours,
    minutes,
    label: `距離週一 00:00 週榜結算還有 ${days} 天 ${hours} 時 ${minutes} 分`,
  };
}

export function validateClassCode(code) {
  const trimmed = String(code ?? '').trim();
  return /^[789][0-9]{2}$/.test(trimmed) ? trimmed : null;
}

export function validateSeatNo(seat) {
  const n = Number(seat);
  return Number.isInteger(n) && n >= 1 && n <= 45 ? n : null;
}

export function validatePin(pin) {
  const trimmed = String(pin ?? '').trim();
  return /^\d{4}$/.test(trimmed) ? trimmed : null;
}

export function validateNickname(name) {
  const cleaned = String(name ?? '')
    .replace(/[<>&"']/g, '')
    .trim()
    .slice(0, 16);
  return cleaned.length >= 1 ? cleaned : null;
}

/**
 * 產生班級座號＋PIN 對應之 Supabase Email/Password 憑證（零真實個資）。
 */
export function buildClassPinCredentials(classCode, seatNo, pin) {
  const cls = validateClassCode(classCode);
  const seat = validateSeatNo(seatNo);
  const validPin = validatePin(pin);
  if (!cls || !seat || !validPin) {
    throw new Error('請填入正確的班級（如 803）、座號（1～45）與 4 碼 PIN。');
  }
  const seatStr = String(seat).padStart(2, '0');
  return {
    email: `c${cls}s${seatStr}@daxi-pin.app`,
    password: `daxi-pin-v1:${cls}:${seatStr}:${validPin}`,
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 依日期雜湊決定當日全校共通 3 題快閃挑戰，優先分散不同區域標籤。
 */
export function pickDailyBlitzQuestions(dateKey, bank = []) {
  const choices = bank.filter(q => q && q.kind === 'choice' && q.id);
  if (choices.length <= DAILY_BLITZ_COUNT) return choices.slice(0, DAILY_BLITZ_COUNT);
  const scored = choices
    .map(q => ({ q, score: hashString(`${dateKey}:${q.id}`) }))
    .sort((a, b) => a.score - b.score || a.q.id.localeCompare(b.q.id))
    .map(item => item.q);

  const picked = [];
  const usedTags = new Set();
  for (const q of scored) {
    const tag = q.tags?.[0] || q.id;
    if (!usedTags.has(tag)) {
      picked.push(q);
      usedTags.add(tag);
      if (picked.length === DAILY_BLITZ_COUNT) return picked;
    }
  }
  for (const q of scored) {
    if (!picked.some(item => item.id === q.id)) {
      picked.push(q);
      if (picked.length === DAILY_BLITZ_COUNT) break;
    }
  }
  return picked;
}

function diffDateKeys(prevKey, nextKey) {
  if (!prevKey || !nextKey) return null;
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const [ny, nm, nd] = nextKey.split('-').map(Number);
  if (!py || !pm || !pd || !ny || !nm || !nd) return null;
  const prevUtc = Date.UTC(py, pm - 1, pd);
  const nextUtc = Date.UTC(ny, nm - 1, nd);
  return Math.round((nextUtc - prevUtc) / DAY_MS);
}

/**
 * 更新每日連勝火苗；若漏簽 1 天且本週尚未動用「晴天傘補簽」，自動替學生保住連勝。
 */
export function advanceStreak(
  { streakDays = 0, lastBlitzDate = null, freezeUsedWeek = null } = {},
  todayDateKey,
  currentWeekKey
) {
  const currentStreak = Math.max(0, Number(streakDays) || 0);
  if (lastBlitzDate === todayDateKey) {
    return {
      streakDays: Math.max(1, currentStreak),
      lastBlitzDate: todayDateKey,
      freezeUsedWeek,
      usedFreeze: false,
      alreadyDone: true,
    };
  }
  const gap = diffDateKeys(lastBlitzDate, todayDateKey);
  if (gap === 1) {
    return {
      streakDays: currentStreak + 1,
      lastBlitzDate: todayDateKey,
      freezeUsedWeek,
      usedFreeze: false,
      alreadyDone: false,
    };
  }
  if (gap === 2 && currentStreak > 0 && freezeUsedWeek !== currentWeekKey) {
    return {
      streakDays: currentStreak + 1,
      lastBlitzDate: todayDateKey,
      freezeUsedWeek: currentWeekKey,
      usedFreeze: true,
      alreadyDone: false,
    };
  }
  return {
    streakDays: 1,
    lastBlitzDate: todayDateKey,
    freezeUsedWeek,
    usedFreeze: false,
    alreadyDone: false,
  };
}

/**
 * 結算每日 3 題快閃獎勵（含神算手一次答對加分與 75 金幣扭蛋基金）。
 */
export function evaluateBlitzRun({ firstTryCount = 0, totalElapsedMs = 0 } = {}) {
  const clampedFirstTry = Math.max(0, Math.min(DAILY_BLITZ_COUNT, Math.floor(firstTryCount)));
  const minTotalMs = DAILY_BLITZ_COUNT * MIN_READ_MS;
  const validElapsedMs = Math.max(minTotalMs, Math.floor(totalElapsedMs) || 0);
  const points = Math.min(
    BLITZ_MAX_PTS,
    DAILY_BLITZ_COUNT * BLITZ_BASE_PTS
      + clampedFirstTry * BLITZ_FIRST_TRY_BONUS
      + BLITZ_COMPLETE_BONUS_PTS
  );
  const coins = DAILY_BLITZ_COUNT * BLITZ_QUESTION_COINS + BLITZ_COMPLETE_COINS;
  return {
    firstTryCount: clampedFirstTry,
    totalElapsedMs: validElapsedMs,
    points,
    coins,
  };
}

/**
 * 套用主棋盤單日榮譽分上限（200 分/日），避免刷分與熬夜爆肝。
 */
export function clampDailyBoardPoints(
  { dailyBoardDate = null, dailyBoardPoints = 0 } = {},
  todayDateKey,
  delta = 0
) {
  const safeDelta = Math.max(0, Math.floor(delta) || 0);
  const usedToday = dailyBoardDate === todayDateKey ? Math.max(0, Number(dailyBoardPoints) || 0) : 0;
  const roomLeft = Math.max(0, DAILY_BOARD_PTS_CAP - usedToday);
  const granted = Math.min(roomLeft, safeDelta);
  return {
    granted,
    dailyBoardDate: todayDateKey,
    dailyBoardPoints: usedToday + granted,
    capped: granted < safeDelta,
  };
}

export const TEST_LEADERBOARD_CLASS_CODES = new Set(['888', '988', '997', '998', '999']);
const TEST_NICKNAME_RE = /(測試|系統驗證|^驗證[0-9]*$|^線上驗證|溪羽驗證|戲中神算|^賽跑[主客][0-9]*$|^\s*test\s*$)/i;

/**
 * 判斷週榜資料是否屬於測試／無效佔位帳號，避免出現在正式公開榜單。
 */
export function isTestLeaderboardEntry(entry) {
  if (!entry) return true;
  const cls = String(entry.classCode ?? '').trim();
  if (!validateClassCode(cls) || TEST_LEADERBOARD_CLASS_CODES.has(cls)) return true;
  const nick = String(entry.nickname ?? '').trim();
  if (!nick || !/[\p{L}\p{N}]/u.test(nick)) return true;
  return TEST_NICKNAME_RE.test(nick);
}

/**
 * 依主要指標分數計算同分並列名次（標準競爭排名：1, 1, 1, 4）。
 */
export function assignCompetitionRanks(items = [], scoreFn = item => item?.weeklyPoints || 0) {
  let prevScore = null;
  let prevRank = 1;
  return items.map((item, idx) => {
    const score = Number(scoreFn(item)) || 0;
    const rank = idx === 0 ? 1 : score === prevScore ? prevRank : idx + 1;
    prevScore = score;
    prevRank = rank;
    return { ...item, rank };
  });
}

/**
 * 計算班級榮譽共創榜：
 * 班級分 = round(班級平均週分) + min(30, 活躍人數) * 15 + 班級不重複 3D 地標數 * 20
 */
export function computeClassHonorBoard(entries = [], myClassCode = null) {
  const byClass = new Map();
  for (const row of entries) {
    if (isTestLeaderboardEntry(row)) continue;
    const weeklyPts = Math.max(0, Number(row.weeklyPoints) || 0);
    const helperPts = Math.max(0, Number(row.helperPoints) || 0);
    const solvedCnt = Math.max(0, Number(row.uniqueCorrectCount) || 0);
    const lmCount = Array.isArray(row.unlockedLandmarks)
      ? row.unlockedLandmarks.length
      : Math.max(0, Number(row.landmarkCount) || 0);
    if (weeklyPts <= 0 && helperPts <= 0 && solvedCnt <= 0 && lmCount <= 0) continue;

    let bucket = byClass.get(row.classCode);
    if (!bucket) {
      bucket = {
        classCode: row.classCode,
        totalWeeklyPts: 0,
        activeCount: 0,
        landmarks: new Set(),
        totalHelperPts: 0,
      };
      byClass.set(row.classCode, bucket);
    }
    bucket.activeCount += 1;
    bucket.totalWeeklyPts += weeklyPts;
    bucket.totalHelperPts += helperPts;
    if (Array.isArray(row.unlockedLandmarks)) {
      for (const lm of row.unlockedLandmarks) bucket.landmarks.add(lm);
    }
  }

  const sorted = Array.from(byClass.values())
    .map(b => {
      const avgPoints = Math.round(b.totalWeeklyPts / Math.max(1, b.activeCount));
      const uniqueLandmarks = b.landmarks.size;
      const honorScore = avgPoints + Math.min(30, b.activeCount) * 15 + uniqueLandmarks * 20;
      return {
        classCode: b.classCode,
        activeCount: b.activeCount,
        avgPoints,
        uniqueLandmarks,
        totalHelperPts: b.totalHelperPts,
        honorScore,
        isMyClass: Boolean(myClassCode && b.classCode === myClassCode),
      };
    })
    .filter(b => b.avgPoints > 0 || b.uniqueLandmarks > 0)
    .sort((a, b) => b.honorScore - a.honorScore || b.activeCount - a.activeCount || a.classCode.localeCompare(b.classCode));
  return assignCompetitionRanks(sorted, b => b.honorScore);
}

/**
 * 計算每週小聯盟排名（每組最多 20 人；僅列有得分紀錄之玩家且同分並列）。
 */
export function computeWeeklyLeague(entries = [], myUserId = null) {
  const valid = entries.filter(e => !isTestLeaderboardEntry(e) && (Number(e.weeklyPoints) || 0) > 0);
  const myEntry = myUserId ? valid.find(e => e.userId === myUserId) : null;
  const targetGroup = myEntry?.leagueGroup || 1;
  const groupRows = valid.filter(e => (e.leagueGroup || 1) === targetGroup);
  const pool = groupRows.length ? groupRows : valid;
  const sorted = [...pool]
    .sort(
      (a, b) =>
        (b.weeklyPoints || 0) - (a.weeklyPoints || 0)
        || (b.streakDays || 0) - (a.streakDays || 0)
        || String(a.nickname || '').localeCompare(String(b.nickname || ''))
    )
    .slice(0, LEAGUE_GROUP_SIZE)
    .map(item => ({
      ...item,
      isMe: Boolean(myUserId && item.userId === myUserId),
    }));
  return assignCompetitionRanks(sorted, item => item.weeklyPoints || 0);
}

/**
 * 計算校園神隊友榜（大聲公加油 ＋ 地標祝福次數；僅列 > 0 分且同分並列）。
 */
export function computeHelperBoard(entries = [], myUserId = null) {
  const valid = entries.filter(e => !isTestLeaderboardEntry(e) && (Number(e.helperPoints) || 0) > 0);
  const sorted = [...valid]
    .sort(
      (a, b) =>
        (b.helperPoints || 0) - (a.helperPoints || 0)
        || (b.weeklyPoints || 0) - (a.weeklyPoints || 0)
        || String(a.nickname || '').localeCompare(String(b.nickname || ''))
    )
    .slice(0, 20)
    .map(item => ({
      ...item,
      isMe: Boolean(myUserId && item.userId === myUserId),
    }));
  return assignCompetitionRanks(sorted, item => item.helperPoints || 0);
}

/**
 * 計算百景探索榜（不重複新題答對數 ＋ 5 座大溪金品獎地標；僅列有進度者且同分並列）。
 */
export function computeExplorerBoard(entries = [], totalQuestions = 208, myUserId = null) {
  const denom = Math.max(1, totalQuestions);
  const sorted = entries
    .filter(item => !isTestLeaderboardEntry(item))
    .map(item => {
      const solved = Math.max(0, Number(item.uniqueCorrectCount) || 0);
      const landmarks = Array.isArray(item.unlockedLandmarks)
        ? item.unlockedLandmarks.length
        : Math.max(0, Number(item.landmarkCount) || 0);
      return {
        ...item,
        uniqueCorrectCount: solved,
        landmarkCount: landmarks,
        coveragePct: Math.min(100, Math.round((solved / denom) * 100)),
        isMe: Boolean(myUserId && item.userId === myUserId),
      };
    })
    .filter(item => item.uniqueCorrectCount > 0 || item.landmarkCount > 0)
    .sort(
      (a, b) =>
        b.uniqueCorrectCount - a.uniqueCorrectCount
        || b.landmarkCount - a.landmarkCount
        || (b.weeklyPoints || 0) - (a.weeklyPoints || 0)
    )
    .slice(0, 20);
  return assignCompetitionRanks(sorted, item => item.uniqueCorrectCount);
}
