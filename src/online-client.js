import { createClient } from '@supabase/supabase-js';
import { HEROES } from './characters.js';
import { QUESTION_BANK } from './room-questions.js';
import {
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
} from './online-logic.js';

function maxDateKey(a, b) {
  if (!a) return b || null;
  if (!b) return a || null;
  return a >= b ? a : b;
}

const STORAGE_KEY = 'daxi-online-v1';
const PENDING_OAUTH_KEY = 'daxi-online-pending-oauth';
const VALID_HERO_IDS = new Set(HEROES.map(h => h.id));

const SEEDED_PEERS = [
  { userId: 'peer-803-01', classCode: '803', nickname: '溪羽隊長', heroId: 'basketball-ace', streakDays: 6, weeklyPoints: 340, helperPoints: 14, uniqueCorrectCount: 78, unlockedLandmarks: ['wishing-well', 'balloon', 'star-dome'], leagueGroup: 1 },
  { userId: 'peer-803-02', classCode: '803', nickname: '奶茶不加冰', heroId: 'street-dancer', streakDays: 4, weeklyPoints: 265, helperPoints: 11, uniqueCorrectCount: 54, unlockedLandmarks: ['wishing-well', 'vine-arch'], leagueGroup: 1 },
  { userId: 'peer-803-03', classCode: '803', nickname: '大溪劍客', heroId: 'kendo-captain', streakDays: 3, weeklyPoints: 195, helperPoints: 8, uniqueCorrectCount: 41, unlockedLandmarks: ['wood-pavilion'], leagueGroup: 1 },
  { userId: 'peer-705-01', classCode: '705', nickname: '科學泡芙', heroId: 'science-maker', streakDays: 7, weeklyPoints: 375, helperPoints: 16, uniqueCorrectCount: 92, unlockedLandmarks: ['star-dome', 'balloon', 'wood-pavilion', 'vine-arch'], leagueGroup: 1 },
  { userId: 'peer-705-02', classCode: '705', nickname: '程式貓咪', heroId: 'code-maker', streakDays: 5, weeklyPoints: 290, helperPoints: 9, uniqueCorrectCount: 66, unlockedLandmarks: ['wishing-well', 'star-dome'], leagueGroup: 1 },
  { userId: 'peer-701-01', classCode: '701', nickname: '飛毛腿阿翔', heroId: 'track-sprinter', streakDays: 4, weeklyPoints: 240, helperPoints: 12, uniqueCorrectCount: 49, unlockedLandmarks: ['balloon', 'vine-arch'], leagueGroup: 1 },
  { userId: 'peer-701-02', classCode: '701', nickname: '數學小天才', heroId: 'math-strategist', streakDays: 2, weeklyPoints: 165, helperPoints: 6, uniqueCorrectCount: 38, unlockedLandmarks: ['wood-pavilion'], leagueGroup: 1 },
  { userId: 'peer-805-01', classCode: '805', nickname: '棋盤軍師', heroId: 'chess-tactician', streakDays: 5, weeklyPoints: 310, helperPoints: 13, uniqueCorrectCount: 74, unlockedLandmarks: ['wishing-well', 'star-dome', 'wood-pavilion'], leagueGroup: 1 },
  { userId: 'peer-805-02', classCode: '805', nickname: '流星觀測員', heroId: 'astronomy-observer', streakDays: 3, weeklyPoints: 210, helperPoints: 7, uniqueCorrectCount: 45, unlockedLandmarks: ['star-dome'], leagueGroup: 1 },
  { userId: 'peer-902-01', classCode: '902', nickname: '福爾摩川', heroId: 'puzzle-detective', streakDays: 6, weeklyPoints: 355, helperPoints: 10, uniqueCorrectCount: 85, unlockedLandmarks: ['wishing-well', 'balloon', 'vine-arch'], leagueGroup: 1 },
  { userId: 'peer-902-02', classCode: '902', nickname: '桃語魔法師', heroId: 'language-magician', streakDays: 4, weeklyPoints: 250, helperPoints: 15, uniqueCorrectCount: 61, unlockedLandmarks: ['vine-arch', 'wood-pavilion'], leagueGroup: 1 },
  { userId: 'peer-902-03', classCode: '902', nickname: '森呼吸小隊長', heroId: 'nature-researcher', streakDays: 2, weeklyPoints: 140, helperPoints: 5, uniqueCorrectCount: 29, unlockedLandmarks: ['balloon'], leagueGroup: 1 },
];

const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || '';
const SUPABASE_KEY =
  import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY
  || import.meta.env?.VITE_SUPABASE_ANON_KEY
  || '';

// Isolate the Supabase broadcast channel as well as the stored session.
function tabAuthKey(){
 const storage=globalThis.sessionStorage;
 if(!storage)return undefined;
 let key=storage.getItem('daxi-auth-channel');
 if(!key){key='daxi-auth-'+crypto.randomUUID();storage.setItem('daxi-auth-channel',key);}
 return key;
}
const supabase = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { storage: globalThis.sessionStorage, storageKey: tabAuthKey(), persistSession: true, autoRefreshToken: true, flowType: 'pkce' },
    })
  : null;

let currentProfile = null;
let activityQueue = Promise.resolve();
let cloudSaveQueue = Promise.resolve();
let authListenerBound = false;
let authSignInBusy = false;
let googleAuthEnabled = !supabase;

