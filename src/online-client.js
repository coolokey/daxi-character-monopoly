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
  computeClassHonorBoard,
  computeWeeklyLeague,
  computeHelperBoard,
  computeExplorerBoard,
  isTestLeaderboardEntry,
} from './online-logic.js';

const STORAGE_KEY = 'daxi-online-v1';
const PENDING_OAUTH_KEY = 'daxi-online-pending-oauth';
const VALID_HERO_IDS = new Set(HEROES.map(h => h.id));

async function hashLocalPin(userId, pin) {
  const input = `daxi-local-pin-v1:${userId}:${pin}`;
  try {
    if (globalThis.crypto?.subtle && typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // 略過，改用備援雜湊
  }
  let h1 = 2166136261;
  let h2 = 33554467;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ (ch + i), 2246822519);
  }
  return `f-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

export function validateClassPinInput({ classCode, seatNo, pin, nickname } = {}) {
  const fields = {};
  const missingLabels = [];
  const formatErrors = [];
  const rawCls = String(classCode ?? '').trim();
  const rawSeat = String(seatNo ?? '').trim();
  const rawPin = String(pin ?? '').trim();
  const rawNick = String(nickname ?? '').trim();

  const cls = validateClassCode(rawCls);
  if (!cls) {
    if (!rawCls) {
      missingLabels.push('班級');
      fields.classCode = '請填寫 3 碼班級';
    } else {
      fields.classCode = '班級須為 7xx／8xx／9xx 的 3 碼數字（例：803）';
      formatErrors.push(fields.classCode);
    }
  }

  const seat = validateSeatNo(rawSeat);
  if (!seat) {
    if (!rawSeat) {
      missingLabels.push('座號');
      fields.seatNo = '請填寫 1～45 座號';
    } else {
      fields.seatNo = '座號請填入 1～45 之間的整數';
      formatErrors.push(fields.seatNo);
    }
  }

  const validPin = validatePin(rawPin);
  if (!validPin) {
    if (!rawPin) {
      missingLabels.push('4 碼 PIN');
      fields.pin = '請設定 4 位數字 PIN';
    } else {
      fields.pin = 'PIN 碼須為 4 位數字（例：2468）';
      formatErrors.push(fields.pin);
    }
  }

  const nick = validateNickname(rawNick);
  if (!nick) {
    if (!rawNick) {
      missingLabels.push('排行榜暱稱');
      fields.nickname = '請填寫排行榜暱稱';
    } else {
      fields.nickname = '暱稱請輸入 1～16 個有效字元';
      formatErrors.push(fields.nickname);
    }
  }

  const messages = [];
  if (missingLabels.length) messages.push(`請填寫以下必填欄位：${missingLabels.join('、')}`);
  for (const msg of formatErrors) messages.push(msg);

  return {
    ok: messages.length === 0,
    cls,
    seat,
    validPin,
    nick,
    fields,
    message: messages.join('；'),
  };
}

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

const supabase = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce' },
    })
  : null;

const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 15 * 60 * 1000;

let onlineDepsOverride = null;
export function configureOnlineClientDeps(overrides = null) {
  onlineDepsOverride = overrides;
}
function activeSupabase() {
  return onlineDepsOverride && 'supabase' in onlineDepsOverride ? onlineDepsOverride.supabase : supabase;
}
function activeProfile() {
  return onlineDepsOverride && 'profile' in onlineDepsOverride ? onlineDepsOverride.profile : currentProfile;
}
function setActiveProfile(next) {
  if (onlineDepsOverride && 'profile' in onlineDepsOverride) {
    onlineDepsOverride.profile = next;
  } else {
    currentProfile = next;
  }
}
function isMissingRpcOrFnError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  const status = Number(error.status || error?.context?.status || 0);
  return (
    code === 'PGRST202'
    || code === '42883'
    || status === 404
    || /Could not find the function|does not exist|not found/i.test(msg)
  );
}

let currentProfile = null;
let activityQueue = Promise.resolve();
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
  return activeSupabase();
}

function sanitizeHeroId(heroId) {
  return VALID_HERO_IDS.has(heroId) ? heroId : HEROES[0].id;
}

function defaultLocalStore() {
  return {
    activeUserId: null,
    accounts: {},
    pinAttempts: {},
    weeklyStats: {},
    blitzRuns: {},
    guestBlitzRuns: {},
    solvedQuestions: {},
  };
}

function readLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultLocalStore();
    const parsed = JSON.parse(raw);
    return {
      activeUserId: parsed.activeUserId || null,
      accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
      pinAttempts: parsed.pinAttempts && typeof parsed.pinAttempts === 'object' ? parsed.pinAttempts : {},
      weeklyStats: parsed.weeklyStats && typeof parsed.weeklyStats === 'object' ? parsed.weeklyStats : {},
      blitzRuns: parsed.blitzRuns && typeof parsed.blitzRuns === 'object' ? parsed.blitzRuns : {},
      guestBlitzRuns: parsed.guestBlitzRuns && typeof parsed.guestBlitzRuns === 'object' ? parsed.guestBlitzRuns : {},
      solvedQuestions: parsed.solvedQuestions && typeof parsed.solvedQuestions === 'object' ? parsed.solvedQuestions : {},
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
  return activeSupabase() ? 'supabase' : 'local';
}

export function getProfile() {
  const prof = activeProfile();
  return prof ? { ...prof } : null;
}

async function ensureSupabaseProfile(user, fallbackMeta = {}) {
  const sb = activeSupabase();
  const weekKey = getTaipeiWeekKey();
  const desiredClass = validateClassCode(fallbackMeta.classCode);
  const desiredNick = validateNickname(fallbackMeta.nickname || user.user_metadata?.full_name || '');
  const desiredHero = fallbackMeta.heroId ? sanitizeHeroId(fallbackMeta.heroId) : null;

  if (fallbackMeta.explicitUpdate || desiredClass || desiredNick) {
    const { data: rpcData, error: rpcErr } = await sb.rpc('ensure_student_profile_atomic', {
      p_class_code: desiredClass || '803',
      p_seat_no: validateSeatNo(fallbackMeta.seatNo) || 1,
      p_nickname: desiredNick || '大溪探險家',
      p_hero_id: desiredHero || 'basketball-ace',
      p_auth_mode: fallbackMeta.authMode || 'google',
    });
    if (!rpcErr && rpcData?.ok && rpcData.profile) {
      return normalizeRemoteProfile(rpcData.profile, fallbackMeta.authMode || rpcData.auth_mode || 'google');
    }
    if (rpcErr && !isMissingRpcOrFnError(rpcErr)) throw rpcErr;
  }

  const { data: existing, error } = await sb
    .from('public_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;

  if (existing) {
    let row = existing;
    if (fallbackMeta.explicitUpdate) {
      const nextClass = validateClassCode(fallbackMeta.classCode) || existing.class_code;
      const nextNick = validateNickname(fallbackMeta.nickname) || existing.nickname;
      const nextHero = fallbackMeta.heroId ? sanitizeHeroId(fallbackMeta.heroId) : existing.hero_id;
      if (nextClass !== existing.class_code || nextNick !== existing.nickname || nextHero !== existing.hero_id) {
        const { data: updated, error: upErr } = await sb
          .from('public_profiles')
          .update({ class_code: nextClass, nickname: nextNick, hero_id: nextHero, updated_at: new Date().toISOString() })
          .eq('user_id', user.id)
          .select('*')
          .single();
        if (!upErr && updated) row = updated;
      }
    }
    await sb.from('weekly_stats').upsert(
      { week_key: weekKey, user_id: user.id, class_code: row.class_code, league_group: 1 },
      { onConflict: 'week_key,user_id', ignoreDuplicates: true }
    );
    return normalizeRemoteProfile(row, fallbackMeta.authMode || 'google');
  }

  const classCode = desiredClass || '803';
  const nickname = desiredNick || '大溪探險家';
  const heroId = desiredHero || HEROES[0].id;
  const payload = {
    user_id: user.id,
    class_code: classCode,
    nickname,
    hero_id: heroId,
  };
  const { data: created, error: insertErr } = await sb
    .from('public_profiles')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .single();
  if (insertErr) throw insertErr;

  await sb.from('private_student_meta').upsert(
    { user_id: user.id, seat_no: fallbackMeta.seatNo || 1, auth_mode: fallbackMeta.authMode || 'google' },
    { onConflict: 'user_id' }
  );
  await sb.from('weekly_stats').upsert(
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
          pending = JSON.parse(localStorage.getItem(PENDING_OAUTH_KEY) || '{}');
          localStorage.removeItem(PENDING_OAUTH_KEY);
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
    return { mode: 'supabase', profile: getProfile(), authError };
  }

  const store = readLocalStore();
  currentProfile = store.activeUserId && store.accounts[store.activeUserId]
    ? { ...store.accounts[store.activeUserId] }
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
      localStorage.setItem(PENDING_OAUTH_KEY, JSON.stringify({ classCode: cls, nickname: nick, heroId: cleanHero, authMode: 'google' }));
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
  store.activeUserId = userId;
  ensureLocalWeeklyRow(store, account, getTaipeiWeekKey());
  writeLocalStore(store);
  currentProfile = { ...account };
  return { redirected: false, profile: getProfile() };
}

async function parseFunctionError(error) {
  const ctx = error?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body && typeof body === 'object') {
        return { status: ctx.status || error?.status || 0, ...body };
      }
    } catch {
      // ignore non-json response
    }
  }
  return { status: error?.status || 0, message: error?.message || null, reason: null };
}

/**
 * 班級＋座號＋4 碼 PIN 雙軌免信箱登入 / 自動建檔（支援 Edge Function 5 次錯鎖 15 分鐘與本機雜湊）。
 */
export async function signInWithClassPin({ classCode, seatNo, pin, nickname, heroId = HEROES[0].id } = {}) {
  const checked = validateClassPinInput({ classCode, seatNo, pin, nickname });
  if (!checked.ok) {
    const err = new Error(checked.message || '請檢查班級、座號、4 碼 PIN 與暱稱。');
    err.fieldErrors = checked.fields;
    throw err;
  }
  const { cls, seat, validPin, nick } = checked;

  const cleanHero = sanitizeHeroId(heroId);
  const sb = activeSupabase();

  if (sb) {
    let authUser = null;
    let handledByEdge = false;
    if (sb.functions && typeof sb.functions.invoke === 'function') {
      const { data: fnData, error: fnErr } = await sb.functions.invoke('class-pin-auth', {
        body: { action: 'signin', classCode: cls, seatNo: seat, pin: validPin, nickname: nick, heroId: cleanHero },
      });
      if (!fnErr && fnData?.ok && fnData.session?.access_token) {
        handledByEdge = true;
        await sb.auth.setSession({
          access_token: fnData.session.access_token,
          refresh_token: fnData.session.refresh_token,
        });
        authUser = fnData.user || fnData.session.user;
      } else if (!fnErr && fnData && fnData.ok === false) {
        const err = new Error(fnData.message || '登入失敗，請確認 PIN 碼。');
        err.reason = fnData.reason;
        throw err;
      } else if (fnErr) {
        const parsed = await parseFunctionError(fnErr);
        const isNotDeployed = parsed.status === 404
          || /Requested function was not found|Failed to send a request to the Edge Function/i.test(String(fnErr.message || ''));
        if (!isNotDeployed) {
          const err = new Error(parsed.message || 'PIN 驗證失敗，請稍後再試。');
          err.reason = parsed.reason;
          throw err;
        }
      }
    }

    if (!handledByEdge) {
      const creds = buildClassPinCredentials(cls, seat, validPin);
      const signInRes = await sb.auth.signInWithPassword({ email: creds.email, password: creds.password });
      if (!signInRes.error && signInRes.data?.user) {
        authUser = signInRes.data.user;
      } else {
        const signUpRes = await sb.auth.signUp({ email: creds.email, password: creds.password });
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
    }

    if (!authUser) throw new Error('無法建立帳號，請稍後再試。');
    const prof = await ensureSupabaseProfile(authUser, {
      classCode: cls,
      seatNo: seat,
      nickname: nick,
      heroId: cleanHero,
      explicitUpdate: true,
      authMode: 'class-pin',
    });
    setActiveProfile(prof);
    return getProfile();
  }

  const store = readLocalStore();
  const userId = `local-c${cls}s${String(seat).padStart(2, '0')}`;
  const attempt = store.pinAttempts[userId];
  const nowMs = Date.now();
  if (attempt?.lockedUntil && attempt.lockedUntil > nowMs) {
    const mins = Math.max(1, Math.ceil((attempt.lockedUntil - nowMs) / 60000));
    const err = new Error(`PIN 碼連續錯誤 ${PIN_MAX_ATTEMPTS} 次，帳號已暫時鎖定（約剩 ${mins} 分鐘），請稍後再試或請老師協助重設。`);
    err.reason = 'pin_locked';
    throw err;
  }

  const pinHash = await hashLocalPin(userId, validPin);
  const existing = store.accounts[userId];
  if (existing) {
    const matchesHash = existing.pinHash ? existing.pinHash === pinHash : true;
    const matchesLegacy = existing.pin ? existing.pin === validPin : true;
    if ((existing.pinHash && !matchesHash) || (!existing.pinHash && existing.pin && !matchesLegacy)) {
      const prevFails = (attempt?.lockedUntil && attempt.lockedUntil <= nowMs) ? 0 : (Number(attempt?.failCount) || 0);
      const nextFails = prevFails + 1;
      const lockedUntil = nextFails >= PIN_MAX_ATTEMPTS ? nowMs + PIN_LOCK_MS : null;
      store.pinAttempts[userId] = { failCount: nextFails, lockedUntil, lastAttemptAt: nowMs };
      writeLocalStore(store);
      if (lockedUntil) {
        const err = new Error(`PIN 碼連續錯誤 ${PIN_MAX_ATTEMPTS} 次，帳號已暫時鎖定 15 分鐘，請稍後再試或請老師協助重設 PIN。`);
        err.reason = 'pin_locked';
        throw err;
      }
      const left = PIN_MAX_ATTEMPTS - nextFails;
      const err = new Error(`此班級座號已經註冊過，PIN 碼不相符喔！（還可嘗試 ${left} 次）`);
      err.reason = 'wrong_pin';
      throw err;
    }
  }
  delete store.pinAttempts[userId];
  const baseAccount = existing
    ? { ...existing, pinHash, nickname: nick, heroId: cleanHero, classCode: cls, seatNo: seat, authMode: 'class-pin' }
    : {
        userId,
        classCode: cls,
        seatNo: seat,
        pinHash,
        nickname: nick,
        heroId: cleanHero,
        streakDays: 0,
        lastBlitzDate: null,
        freezeUsedWeek: null,
        gachaCoins: 0,
        unlockedLandmarks: [],
        authMode: 'class-pin',
      };
  delete baseAccount.pin;
  const account = baseAccount;
  store.accounts[userId] = account;
  store.activeUserId = userId;
  ensureLocalWeeklyRow(store, account, getTaipeiWeekKey());
  writeLocalStore(store);
  setActiveProfile({ ...account });
  return getProfile();
}

export async function checkIsTeacher() {
  const prof = activeProfile();
  if (!prof) return false;
  const sb = activeSupabase();
  if (sb) {
    try {
      const { data, error } = await sb.rpc('check_teacher_role');
      if (error) return false;
      return Boolean(data);
    } catch {
      return false;
    }
  }
  return Boolean(prof.isTeacher);
}

export async function teacherResetStudentPin({ classCode, seatNo, newPin } = {}) {
  const cls = validateClassCode(classCode);
  const seat = validateSeatNo(seatNo);
  const validPin = validatePin(newPin);
  if (!cls || !seat || !validPin) {
    throw new Error('請輸入正確的學生班級（如 803）、座號（1～45）與新 4 碼 PIN。');
  }
  const sb = activeSupabase();
  if (sb) {
    if (!sb.functions || typeof sb.functions.invoke !== 'function') {
      throw new Error('目前環境未啟用 Edge Function 教師重設服務。');
    }
    const { data, error } = await sb.functions.invoke('class-pin-auth', {
      body: { action: 'teacher_reset', classCode: cls, seatNo: seat, newPin: validPin },
    });
    if (error) {
      const parsed = await parseFunctionError(error);
      throw new Error(parsed.message || error.message || '無法重設學生 PIN');
    }
    if (!data?.ok) {
      throw new Error(data?.message || '無法重設學生 PIN');
    }
    return data;
  }

  const prof = activeProfile();
  if (!prof?.isTeacher) {
    throw new Error('只有授權教師帳號可以重設學生 PIN。');
  }
  const store = readLocalStore();
  const targetId = `local-c${cls}s${String(seat).padStart(2, '0')}`;
  const acct = store.accounts[targetId];
  if (!acct) {
    throw new Error(`找不到 ${cls} 班 ${seat} 號的已註冊帳號。`);
  }
  acct.pinHash = await hashLocalPin(targetId, validPin);
  delete acct.pin;
  delete store.pinAttempts[targetId];
  writeLocalStore(store);
  return { ok: true, classCode: cls, seatNo: seat, message: `已重設 ${cls} 班 ${seat} 號 PIN 碼並解除登入鎖定` };
}

export async function signOut() {
  const sb = activeSupabase();
  if (sb) {
    await sb.auth.signOut();
  } else {
    const store = readLocalStore();
    store.activeUserId = null;
    writeLocalStore(store);
  }
  setActiveProfile(null);
}

export function hasCompletedTodayBlitz(dateKey = getTaipeiDateKey()) {
  const prof = activeProfile();
  const sb = activeSupabase();
  if (prof) {
    if (prof.lastBlitzDate === dateKey) return true;
    if (!sb) {
      const store = readLocalStore();
      return Boolean(store.blitzRuns[`${dateKey}:${prof.userId}`]);
    }
    return false;
  }
  const store = readLocalStore();
  return Boolean(store.guestBlitzRuns[dateKey]);
}

/**
 * 取得今日 3 題快閃賽題目與當日打卡狀態（訪客改從 localStorage 讀取同日進度）。
 */
export async function getTodayBlitz() {
  const now = new Date();
  const dateKey = getTaipeiDateKey(now);
  const weekKey = getTaipeiWeekKey(now);
  const questions = pickDailyBlitzQuestions(dateKey, QUESTION_BANK);
  let completedRun = null;
  const prof = activeProfile();
  const sb = activeSupabase();

  if (prof) {
    if (sb) {
      const { data } = await sb
        .from('daily_blitz_runs')
        .select('*')
        .eq('user_id', prof.userId)
        .eq('blitz_date', dateKey)
        .maybeSingle();
      if (data) completedRun = data;
    } else {
      const store = readLocalStore();
      completedRun = store.blitzRuns[`${dateKey}:${prof.userId}`] || null;
    }
  } else {
    const store = readLocalStore();
    completedRun = store.guestBlitzRuns[dateKey] || null;
  }

  return {
    dateKey,
    weekKey,
    questions,
    completedRun,
    canPlay: !completedRun,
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
  const prof = activeProfile();
  const sb = activeSupabase();

  if (!prof) {
    const store = readLocalStore();
    if (store.guestBlitzRuns[dateKey]) {
      throw new Error('今天已經完成每日 3 題快閃打卡囉！明天再來挑戰新題目！');
    }
    store.guestBlitzRuns[dateKey] = {
      blitzDate: dateKey,
      questionIds,
      firstTryCorrect: scored.firstTryCount,
      elapsedMs: scored.totalElapsedMs,
      pointsAwarded: scored.points,
      coinsAwarded: scored.coins,
      completedAt: now.toISOString(),
    };
    writeLocalStore(store);
    return {
      guest: true,
      dateKey,
      weekKey,
      coinsAwarded: scored.coins,
      pointsAwarded: scored.points,
      firstTryCount: scored.firstTryCount,
      streakDays: 0,
      usedFreeze: false,
    };
  }

  const streakNext = advanceStreak(prof, dateKey, weekKey);
  if (streakNext.alreadyDone) {
    throw new Error('今天已經完成每日 3 題快閃打卡囉！');
  }

  if (sb) {
    const { data: rpcData, error: rpcErr } = await sb.rpc('submit_daily_blitz_atomic', {
      p_question_ids: questionIds,
      p_first_try_count: scored.firstTryCount,
      p_elapsed_ms: scored.totalElapsedMs,
      p_first_try_results: Array.isArray(firstTryResults) ? firstTryResults.map(Boolean) : null,
    });
    if (!rpcErr) {
      if (!rpcData?.ok) {
        if (rpcData?.reason === 'already_completed_today') {
          throw new Error('今天已經完成每日 3 題快閃打卡囉！');
        }
        throw new Error(`無法結算今日快閃（${rpcData?.reason || 'unknown'}）`);
      }
      const nextProf = {
        ...prof,
        streakDays: rpcData.streak_days ?? streakNext.streakDays,
        lastBlitzDate: rpcData.date_key || dateKey,
        freezeUsedWeek: rpcData.used_freeze ? (rpcData.week_key || weekKey) : prof.freezeUsedWeek,
        gachaCoins: (prof.gachaCoins || 0) + (rpcData.coins_awarded ?? scored.coins),
      };
      setActiveProfile(nextProf);
      return {
        guest: false,
        dateKey: rpcData.date_key || dateKey,
        weekKey: rpcData.week_key || weekKey,
        coinsAwarded: rpcData.coins_awarded ?? scored.coins,
        pointsAwarded: rpcData.points_awarded ?? scored.points,
        firstTryCount: rpcData.first_try_count ?? scored.firstTryCount,
        streakDays: nextProf.streakDays,
        usedFreeze: Boolean(rpcData.used_freeze),
      };
    }
    if (!isMissingRpcOrFnError(rpcErr)) throw rpcErr;

    const { error: runErr } = await sb.from('daily_blitz_runs').insert({
      user_id: prof.userId,
      blitz_date: dateKey,
      question_ids: questionIds,
      first_try_correct: scored.firstTryCount,
      elapsed_ms: scored.totalElapsedMs,
      points_awarded: scored.points,
    });
    if (runErr) throw runErr;

    const solvedRows = questionIds.map((qid, i) => ({
      user_id: prof.userId,
      question_id: qid,
      first_try_correct: Array.isArray(firstTryResults) ? Boolean(firstTryResults[i]) : scored.firstTryCount > 0,
    }));
    if (solvedRows.length) {
      const { error: sqErr } = await sb.from('solved_questions').upsert(solvedRows, { onConflict: 'user_id,question_id' });
      if (sqErr) throw sqErr;
    }
    const { count: solvedTotal } = await sb
      .from('solved_questions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', prof.userId);

    const { error: profErr } = await sb
      .from('public_profiles')
      .update({
        streak_days: streakNext.streakDays,
        last_blitz_date: dateKey,
        freeze_used_week: streakNext.freezeUsedWeek,
        gacha_coins: (prof.gachaCoins || 0) + scored.coins,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', prof.userId);
    if (profErr) throw profErr;

    const { data: existingWeek } = await sb
      .from('weekly_stats')
      .select('*')
      .eq('week_key', weekKey)
      .eq('user_id', prof.userId)
      .maybeSingle();

    const { error: weekErr } = await sb.from('weekly_stats').upsert(
      {
        week_key: weekKey,
        user_id: prof.userId,
        class_code: prof.classCode,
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

    const updatedProf = {
      ...prof,
      streakDays: streakNext.streakDays,
      lastBlitzDate: dateKey,
      freezeUsedWeek: streakNext.freezeUsedWeek,
      gachaCoins: (prof.gachaCoins || 0) + scored.coins,
    };
    setActiveProfile(updatedProf);
    return {
      guest: false,
      dateKey,
      weekKey,
      coinsAwarded: scored.coins,
      pointsAwarded: scored.points,
      firstTryCount: scored.firstTryCount,
      streakDays: updatedProf.streakDays,
      usedFreeze: streakNext.usedFreeze,
    };
  }

  const store = readLocalStore();
  const runKey = `${dateKey}:${prof.userId}`;
  if (store.blitzRuns[runKey]) {
    throw new Error('今天已經完成每日 3 題快閃打卡囉！');
  }
  store.blitzRuns[runKey] = {
    blitzDate: dateKey,
    questionIds,
    firstTryCorrect: scored.firstTryCount,
    elapsedMs: scored.totalElapsedMs,
    pointsAwarded: scored.points,
  };

  const solved = new Set(store.solvedQuestions[prof.userId] || []);
  for (const qid of questionIds) solved.add(qid);
  store.solvedQuestions[prof.userId] = Array.from(solved);

  const acct = store.accounts[prof.userId];
  acct.streakDays = streakNext.streakDays;
  acct.lastBlitzDate = dateKey;
  acct.freezeUsedWeek = streakNext.freezeUsedWeek;
  acct.gachaCoins = (acct.gachaCoins || 0) + scored.coins;

  const w = ensureLocalWeeklyRow(store, acct, weekKey);
  w.weeklyPoints += scored.points;
  w.uniqueCorrectCount = solved.size;

  writeLocalStore(store);
  setActiveProfile({ ...acct });

  return {
    guest: false,
    dateKey,
    weekKey,
    coinsAwarded: scored.coins,
    pointsAwarded: scored.points,
    firstTryCount: scored.firstTryCount,
    streakDays: acct.streakDays,
    usedFreeze: streakNext.usedFreeze,
  };
}

/**
 * 記錄主棋盤學習與互助事件（以佇列序列化並優先透過後端原子 RPC 驗證；訪客自動跳過）。
 */
export function recordBoardActivity(opts = {}) {
  const run = async () => {
    const {
      pointsDelta = 0,
      helperDelta = 0,
      solvedQuestionId = null,
      firstTryCorrect = true,
      unlockedLandmarks = null,
    } = opts;
    const prof = activeProfile();
    if (!prof) return null;
    const now = new Date();
    const dateKey = getTaipeiDateKey(now);
    const weekKey = getTaipeiWeekKey(now);
    const sb = activeSupabase();

    if (sb) {
      try {
        const { data: rpcData, error: rpcErr } = await sb.rpc('record_board_activity_atomic', {
          p_points_delta: pointsDelta,
          p_helper_delta: helperDelta,
          p_solved_question_id: solvedQuestionId,
          p_first_try: Boolean(firstTryCorrect),
          p_unlocked_landmarks: Array.isArray(unlockedLandmarks) ? unlockedLandmarks : null,
        });
        if (!rpcErr && rpcData?.ok) {
          if (Array.isArray(rpcData.unlockedLandmarks)) {
            setActiveProfile({ ...prof, unlockedLandmarks: rpcData.unlockedLandmarks });
          }
          return {
            granted: rpcData.granted,
            dailyBoardPoints: rpcData.dailyBoardPoints,
            dailyBoardDate: rpcData.dailyBoardDate,
            capped: Boolean(rpcData.capped),
          };
        }
        if (rpcErr && !isMissingRpcOrFnError(rpcErr)) return null;

        if (Array.isArray(unlockedLandmarks) && unlockedLandmarks.length) {
          const merged = Array.from(new Set([...(prof.unlockedLandmarks || []), ...unlockedLandmarks]));
          const { error: lmErr } = await sb
            .from('public_profiles')
            .update({ unlocked_landmarks: merged, updated_at: new Date().toISOString() })
            .eq('user_id', prof.userId);
          if (!lmErr) setActiveProfile({ ...prof, unlockedLandmarks: merged });
        }
        if (solvedQuestionId) {
          await sb.from('solved_questions').upsert(
            { user_id: prof.userId, question_id: solvedQuestionId, first_try_correct: Boolean(firstTryCorrect) },
            { onConflict: 'user_id,question_id' }
          );
        }
        const { data: existing } = await sb
          .from('weekly_stats')
          .select('*')
          .eq('week_key', weekKey)
          .eq('user_id', prof.userId)
          .maybeSingle();

        const capped = clampDailyBoardPoints(
          { dailyBoardDate: existing?.daily_board_date, dailyBoardPoints: existing?.daily_board_points || 0 },
          dateKey,
          pointsDelta
        );
        const { count: solvedTotal } = await sb
          .from('solved_questions')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', prof.userId);

        const { error: wErr } = await sb.from('weekly_stats').upsert(
          {
            week_key: weekKey,
            user_id: prof.userId,
            class_code: prof.classCode,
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
    const acct = store.accounts[prof.userId];
    if (!acct) return null;

    if (Array.isArray(unlockedLandmarks) && unlockedLandmarks.length) {
      acct.unlockedLandmarks = Array.from(new Set([...(acct.unlockedLandmarks || []), ...unlockedLandmarks]));
    }
    const solved = new Set(store.solvedQuestions[prof.userId] || []);
    if (solvedQuestionId) solved.add(solvedQuestionId);
    store.solvedQuestions[prof.userId] = Array.from(solved);

    const w = ensureLocalWeeklyRow(store, acct, weekKey);
    const capped = clampDailyBoardPoints(w, dateKey, pointsDelta);
    w.weeklyPoints += capped.granted;
    w.dailyBoardDate = capped.dailyBoardDate;
    w.dailyBoardPoints = capped.dailyBoardPoints;
    w.helperPoints += Math.max(0, Math.floor(helperDelta) || 0);
    w.uniqueCorrectCount = solved.size;

    writeLocalStore(store);
    setActiveProfile({ ...acct });
    return capped;
  };
  activityQueue = activityQueue.then(run, run);
  return activityQueue;
}

export async function saveCloudGame(gameState, { expectedUpdatedAt = null, force = false } = {}) {
  const sb = activeSupabase();
  const prof = activeProfile();
  if (!sb || !prof || !gameState) return { ok: false, conflict: false, updatedAt: null };
  try {
    const { data: rpcData, error: rpcErr } = await sb.rpc('save_cloud_game_if_latest', {
      p_save_version: 4,
      p_payload: gameState,
      p_expected_updated_at: force ? null : expectedUpdatedAt,
    });
    if (!rpcErr && rpcData) {
      if (rpcData.conflict) {
        return {
          ok: false,
          conflict: true,
          serverUpdatedAt: rpcData.server_updated_at || null,
          serverPayload: rpcData.server_payload || null,
        };
      }
      return {
        ok: Boolean(rpcData.ok),
        conflict: false,
        updatedAt: rpcData.updated_at || new Date().toISOString(),
      };
    }
    if (rpcErr && !isMissingRpcOrFnError(rpcErr)) {
      return { ok: false, conflict: false, updatedAt: null };
    }

    const nowIso = new Date().toISOString();
    const { error } = await sb.from('cloud_saves').upsert(
      { user_id: prof.userId, save_version: 4, payload: gameState, updated_at: nowIso },
      { onConflict: 'user_id' }
    );
    return { ok: !error, conflict: false, updatedAt: error ? null : nowIso };
  } catch {
    return { ok: false, conflict: false, updatedAt: null };
  }
}

export async function loadCloudGame() {
  const sb = activeSupabase();
  const prof = activeProfile();
  if (!sb || !prof) return null;
  try {
    const { data, error } = await sb
      .from('cloud_saves')
      .select('payload, updated_at')
      .eq('user_id', prof.userId)
      .maybeSingle();
    if (error || !data?.payload) return null;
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
        .filter(e => !isTestLeaderboardEntry(e));
    }
    if (!clsErr && Array.isArray(clsData)) {
      const hasCompleteIndividualList = !error && Array.isArray(data) && data.length < 120;
      const activeClasses = new Set(
        entries
          .filter(
            e =>
              (Number(e.weeklyPoints) || 0) > 0
              || (Number(e.helperPoints) || 0) > 0
              || (Number(e.uniqueCorrectCount) || 0) > 0
              || (Number(e.landmarkCount) || 0) > 0
          )
          .map(e => e.classCode)
      );
      supabaseClassBoard = clsData
        .filter(c => {
          if (isTestLeaderboardEntry({ classCode: c.class_code, nickname: '' })) return false;
          if ((c.honor_score || 0) <= 0) return false;
          if (hasCompleteIndividualList && !activeClasses.has(c.class_code)) return false;
          return true;
        })
        .map((c, idx) => ({
          rank: idx + 1,
          classCode: c.class_code,
          activeCount: c.active_count || 0,
          avgPoints: c.avg_points || 0,
          uniqueLandmarks: c.unique_landmarks || 0,
          honorScore: c.honor_score || 0,
          isMyClass: Boolean(currentProfile?.classCode && c.class_code === currentProfile.classCode),
        }));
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

  const myRawEntry = myUserId ? entries.find(e => e.userId === myUserId) || null : null;
  const myLeagueRow = leagueBoard.find(r => r.isMe) || null;
  const myHelperRow = helperBoard.find(r => r.isMe) || null;
  const myExplorerRow = explorerBoard.find(r => r.isMe) || null;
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
          weeklyPoints: myLeagueRow?.weeklyPoints ?? myRawEntry?.weeklyPoints ?? 0,
          helperRank: myHelperRow?.rank || null,
          helperPoints: myHelperRow?.helperPoints ?? myRawEntry?.helperPoints ?? 0,
          explorerRank: myExplorerRow?.rank || null,
          uniqueCorrectCount: myExplorerRow?.uniqueCorrectCount ?? myRawEntry?.uniqueCorrectCount ?? 0,
          classRank: myClassRow?.rank || null,
          classScore: myClassRow?.honorScore ?? null,
        }
      : null,
  };
}
