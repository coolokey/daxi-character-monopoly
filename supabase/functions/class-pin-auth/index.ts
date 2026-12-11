// Supabase Edge Function: class-pin-auth
// 問題 #21：班級＋座號＋4 碼 PIN 帳號保護（錯誤 5 次鎖定 15 分鐘＋教師授權重設學生 PIN）
// 部署前需先套用 supabase/migrations/20261211_batch2_security_hardening.sql
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function validateClassCode(code: unknown): string | null {
  const s = String(code ?? '').trim();
  return /^[789][0-9]{2}$/.test(s) ? s : null;
}

function validateSeatNo(seat: unknown): number | null {
  const n = Number(seat);
  return Number.isInteger(n) && n >= 1 && n <= 45 ? n : null;
}

function validatePin(pin: unknown): string | null {
  const s = String(pin ?? '').trim();
  return /^\d{4}$/.test(s) ? s : null;
}

function buildCredentials(cls: string, seat: number, pin: string) {
  const seatStr = String(seat).padStart(2, '0');
  return {
    subjectKey: `c${cls}-s${seatStr}`,
    email: `c${cls}s${seatStr}@daxi-pin.app`,
    password: `daxi-pin-v1:${cls}:${seatStr}:${pin}`,
  };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, reason: 'method_not_allowed', message: '請使用 POST 呼叫' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, reason: 'server_misconfigured', message: '伺服器缺少環境變數' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const authClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ ok: false, reason: 'invalid_json', message: '請求格式錯誤' }, 400);
  }

  const action = String(payload.action || 'signin');

  if (action === 'teacher_reset') {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ ok: false, reason: 'unauthorized', message: '請先登入教師帳號' }, 401);
    }
    const { data: userRes, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userRes?.user) {
      return jsonResponse({ ok: false, reason: 'unauthorized', message: '教師登入憑證無效或已過期' }, 401);
    }

    const cls = validateClassCode(payload.classCode);
    const seat = validateSeatNo(payload.seatNo);
    const newPin = validatePin(payload.newPin);
    if (!cls || !seat || !newPin) {
      return jsonResponse({ ok: false, reason: 'invalid_input', message: '請輸入正確的班級（7xx/8xx/9xx）、座號（1～45）與 4 碼新 PIN' }, 400);
    }

    const { data: auditRes, error: auditErr } = await adminClient.rpc('_pin_record_teacher_reset', {
      p_teacher_uid: userRes.user.id,
      p_class_code: cls,
      p_seat_no: seat,
    });
    if (auditErr || !auditRes?.ok) {
      const status = auditRes?.reason === 'not_teacher' ? 403 : 400;
      return jsonResponse({
        ok: false,
        reason: auditRes?.reason || 'forbidden',
        message: '只有教師授權帳號可以重設學生 PIN 與解除鎖定',
      }, status);
    }

    const { data: targetUid, error: uidErr } = await adminClient.rpc('_pin_find_student_uid', {
      p_class_code: cls,
      p_seat_no: seat,
    });
    if (uidErr || !targetUid) {
      return jsonResponse({ ok: false, reason: 'student_not_found', message: `找不到 ${cls} 班 ${seat} 號的已註冊帳號` }, 404);
    }

    const creds = buildCredentials(cls, seat, newPin);
    const { error: updErr } = await adminClient.auth.admin.updateUserById(String(targetUid), {
      password: creds.password,
      email_confirm: true,
    });
    if (updErr) {
      return jsonResponse({ ok: false, reason: 'reset_failed', message: updErr.message || 'PIN 重設失敗' }, 500);
    }

    return jsonResponse({
      ok: true,
      classCode: cls,
      seatNo: seat,
      message: `已重設 ${cls} 班 ${seat} 號 PIN 碼並解除登入鎖定`,
    });
  }

  // action === 'signin'
  const cls = validateClassCode(payload.classCode);
  const seat = validateSeatNo(payload.seatNo);
  const pin = validatePin(payload.pin);
  if (!cls || !seat || !pin) {
    return jsonResponse({ ok: false, reason: 'invalid_input', message: '請填入正確的班級（如 803）、座號（1～45）與 4 碼 PIN' }, 400);
  }

  const creds = buildCredentials(cls, seat, pin);

  const { data: precheck, error: preErr } = await adminClient.rpc('_pin_auth_precheck', {
    p_subject_key: creds.subjectKey,
  });
  if (preErr) {
    return jsonResponse({ ok: false, reason: 'precheck_failed', message: preErr.message }, 500);
  }
  if (precheck?.locked) {
    const mins = Math.max(1, Math.ceil((Number(precheck.remaining_sec) || 60) / 60));
    return jsonResponse({
      ok: false,
      reason: 'pin_locked',
      lockedUntil: precheck.locked_until,
      remainingSec: precheck.remaining_sec,
      message: `PIN 碼連續錯誤 5 次，帳號已暫時鎖定（約剩 ${mins} 分鐘），請稍後再試或請老師協助重設 PIN。`,
    }, 429);
  }

  // 先嘗試以既有帳號登入
  const signInRes = await authClient.auth.signInWithPassword({
    email: creds.email,
    password: creds.password,
  });

  if (!signInRes.error && signInRes.data?.session && signInRes.data?.user) {
    await adminClient.rpc('_pin_auth_clear', { p_subject_key: creds.subjectKey });
    return jsonResponse({
      ok: true,
      created: false,
      session: signInRes.data.session,
      user: signInRes.data.user,
    });
  }

  // 檢查是否已經註冊過此班級座號
  const { data: existingUid } = await adminClient.rpc('_pin_find_student_uid', {
    p_class_code: cls,
    p_seat_no: seat,
  });

  if (existingUid) {
    const { data: failState } = await adminClient.rpc('_pin_auth_record_failure', {
      p_subject_key: creds.subjectKey,
    });
    if (failState?.locked) {
      return jsonResponse({
        ok: false,
        reason: 'pin_locked',
        lockedUntil: failState.locked_until,
        message: 'PIN 碼連續錯誤 5 次，帳號已暫時鎖定 15 分鐘，請稍後再試或請老師協助重設 PIN。',
      }, 429);
    }
    const left = Number(failState?.remaining_attempts ?? 4);
    return jsonResponse({
      ok: false,
      reason: 'wrong_pin',
      remainingAttempts: left,
      message: `這個班級座號已經註冊過，PIN 碼不相符（還可嘗試 ${left} 次）。`,
    }, 401);
  }

  // 首次建立班級座號帳號（免寄信直接啟用）
  const { error: createErr } = await adminClient.auth.admin.createUser({
    email: creds.email,
    password: creds.password,
    email_confirm: true,
  });
  if (createErr) {
    const { data: raceUid } = await adminClient.rpc('_pin_find_student_uid', {
      p_class_code: cls,
      p_seat_no: seat,
    });
    if (raceUid) {
      await adminClient.rpc('_pin_auth_record_failure', { p_subject_key: creds.subjectKey });
      return jsonResponse({
        ok: false,
        reason: 'wrong_pin',
        message: '這個班級座號已註冊，但 PIN 碼不相符。',
      }, 401);
    }
    return jsonResponse({ ok: false, reason: 'create_failed', message: createErr.message || '建檔失敗' }, 400);
  }

  const afterCreateSignIn = await authClient.auth.signInWithPassword({
    email: creds.email,
    password: creds.password,
  });
  if (afterCreateSignIn.error || !afterCreateSignIn.data?.session) {
    return jsonResponse({
      ok: false,
      reason: 'signin_after_create_failed',
      message: afterCreateSignIn.error?.message || '帳號已建立，請重新登入一次',
    }, 500);
  }

  await adminClient.rpc('_pin_auth_clear', { p_subject_key: creds.subjectKey });
  return jsonResponse({
    ok: true,
    created: true,
    session: afterCreateSignIn.data.session,
    user: afterCreateSignIn.data.user,
  });
});