async function refreshAuthCapabilities() {
  if (!supabase) {
    googleAuthEnabled = true;
    return { email: true, google: true };
  }
  if (typeof fetch !== 'function') return { email: true, google: googleAuthEnabled };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
    });
    if (!res.ok) return { email: true, google: googleAuthEnabled };
    const json = await res.json();
    googleAuthEnabled = Boolean(json?.external?.google);
    return { email: Boolean(json?.external?.email), google: googleAuthEnabled };
  } catch {
    return { email: true, google: googleAuthEnabled };
  }
}

export function isGoogleAuthEnabled() {
  return googleAuthEnabled;
}

export function getSupabaseClient() {
  return supabase;
}

function sanitizeHeroId(heroId) {
  return VALID_HERO_IDS.has(heroId) ? heroId : HEROES[0].id;
}

function defaultGuestBlitz() {
  return {
    lastBlitzDate: null,
    streakDays: 0,
    freezeUsedWeek: null,
    runs: {},
  };
}

function defaultLocalStore() {
  return {
    activeUserId: null,
    accounts: {},
    weeklyStats: {},
    blitzRuns: {},
    solvedQuestions: {},
    guestBlitz: defaultGuestBlitz(),
  };
}

function readLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultLocalStore();
    const parsed = JSON.parse(raw);
    const gb = parsed.guestBlitz && typeof parsed.guestBlitz === 'object' ? parsed.guestBlitz : {};
    return {
      activeUserId: parsed.activeUserId || null,
      accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
      weeklyStats: parsed.weeklyStats && typeof parsed.weeklyStats === 'object' ? parsed.weeklyStats : {},
      blitzRuns: parsed.blitzRuns && typeof parsed.blitzRuns === 'object' ? parsed.blitzRuns : {},
      solvedQuestions: parsed.solvedQuestions && typeof parsed.solvedQuestions === 'object' ? parsed.solvedQuestions : {},
      guestBlitz: {
        lastBlitzDate: typeof gb.lastBlitzDate === 'string' ? gb.lastBlitzDate : null,
        streakDays: Number(gb.streakDays) || 0,
        freezeUsedWeek: typeof gb.freezeUsedWeek === 'string' ? gb.freezeUsedWeek : null,
        runs: gb.runs && typeof gb.runs === 'object' ? gb.runs : {},
      },
    };
  } catch {
    return defaultLocalStore();
  }
}

function writeLocalStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // 略過儲存配額例外，維持遊戲運作
  }
}

function normalizeRemoteProfile(row, authMode = 'class-pin') {
  if (!row) return null;
  return {
    userId: row.user_id,
    classCode: row.class_code,
    nickname: row.nickname,
    heroId: sanitizeHeroId(row.hero_id),
    streakDays: Number(row.streak_days) || 0,
    lastBlitzDate: row.last_blitz_date || null,
    freezeUsedWeek: row.freeze_used_week || null,
    gachaCoins: Number(row.gacha_coins) || 0,
    unlockedLandmarks: Array.isArray(row.unlocked_landmarks) ? row.unlocked_landmarks : [],
    authMode,
  };
}

function ensureLocalWeeklyRow(store, profile, weekKey) {
  const key = `${weekKey}:${profile.userId}`;
  if (!store.weeklyStats[key]) {
    store.weeklyStats[key] = {
      weekKey,
      userId: profile.userId,
      classCode: profile.classCode,
      leagueGroup: 1,
      weeklyPoints: 0,
      helperPoints: 0,
      uniqueCorrectCount: (store.solvedQuestions[profile.userId] || []).length,
      dailyBoardPoints: 0,
      dailyBoardDate: null,
    };
  }
  return store.weeklyStats[key];
}

export function getOnlineMode() {
  return supabase ? 'supabase' : 'local';
}

export function getProfile() {
  return currentProfile ? { ...currentProfile } : null;
}

