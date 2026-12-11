import { getTaipeiDateKey } from '../online-logic.js';

export const MINIGAME_PROGRESS_KEY = 'daxi-minigame-progress-v1';
export const DAILY_MINIGAME_GOAL = 3;

export const MINIGAME_BADGES = Object.freeze([
  { id: 'first-action', icon: '🌱', name: '每日起步', hint: '完成今日第 1 場小遊戲' },
  { id: 'three-plays', icon: '⭐', name: '三連小行動', hint: '單日累積完成 3 場小遊戲' },
  { id: 'all-three', icon: '🎪', name: '三棲玩家', hint: '同日體驗全部三款對決' },
  { id: 'streak-3', icon: '⚡', name: '連擊高手', hint: '單場連續答對 3 題' },
  { id: 'tank-bullseye', icon: '🎯', name: '神準砲手', hint: '校門坦克達成直接命中' },
  { id: 'habit-3days', icon: '🔥', name: '好習慣養成', hint: '連續 3 天回來挑戰' },
]);

function dayDiffTaipei(prevDateKey, nextDateKey) {
  if (!prevDateKey || !nextDateKey) return null;
  const a = Date.parse(`${prevDateKey}T00:00:00Z`);
  const b = Date.parse(`${nextDateKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage || null : null;
  } catch {
    return null;
  }
}

function emptyBucket() {
  return {
    lastPlayDate: null,
    streakDays: 0,
    todayDate: null,
    todayPlays: 0,
    todayWins: 0,
    todayModes: [],
    totalPlays: 0,
    totalWins: 0,
    bestAnswerStreak: 0,
    badges: [],
  };
}

function normalizeBucket(raw, todayKey) {
  const base = emptyBucket();
  if (raw && typeof raw === 'object') {
    base.lastPlayDate = typeof raw.lastPlayDate === 'string' ? raw.lastPlayDate : null;
    base.streakDays = Math.max(0, Number(raw.streakDays) || 0);
    base.totalPlays = Math.max(0, Number(raw.totalPlays) || 0);
    base.totalWins = Math.max(0, Number(raw.totalWins) || 0);
    base.bestAnswerStreak = Math.max(0, Number(raw.bestAnswerStreak) || 0);
    base.badges = Array.isArray(raw.badges) ? Array.from(new Set(raw.badges.map(String))) : [];
    if (raw.todayDate === todayKey) {
      base.todayDate = todayKey;
      base.todayPlays = Math.max(0, Number(raw.todayPlays) || 0);
      base.todayWins = Math.max(0, Number(raw.todayWins) || 0);
      base.todayModes = Array.isArray(raw.todayModes) ? Array.from(new Set(raw.todayModes.map(String))) : [];
    } else {
      base.todayDate = todayKey;
    }
  } else {
    base.todayDate = todayKey;
  }
  return base;
}

function readAllBuckets(storage) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(MINIGAME_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadMinigameProgress(profileId = 'guest', now = new Date(), customStorage = null) {
  const key = profileId || 'guest';
  const todayKey = getTaipeiDateKey(now);
  const store = readAllBuckets(resolveStorage(customStorage));
  const bucket = normalizeBucket(store[key], todayKey);
  return {
    ...bucket,
    goalTarget: DAILY_MINIGAME_GOAL,
    badgeCatalog: MINIGAME_BADGES,
  };
}

export function recordMinigameCompletion(
  {
    profileId = 'guest',
    mode = 'duel',
    won = false,
    maxAnswerStreak = 0,
    directTankHit = false,
  } = {},
  now = new Date(),
  customStorage = null
) {
  const key = profileId || 'guest';
  const todayKey = getTaipeiDateKey(now);
  const storage = resolveStorage(customStorage);
  const store = readAllBuckets(storage);
  const bucket = normalizeBucket(store[key], todayKey);
  const prevBadges = new Set(bucket.badges);

  const deltaDays = dayDiffTaipei(bucket.lastPlayDate, todayKey);
  if (deltaDays === 1) {
    bucket.streakDays = Math.max(1, bucket.streakDays + 1);
  } else if (deltaDays === 0) {
    bucket.streakDays = Math.max(1, bucket.streakDays);
  } else {
    bucket.streakDays = 1;
  }
  bucket.lastPlayDate = todayKey;
  bucket.todayDate = todayKey;
  bucket.todayPlays += 1;
  if (won) bucket.todayWins += 1;
  if (mode && !bucket.todayModes.includes(mode)) bucket.todayModes.push(mode);
  bucket.totalPlays += 1;
  if (won) bucket.totalWins += 1;
  bucket.bestAnswerStreak = Math.max(bucket.bestAnswerStreak, Math.max(0, Number(maxAnswerStreak) || 0));

  const nextBadges = new Set(bucket.badges);
  if (bucket.todayPlays >= 1) nextBadges.add('first-action');
  if (bucket.todayPlays >= DAILY_MINIGAME_GOAL) nextBadges.add('three-plays');
  if (['duel', 'tug', 'tank'].every(m => bucket.todayModes.includes(m))) nextBadges.add('all-three');
  if (maxAnswerStreak >= 3) nextBadges.add('streak-3');
  if (directTankHit) nextBadges.add('tank-bullseye');
  if (bucket.streakDays >= 3) nextBadges.add('habit-3days');
  bucket.badges = MINIGAME_BADGES.map(b => b.id).filter(id => nextBadges.has(id));

  const newlyUnlocked = MINIGAME_BADGES.filter(b => nextBadges.has(b.id) && !prevBadges.has(b.id));
  store[key] = bucket;
  if (storage) {
    try {
      storage.setItem(MINIGAME_PROGRESS_KEY, JSON.stringify(store));
    } catch {
      // Ignore quota / private mode failures cleanly
    }
  }

  return {
    progress: {
      ...bucket,
      goalTarget: DAILY_MINIGAME_GOAL,
      badgeCatalog: MINIGAME_BADGES,
    },
    newlyUnlocked,
  };
}