async function ensureSupabaseProfile(user, fallbackMeta = {}) {
  const { data: existing, error } = await supabase
    .from('public_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;

  const weekKey = getTaipeiWeekKey();
  if (existing) {
    let row = existing;
    if (fallbackMeta.explicitUpdate) {
      const nextClass = validateClassCode(fallbackMeta.classCode) || existing.class_code;
      const nextNick = validateNickname(fallbackMeta.nickname) || existing.nickname;
      const nextHero = fallbackMeta.heroId ? sanitizeHeroId(fallbackMeta.heroId) : existing.hero_id;
      if (nextClass !== existing.class_code || nextNick !== existing.nickname || nextHero !== existing.hero_id) {
        const { data: updated, error: upErr } = await supabase
          .from('public_profiles')
          .update({ class_code: nextClass, nickname: nextNick, hero_id: nextHero, updated_at: new Date().toISOString() })
          .eq('user_id', user.id)
          .select('*')
          .single();
        if (!upErr && updated) row = updated;
      }
    }
    await supabase.from('weekly_stats').upsert(
      { week_key: weekKey, user_id: user.id, class_code: row.class_code, league_group: 1 },
      { onConflict: 'week_key,user_id', ignoreDuplicates: true }
    );
    return normalizeRemoteProfile(row, fallbackMeta.authMode || 'google');
  }

  const classCode = validateClassCode(fallbackMeta.classCode) || '803';
  const nickname = validateNickname(fallbackMeta.nickname || user.user_metadata?.full_name || '大溪探險家') || '大溪探險家';
  const heroId = sanitizeHeroId(fallbackMeta.heroId);
  const payload = {
    user_id: user.id,
    class_code: classCode,
    nickname,
    hero_id: heroId,
  };
  const { data: created, error: insertErr } = await supabase
    .from('public_profiles')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .single();
  if (insertErr) throw insertErr;

  await supabase.from('private_student_meta').upsert(
    { user_id: user.id, seat_no: fallbackMeta.seatNo || 1, auth_mode: fallbackMeta.authMode || 'google' },
    { onConflict: 'user_id' }
  );
  await supabase.from('weekly_stats').upsert(
    { week_key: weekKey, user_id: user.id, class_code: classCode, league_group: 1 },
    { onConflict: 'week_key,user_id', ignoreDuplicates: true }
  );
  return normalizeRemoteProfile(created, fallbackMeta.authMode || 'google');
}

function consumeOAuthUrlFeedback() {
  if (typeof window === 'undefined') return null;
  try {
    const u = new URL(window.location.href);
    const hashParams = new URLSearchParams(u.hash.startsWith('#') ? u.hash.slice(1) : '');
    const err = u.searchParams.get('error_description') || u.searchParams.get('error')
      || hashParams.get('error_description') || hashParams.get('error');
    const hasAuthParams = Boolean(
      err || u.searchParams.has('code') || hashParams.has('access_token') || hashParams.has('refresh_token')
    );
    if (hasAuthParams) {
      for (const k of ['code', 'error', 'error_code', 'error_description']) u.searchParams.delete(k);
      if (hashParams.has('access_token') || hashParams.has('error') || hashParams.has('refresh_token')) {
        u.hash = '';
      }
      window.history.replaceState({}, document.title, u.toString());
    }
    return err || null;
  } catch {
    return null;
  }
}

/**
 * 啟動時還原登入狀態（Supabase session 或本機預覽帳號）。
 */
export async function initOnline() {
  if (supabase) {
    let authError = null;
    try {
      const [{ data: { session }, error: sessErr }] = await Promise.all([
        supabase.auth.getSession(),
        refreshAuthCapabilities(),
      ]);
      authError = consumeOAuthUrlFeedback() || sessErr?.message || null;
      if (session?.user) {
        let pending = {};
        try {
          pending = JSON.parse(sessionStorage.getItem(PENDING_OAUTH_KEY) || '{}');
          sessionStorage.removeItem(PENDING_OAUTH_KEY);
        } catch {
          pending = {};
        }
        currentProfile = await ensureSupabaseProfile(session.user, {
          ...pending,
          explicitUpdate: Boolean(pending.classCode || pending.nickname || pending.heroId),
          authMode: pending.authMode || 'google',
        });
      } else {
        currentProfile = null;
      }
    } catch (e) {
      authError = authError || e?.message || '雲端登入驗證失敗';
      currentProfile = null;
    }
    if (!authListenerBound && typeof supabase.auth?.onAuthStateChange === 'function') {
      authListenerBound = true;
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || !session?.user) {
          currentProfile = null;
          return;
        }
        if (authSignInBusy) return;
        if (currentProfile?.userId !== session.user.id) {
          void ensureSupabaseProfile(session.user, { authMode: session.user.app_metadata?.provider === 'google' ? 'google' : 'class-pin' })
            .then(prof => { currentProfile = prof; })
            .catch(() => null);
        }
      });
    }
    return { mode: 'supabase', profile: getProfile(), authError };
  }

  const store = readLocalStore();
  const activeId = globalThis.sessionStorage ? sessionStorage.getItem('daxi-local-id') : store.activeUserId;
  currentProfile = activeId && store.accounts[activeId]
    ? { ...store.accounts[activeId] }
    : null;
  return { mode: 'local', profile: getProfile(), authError: null };
}

/**
 * Google 一鍵登入（Supabase 模式導向 OAuth；本機預覽模式建立示範 Google 帳號）。
 */
export async function signInWithGoogle({ classCode = '803', nickname = '', heroId = HEROES[0].id } = {}) {
  const cls = validateClassCode(classCode);
  if (!cls) throw new Error('請選擇或輸入 3 碼班級（例如 701、803、902）。');
  const nick = validateNickname(nickname) || `${HEROES.find(h => h.id === sanitizeHeroId(heroId))?.name || '溪羽'}學員`;
  const cleanHero = sanitizeHeroId(heroId);

  if (supabase) {
    if (!googleAuthEnabled) {
      await refreshAuthCapabilities();
      if (!googleAuthEnabled) {
        throw new Error('目前尚未啟用 Google 一鍵登入，請改用「🏫 班級座號速登」，免信箱 3 秒就能完成！');
      }
    }
    try {
      sessionStorage.setItem(PENDING_OAUTH_KEY, JSON.stringify({ classCode: cls, nickname: nick, heroId: cleanHero, authMode: 'google' }));
    } catch {
      // ignore
    }
    const cleanRedirect = typeof window !== 'undefined'
      ? new URL('./', window.location.href).href
      : undefined;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: cleanRedirect },
    });
    if (error) throw error;
    return { redirected: true, url: data?.url || null };
  }

  const store = readLocalStore();
  const userId = `local-google-${cls}-${encodeURIComponent(nick).slice(0, 24)}`;
  const existing = store.accounts[userId];
  const account = existing
    ? { ...existing, classCode: cls, nickname: nick, heroId: cleanHero, authMode: 'google' }
    : {
        userId,
        classCode: cls,
        nickname: nick,
        heroId: cleanHero,
        streakDays: 0,
        lastBlitzDate: null,
        freezeUsedWeek: null,
        gachaCoins: 0,
        unlockedLandmarks: [],
        authMode: 'google',
      };
  store.accounts[userId] = account;
  globalThis.sessionStorage?.setItem('daxi-local-id', userId);
  store.activeUserId = userId;
  ensureLocalWeeklyRow(store, account, getTaipeiWeekKey());
  writeLocalStore(store);
  currentProfile = { ...account };
  return { redirected: false, profile: getProfile() };
}

/**
 * 班級＋座號＋4 碼 PIN 雙軌免信箱登入 / 自動建檔。
 */
export async function signInWithClassPin({ classCode, seatNo, pin, nickname, heroId = HEROES[0].id } = {}) {
  const cls = validateClassCode(classCode);
  const seat = validateSeatNo(seatNo);
  const validPin = validatePin(pin);
  const nick = validateNickname(nickname);
  if (!cls) throw new Error('班級格式為 3 碼數字（例如 701、803、905）。');
  if (!seat) throw new Error('座號請填入 1～45 之間的整數。');
  if (!validPin) throw new Error('請設定 4 位數字 PIN 碼（例如 2468）。');
  if (!nick) throw new Error('請輸入 1～16 字的排行榜暱稱（不可使用真實全名也 OK）。');

  const cleanHero = sanitizeHeroId(heroId);

  if (supabase) {
    authSignInBusy = true;
    try {
      const creds = buildClassPinCredentials(cls, seat, validPin);
      let authUser = null;
      const signInRes = await supabase.auth.signInWithPassword({ email: creds.email, password: creds.password });
      if (!signInRes.error && signInRes.data?.user) {
        authUser = signInRes.data.user;
      } else {
        const signUpRes = await supabase.auth.signUp({ email: creds.email, password: creds.password });
        if (signUpRes.error) {
          if (signUpRes.error.code === 'user_already_exists') {
            throw new Error('這個班級座號已註冊，但 PIN 碼不相符（或帳號尚待驗證）。');
          }
          if (signUpRes.error.code === 'over_email_send_rate_limit') {
            throw new Error('Supabase 目前仍開啟寄信驗證且達每小時寄信上限，請管理員到 Dashboard → Auth → Providers → Email 關閉「Confirm email」即可免寄信 3 秒速登！');
          }
          throw new Error(`無法建立帳號（${signUpRes.error.code || signUpRes.error.message}）`);
        }
        if (!signUpRes.data?.session) {
          throw new Error('Supabase 專案預設仍開啟「Confirm email」，請管理員到 Dashboard → Authentication → Providers → Email 關閉「Confirm email」後，即可 3 秒免信箱速登！');
        }
        authUser = signUpRes.data?.user;
      }
      if (!authUser) throw new Error('無法建立帳號，請稍後再試。');
      currentProfile = await ensureSupabaseProfile(authUser, {
        classCode: cls,
        seatNo: seat,
        nickname: nick,
        heroId: cleanHero,
        explicitUpdate: true,
        authMode: 'class-pin',
      });
      return getProfile();
    } finally {
      authSignInBusy = false;
    }
  }

  const store = readLocalStore();
  const userId = `local-c${cls}s${String(seat).padStart(2, '0')}`;
  const existing = store.accounts[userId];
  if (existing && existing.pin && existing.pin !== validPin) {
    throw new Error('此班級座號已經註冊過，PIN 碼不相符喔！');
  }
  const account = existing
    ? { ...existing, nickname: nick, heroId: cleanHero, classCode: cls, seatNo: seat, authMode: 'class-pin' }
    : {
        userId,
        classCode: cls,
        seatNo: seat,
        pin: validPin,
        nickname: nick,
        heroId: cleanHero,
        streakDays: 0,
        lastBlitzDate: null,
        freezeUsedWeek: null,
        gachaCoins: 0,
        unlockedLandmarks: [],
        authMode: 'class-pin',
      };
  store.accounts[userId] = account;
  globalThis.sessionStorage?.setItem('daxi-local-id', userId);
  store.activeUserId = userId;
  ensureLocalWeeklyRow(store, account, getTaipeiWeekKey());
  writeLocalStore(store);
  currentProfile = { ...account };
  return getProfile();
}

export async function signOut() {
  globalThis.sessionStorage?.removeItem('daxi-local-id');
  if (supabase) {
    await supabase.auth.signOut();
  } else {
    const store = readLocalStore();
    store.activeUserId = null;
    writeLocalStore(store);
  }
  currentProfile = null;
}

export function getGuestBlitzSummary(now = new Date()) {
  const dateKey = getTaipeiDateKey(now);
  const store = readLocalStore();
  const g = store.guestBlitz || defaultGuestBlitz();
  const run = g.runs?.[dateKey] || null;
  return {
    dateKey,
    doneToday: Boolean(run || g.lastBlitzDate === dateKey),
    run,
    streakDays: Number(g.streakDays) || 0,
  };
}

/**
 * 取得今日 3 題快閃賽題目與當日打卡狀態。
 */
export async function getTodayBlitz() {
  const now = new Date();
  const dateKey = getTaipeiDateKey(now);
  const weekKey = getTaipeiWeekKey(now);
  const questions = pickDailyBlitzQuestions(dateKey, QUESTION_BANK);
  let completedRun = null;
  let guestStreakDays = 0;

  if (currentProfile) {
    if (supabase) {
      const { data } = await supabase
        .from('daily_blitz_runs')
        .select('*')
        .eq('user_id', currentProfile.userId)
        .eq('blitz_date', dateKey)
        .maybeSingle();
      if (data) completedRun = data;
    } else {
      const store = readLocalStore();
      completedRun = store.blitzRuns[`${dateKey}:${currentProfile.userId}`] || null;
    }
  } else {
    const guestSummary = getGuestBlitzSummary(now);
    completedRun = guestSummary.run || (guestSummary.doneToday ? { blitzDate: dateKey, pointsAwarded: 120, streakDays: guestSummary.streakDays } : null);
    guestStreakDays = guestSummary.streakDays;
  }

  return {
    dateKey,
    weekKey,
    questions,
    completedRun,
    canPlay: !completedRun,
    guestStreakDays,
  };
}

/**
 * 結算每日 3 題快閃挑戰：計分、發金幣、更新連勝（含每週 1 次晴天傘補簽）。
 */
export async function submitDailyBlitz({ questionIds = [], firstTryCount = 0, firstTryResults = null, totalElapsedMs = 0 } = {}) {
  const now = new Date();
  const dateKey = getTaipeiDateKey(now);
  const weekKey = getTaipeiWeekKey(now);
  const scored = evaluateBlitzRun({ firstTryCount, totalElapsedMs });

  if (!currentProfile) {
    const store = readLocalStore();
    const g = store.guestBlitz || defaultGuestBlitz();
    if (g.runs?.[dateKey] || g.lastBlitzDate === dateKey) {
      throw new Error('今天已經完成每日 3 題快閃挑戰囉！明天再來試試看！');
    }
    const streakNext = advanceStreak(
      {
        streakDays: g.streakDays || 0,
        lastBlitzDate: g.lastBlitzDate || null,
        freezeUsedWeek: g.freezeUsedWeek || null,
      },
      dateKey,
      weekKey
    );
    store.guestBlitz = {
      lastBlitzDate: dateKey,
      streakDays: streakNext.streakDays,
      freezeUsedWeek: streakNext.freezeUsedWeek,
      runs: {
        ...(g.runs || {}),
        [dateKey]: {
          blitzDate: dateKey,
          blitz_date: dateKey,
          questionIds,
          firstTryCorrect: scored.firstTryCount,
          first_try_correct: scored.firstTryCount,
          elapsedMs: scored.totalElapsedMs,
          coinsAwarded: scored.coins,
          pointsAwarded: scored.points,
          streakDays: streakNext.streakDays,
        },
      },
    };
    writeLocalStore(store);
    return {
      guest: true,
      dateKey,
      weekKey,
      coinsAwarded: scored.coins,
      pointsAwarded: scored.points,
      firstTryCount: scored.firstTryCount,
      streakDays: streakNext.streakDays,
      usedFreeze: streakNext.usedFreeze,
    };
  }

  if (currentProfile.lastBlitzDate === dateKey) {
    throw new Error('今天已經完成每日 3 題快閃打卡囉！');
  }

  let streakNext = null;
  if (supabase) {
    const { data: existingWeekBefore } = await supabase
      .from('weekly_stats')
      .select('daily_board_date')
      .eq('week_key', weekKey)
      .eq('user_id', currentProfile.userId)
      .maybeSingle();
    const alreadyCheckedInBoardToday = existingWeekBefore?.daily_board_date === dateKey && (currentProfile.streakDays || 0) > 0;
    streakNext = alreadyCheckedInBoardToday
      ? {
          streakDays: Math.max(1, currentProfile.streakDays || 1),
          lastBlitzDate: dateKey,
          freezeUsedWeek: currentProfile.freezeUsedWeek,
          usedFreeze: false,
          alreadyDone: false,
        }
      : advanceStreak(
          {
            streakDays: currentProfile.streakDays,
            lastBlitzDate: maxDateKey(currentProfile.lastBlitzDate, existingWeekBefore?.daily_board_date),
            freezeUsedWeek: currentProfile.freezeUsedWeek,
          },
          dateKey,
          weekKey
        );

    const { error: runErr } = await supabase.from('daily_blitz_runs').insert({
      user_id: currentProfile.userId,
      blitz_date: dateKey,
      question_ids: questionIds,
      first_try_correct: scored.firstTryCount,
      elapsed_ms: scored.totalElapsedMs,
      points_awarded: scored.points,
    });
    if (runErr) throw runErr;

    const solvedRows = questionIds.map((qid, i) => ({
      user_id: currentProfile.userId,
      question_id: qid,
      first_try_correct: Array.isArray(firstTryResults) ? Boolean(firstTryResults[i]) : scored.firstTryCount > 0,
    }));
    if (solvedRows.length) {
      const { error: sqErr } = await supabase.from('solved_questions').upsert(solvedRows, { onConflict: 'user_id,question_id' });
      if (sqErr) throw sqErr;
    }
    const { count: solvedTotal } = await supabase
      .from('solved_questions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', currentProfile.userId);

    const { error: profErr } = await supabase
      .from('public_profiles')
      .update({
        streak_days: streakNext.streakDays,
        last_blitz_date: dateKey,
        freeze_used_week: streakNext.freezeUsedWeek,
        gacha_coins: (currentProfile.gachaCoins || 0) + scored.coins,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', currentProfile.userId);
    if (profErr) throw profErr;

    const { data: existingWeek } = await supabase
      .from('weekly_stats')
      .select('*')
      .eq('week_key', weekKey)
      .eq('user_id', currentProfile.userId)
      .maybeSingle();

    const { error: weekErr } = await supabase.from('weekly_stats').upsert(
      {
        week_key: weekKey,
        user_id: currentProfile.userId,
        class_code: currentProfile.classCode,
        league_group: existingWeek?.league_group || 1,
        weekly_points: (existingWeek?.weekly_points || 0) + scored.points,
        helper_points: existingWeek?.helper_points || 0,
        unique_correct_count: solvedTotal ?? existingWeek?.unique_correct_count ?? 0,
        daily_board_points: existingWeek?.daily_board_points || 0,
        daily_board_date: existingWeek?.daily_board_date || dateKey,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'week_key,user_id' }
    );
    if (weekErr) throw weekErr;

    currentProfile = {
      ...currentProfile,
      streakDays: streakNext.streakDays,
      lastBlitzDate: dateKey,
      freezeUsedWeek: streakNext.freezeUsedWeek,
      gachaCoins: (currentProfile.gachaCoins || 0) + scored.coins,
    };
  } else {
    const store = readLocalStore();
    const runKey = `${dateKey}:${currentProfile.userId}`;
    if (store.blitzRuns[runKey]) {
      throw new Error('今天已經完成每日 3 題快閃打卡囉！');
    }
    const acct = store.accounts[currentProfile.userId];
    const w = ensureLocalWeeklyRow(store, acct, weekKey);
    const prevBoardDate = maxDateKey(acct.lastActiveDate, w.dailyBoardDate);
    const alreadyCheckedInBoardToday = prevBoardDate === dateKey && (acct.streakDays || 0) > 0;
    streakNext = alreadyCheckedInBoardToday
      ? {
          streakDays: Math.max(1, acct.streakDays || 1),
          lastBlitzDate: dateKey,
          freezeUsedWeek: acct.freezeUsedWeek,
          usedFreeze: false,
          alreadyDone: false,
        }
      : advanceStreak(
          {
            streakDays: acct.streakDays,
            lastBlitzDate: maxDateKey(acct.lastBlitzDate, prevBoardDate),
            freezeUsedWeek: acct.freezeUsedWeek,
          },
          dateKey,
          weekKey
        );

    store.blitzRuns[runKey] = {
      blitzDate: dateKey,
      questionIds,
      firstTryCorrect: scored.firstTryCount,
      elapsedMs: scored.totalElapsedMs,
      pointsAwarded: scored.points,
    };

    const solved = new Set(store.solvedQuestions[currentProfile.userId] || []);
    for (const qid of questionIds) solved.add(qid);
    store.solvedQuestions[currentProfile.userId] = Array.from(solved);

    acct.streakDays = streakNext.streakDays;
    acct.lastBlitzDate = dateKey;
    acct.lastActiveDate = dateKey;
    acct.freezeUsedWeek = streakNext.freezeUsedWeek;
    acct.gachaCoins = (acct.gachaCoins || 0) + scored.coins;

    w.weeklyPoints += scored.points;
    w.uniqueCorrectCount = solved.size;

    writeLocalStore(store);
    currentProfile = { ...acct };
  }

  return {
    guest: false,
    dateKey,
    weekKey,
    coinsAwarded: scored.coins,
    pointsAwarded: scored.points,
    firstTryCount: scored.firstTryCount,
    streakDays: currentProfile.streakDays,
    usedFreeze: streakNext.usedFreeze,
  };
}

/**
 * 記錄主棋盤學習與互助事件（以佇列序列化避免並行競爭；訪客自動跳過）。
 */
export function recordBoardActivity(opts = {}) {
  const userId = currentProfile?.userId;
  if (!userId) return Promise.resolve(null);
  const run = async () => {
    const {
      pointsDelta = 0,
      helperDelta = 0,
      solvedQuestionId = null,
      firstTryCorrect = true,
      unlockedLandmarks = null,
    } = opts;
    if (currentProfile?.userId !== userId) return null;
    const now = new Date();
    const dateKey = getTaipeiDateKey(now);
    const weekKey = getTaipeiWeekKey(now);
    const hadActivity =
      pointsDelta > 0
      || helperDelta > 0
      || Boolean(solvedQuestionId)
      || (Array.isArray(unlockedLandmarks) && unlockedLandmarks.length > 0);

    if (supabase) {
      try {
        if (Array.isArray(unlockedLandmarks) && unlockedLandmarks.length) {
          const merged = Array.from(new Set([...(currentProfile.unlockedLandmarks || []), ...unlockedLandmarks]));
          const { error: lmErr } = await supabase
            .from('public_profiles')
            .update({ unlocked_landmarks: merged, updated_at: new Date().toISOString() })
            .eq('user_id', userId);
          if (currentProfile?.userId !== userId) return null;
          if (!lmErr) currentProfile.unlockedLandmarks = merged;
        }
        if (solvedQuestionId) {
          await supabase.from('solved_questions').upsert(
            { user_id: userId, question_id: solvedQuestionId, first_try_correct: Boolean(firstTryCorrect) },
            { onConflict: 'user_id,question_id' }
          );
        }
        if (currentProfile?.userId !== userId) return null;
        const { data: existing } = await supabase
          .from('weekly_stats')
          .select('*')
          .eq('week_key', weekKey)
          .eq('user_id', userId)
          .maybeSingle();

        if (currentProfile?.userId !== userId) return null;
        const prevActiveDate = maxDateKey(currentProfile.lastBlitzDate, existing?.daily_board_date);
        if (hadActivity && (prevActiveDate !== dateKey || (currentProfile.streakDays || 0) === 0)) {
          const streakInputDate = prevActiveDate === dateKey && (currentProfile.streakDays || 0) === 0 ? null : prevActiveDate;
          const streakNext = advanceStreak(
            { streakDays: currentProfile.streakDays, lastBlitzDate: streakInputDate, freezeUsedWeek: currentProfile.freezeUsedWeek },
            dateKey,
            weekKey
          );
          const { error: sErr } = await supabase
            .from('public_profiles')
            .update({
              streak_days: streakNext.streakDays,
              freeze_used_week: streakNext.freezeUsedWeek,
              updated_at: new Date().toISOString(),
            })
            .eq('user_id', userId);
          if (currentProfile?.userId !== userId) return null;
          if (!sErr) {
            currentProfile = {
              ...currentProfile,
              streakDays: streakNext.streakDays,
              freezeUsedWeek: streakNext.freezeUsedWeek,
            };
          }
        }

        const capped = clampDailyBoardPoints(
          { dailyBoardDate: existing?.daily_board_date, dailyBoardPoints: existing?.daily_board_points || 0 },
          dateKey,
          pointsDelta
        );
        const { count: solvedTotal } = await supabase
          .from('solved_questions')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId);

        if (currentProfile?.userId !== userId) return null;
        const { error: wErr } = await supabase.from('weekly_stats').upsert(
          {
            week_key: weekKey,
            user_id: userId,
            class_code: currentProfile.classCode,
            league_group: existing?.league_group || 1,
            weekly_points: (existing?.weekly_points || 0) + capped.granted,
            helper_points: (existing?.helper_points || 0) + Math.max(0, Math.floor(helperDelta) || 0),
            unique_correct_count: solvedTotal ?? existing?.unique_correct_count ?? 0,
            daily_board_points: capped.dailyBoardPoints,
            daily_board_date: capped.dailyBoardDate,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'week_key,user_id' }
        );
        if (wErr) return null;
        return capped;
      } catch {
        return null;
      }
    }

    const store = readLocalStore();
    const acct = store.accounts[userId];
    if (!acct) return null;

    if (Array.isArray(unlockedLandmarks) && unlockedLandmarks.length) {
      acct.unlockedLandmarks = Array.from(new Set([...(acct.unlockedLandmarks || []), ...unlockedLandmarks]));
    }
    const solved = new Set(store.solvedQuestions[userId] || []);
    if (solvedQuestionId) solved.add(solvedQuestionId);
    store.solvedQuestions[userId] = Array.from(solved);

    const w = ensureLocalWeeklyRow(store, acct, weekKey);
    const prevActiveDate = maxDateKey(acct.lastBlitzDate, maxDateKey(acct.lastActiveDate, w.dailyBoardDate));
    if (hadActivity && (prevActiveDate !== dateKey || (acct.streakDays || 0) === 0)) {
      const streakInputDate = prevActiveDate === dateKey && (acct.streakDays || 0) === 0 ? null : prevActiveDate;
      const streakNext = advanceStreak(
        { streakDays: acct.streakDays, lastBlitzDate: streakInputDate, freezeUsedWeek: acct.freezeUsedWeek },
        dateKey,
        weekKey
      );
      acct.streakDays = streakNext.streakDays;
      acct.freezeUsedWeek = streakNext.freezeUsedWeek;
      acct.lastActiveDate = dateKey;
    }

    const capped = clampDailyBoardPoints(w, dateKey, pointsDelta);
    w.weeklyPoints += capped.granted;
    w.dailyBoardDate = capped.dailyBoardDate;
    w.dailyBoardPoints = capped.dailyBoardPoints;
    w.helperPoints += Math.max(0, Math.floor(helperDelta) || 0);
    w.uniqueCorrectCount = solved.size;

    writeLocalStore(store);
    currentProfile = { ...acct };
    return capped;
  };
  activityQueue = activityQueue.then(run, run);
  return activityQueue;
}

export function saveCloudGame(gameState) {
  if (!supabase || !currentProfile || !gameState) return Promise.resolve(false);
  const userId = currentProfile.userId;
  const snapshot = structuredClone(gameState);
  const run = async () => {
    try {
      if (currentProfile?.userId !== userId) return false;
      const { error } = await supabase.from('cloud_saves').upsert(
        { user_id: userId, save_version: 4, payload: snapshot, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
      return !error;
    } catch {
      return false;
    }
  };
  cloudSaveQueue = cloudSaveQueue.then(run, run);
  return cloudSaveQueue;
}

export async function loadCloudGame() {
  if (!supabase || !currentProfile) return null;
  const userId = currentProfile.userId;
  try {
    await cloudSaveQueue;
    if (currentProfile?.userId !== userId) return null;
    const { data, error } = await supabase
      .from('cloud_saves')
      .select('payload, updated_at')
      .eq('user_id', currentProfile.userId)
      .maybeSingle();
    if (currentProfile?.userId !== userId || error || !data?.payload) return null;
    return { payload: data.payload, updatedAt: data.updated_at || null };
  } catch {
    return null;
  }
}

/**
 * 讀取四大正向週榜：班級榮譽共創榜、本週小聯盟、校園神隊友、百景探索榜。
 */
export async function fetchLeaderboards() {
  const now = new Date();
  const weekKey = getTaipeiWeekKey(now);
  const countdown = getNextMondayCountdown(now);
  let entries = [];
  let fetchError = null;

  let supabaseClassBoard = null;
  if (supabase) {
    const [{ data, error }, { data: clsData, error: clsErr }] = await Promise.all([
      supabase
        .from('v_weekly_individual_board')
        .select('*')
        .eq('week_key', weekKey)
        .order('weekly_points', { ascending: false })
        .limit(120),
      supabase
        .from('v_weekly_class_honor_board')
        .select('*')
        .eq('week_key', weekKey)
        .order('honor_score', { ascending: false }),
    ]);
    if (error || clsErr) fetchError = (error || clsErr).message || '排行榜資料載入失敗';
    if (!error && Array.isArray(data)) {
      entries = data
        .map(r => ({
          userId: r.user_id,
          classCode: r.class_code,
          nickname: r.nickname,
          heroId: sanitizeHeroId(r.hero_id),
          streakDays: r.streak_days || 0,
          weeklyPoints: r.weekly_points || 0,
          helperPoints: r.helper_points || 0,
          uniqueCorrectCount: r.unique_correct_count || 0,
          landmarkCount: r.landmark_count || 0,
          unlockedLandmarks: Array.from({ length: r.landmark_count || 0 }, (_, i) => `lm-${i}`),
          leagueGroup: r.league_group || 1,
        }))
        .filter(r => !isTestLeaderboardEntry(r));
    }
    if (!clsErr && Array.isArray(clsData)) {
      const rawTotal = Array.isArray(data) ? data.length : 0;
      if (rawTotal > 0 && rawTotal < 120) {
        supabaseClassBoard = computeClassHonorBoard(entries, currentProfile?.classCode || null);
      } else {
        const cleanedClasses = clsData
          .filter(c => c?.class_code && !TEST_LEADERBOARD_CLASS_CODES.has(String(c.class_code).trim()) && ((c.avg_points || 0) > 0 || (c.unique_landmarks || 0) > 0))
          .map(c => ({
            classCode: c.class_code,
            activeCount: c.active_count || 0,
            avgPoints: c.avg_points || 0,
            uniqueLandmarks: c.unique_landmarks || 0,
            honorScore: c.honor_score || 0,
            isMyClass: Boolean(currentProfile?.classCode && c.class_code === currentProfile.classCode),
          }));
        supabaseClassBoard = assignCompetitionRanks(cleanedClasses, c => c.honorScore);
      }
    }
  } else {
    const store = readLocalStore();
    const localUsers = Object.values(store.accounts).map(acct => {
      const w = store.weeklyStats[`${weekKey}:${acct.userId}`] || {};
      return {
        userId: acct.userId,
        classCode: acct.classCode,
        nickname: acct.nickname,
        heroId: sanitizeHeroId(acct.heroId),
        streakDays: acct.streakDays || 0,
        weeklyPoints: w.weeklyPoints || 0,
        helperPoints: w.helperPoints || 0,
        uniqueCorrectCount: w.uniqueCorrectCount || (store.solvedQuestions[acct.userId] || []).length,
        unlockedLandmarks: Array.isArray(acct.unlockedLandmarks) ? acct.unlockedLandmarks : [],
        leagueGroup: w.leagueGroup || 1,
      };
    });
    entries = [...SEEDED_PEERS, ...localUsers];
  }

  const myUserId = currentProfile?.userId || null;
  const myClassCode = currentProfile?.classCode || null;
  const classBoard = supabaseClassBoard || computeClassHonorBoard(entries, myClassCode);
  const leagueBoard = computeWeeklyLeague(entries, myUserId);
  const helperBoard = computeHelperBoard(entries, myUserId);
  const explorerBoard = computeExplorerBoard(entries, QUESTION_BANK.length, myUserId);

  const myLeagueRow = leagueBoard.find(r => r.isMe) || null;
  const myClassRow = classBoard.find(r => r.isMyClass) || null;

  return {
    mode: getOnlineMode(),
    fetchError,
    weekKey,
    countdown,
    totalQuestions: QUESTION_BANK.length,
    classBoard,
    leagueBoard,
    helperBoard,
    explorerBoard,
    myRankSummary: currentProfile
      ? {
          nickname: currentProfile.nickname,
          classCode: currentProfile.classCode,
          streakDays: currentProfile.streakDays || 0,
          leagueRank: myLeagueRow?.rank || null,
          weeklyPoints: myLeagueRow?.weeklyPoints || 0,
          classRank: myClassRow?.rank || null,
          classScore: myClassRow?.honorScore || null,
        }
      : null,
  };
}
