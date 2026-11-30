import { HEROES } from './characters.js';
import { BATTLE_SPAWNS, pickBattleSpawn } from './data.js';
import { getSupabaseClient, getProfile, getOnlineMode } from './online-client.js';

const LOCAL_ROOMS_KEY = 'daxi-battle-rooms-v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_HERO_IDS = new Set(HEROES.map(h => h.id));

function sanitizeHeroId(heroId) {
  return VALID_HERO_IDS.has(heroId) ? heroId : HEROES[0].id;
}

export function generateRoomCode(length = 5) {
  let code = '';
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw = '') {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

function readLocalRooms() {
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalRooms(map) {
  try {
    localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function normalizeBattleRoomRow(row) {
  if (!row) return null;
  return {
    roomCode: row.room_code,
    hostUserId: row.host_user_id,
    mode: row.mode === 'turn' ? 'turn' : 'realtime',
    status: row.status || 'lobby',
    maxPlayers: Number(row.max_players) || (row.mode === 'turn' ? 6 : 12),
    maxTurns: Number(row.max_turns) || 15,
    durationMinutes: Number(row.duration_minutes) || 10,
    turnTimeoutSec: Number(row.turn_timeout_sec) || 30,
    startedAt: row.started_at || null,
    endsAt: row.ends_at || null,
    currentTurnIndex: Number(row.current_turn_index) || 0,
    turnNumber: Number(row.turn_number) || 1,
    turnDeadline: row.turn_deadline || null,
    properties: row.properties && typeof row.properties === 'object' ? row.properties : {},
    battleLog: Array.isArray(row.battle_log) ? row.battle_log : [],
    updatedAt: row.updated_at || null,
  };
}

export function normalizeBattlePlayerRow(row) {
  if (!row) return null;
  const spawn = BATTLE_SPAWNS.find(s => s.id === row.spawn_id) || BATTLE_SPAWNS[0];
  return {
    roomCode: row.room_code,
    userId: row.user_id,
    seatIndex: Number(row.seat_index) || 0,
    classCode: row.class_code || '803',
    nickname: row.nickname || '探險家',
    heroId: sanitizeHeroId(row.hero_id),
    spawnId: spawn.id,
    spawnName: spawn.name,
    spawnBadge: spawn.badge,
    spawnTile: Number(row.spawn_tile ?? spawn.tileIndex),
    position: Number(row.position) || 0,
    coins: Number(row.coins ?? 600),
    stars: Number(row.stars) || 0,
    laps: Number(row.laps) || 0,
    helperCount: Number(row.helper_count) || 0,
    ownedRooms: Number(row.owned_rooms) || 0,
    unlockedLandmarks: Array.isArray(row.unlocked_landmarks) ? row.unlocked_landmarks : [],
    score: Number(row.score) || 0,
    isReady: Boolean(row.is_ready ?? true),
    lastSeenAt: row.last_seen_at || null,
  };
}

export function toBattleGamePlayers(players) {
  return players.map(player => ({ ...player, position: player.position ?? player.spawnTile }));
}

export async function getBattleRoomState(roomCode) {
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 5) throw new Error('請輸入 5 碼英數字對戰房號。');
  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    const [{ data: room, error: roomErr }, { data: players, error: pErr }] = await Promise.all([
      supabase.from('battle_rooms').select('*').eq('room_code', code).maybeSingle(),
      supabase.from('battle_players').select('*').eq('room_code', code).order('seat_index', { ascending: true }),
    ]);
    if (roomErr) throw roomErr;
    if (pErr) throw pErr;
    if (!room) return null;
    return {
      room: normalizeBattleRoomRow(room),
      players: (players || []).map(normalizeBattlePlayerRow),
    };
  }
  const map = readLocalRooms();
  const entry = map[code];
  if (!entry) return null;
  return {
    room: normalizeBattleRoomRow(entry.room),
    players: [...(entry.players || [])].sort((a, b) => a.seat_index - b.seat_index).map(normalizeBattlePlayerRow),
  };
}

export async function createBattleRoom({
  mode = 'realtime',
  maxPlayers = mode === 'turn' ? 4 : 12,
  maxTurns = 15,
  durationMinutes = 10,
  turnTimeoutSec = 30,
  heroId = null,
} = {}) {
  const profile = getProfile();
  if (!profile) throw new Error('請先登入「學生通行證（班級＋座號＋PIN）」再建立對戰房！');

  const cleanMode = mode === 'turn' ? 'turn' : 'realtime';
  const cleanMaxPlayers = cleanMode === 'turn'
    ? Math.max(2, Math.min(6, Number(maxPlayers) || 4))
    : Math.max(2, Math.min(30, Number(maxPlayers) || 12));
  const cleanMaxTurns = Math.max(5, Math.min(40, Number(maxTurns) || 15));
  const cleanDuration = Math.max(3, Math.min(60, Number(durationMinutes) || 10));
  const cleanTimeout = Math.max(15, Math.min(90, Number(turnTimeoutSec) || 30));
  const cleanHero = sanitizeHeroId(heroId || profile.heroId);
  const { spawn, tileIndex } = pickBattleSpawn(0);
  const supabase = getSupabaseClient();

  if (supabase && getOnlineMode() === 'supabase') {
    let createdRoom = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode(5);
      const { data, error } = await supabase.from('battle_rooms').insert({
        room_code: code,
        host_user_id: profile.userId,
        mode: cleanMode,
        status: 'lobby',
        max_players: cleanMaxPlayers,
        max_turns: cleanMaxTurns,
        duration_minutes: cleanDuration,
        turn_timeout_sec: cleanTimeout,
      }).select('*').single();
      if (!error) {
        createdRoom = data;
        break;
      }
      if (!String(error.message || '').includes('duplicate')) throw error;
    }
    if (!createdRoom) throw new Error('無法建立對戰房號，請再試一次。');

    const { error: pErr } = await supabase.from('battle_players').insert({
      room_code: createdRoom.room_code,
      user_id: profile.userId,
      seat_index: 0,
      class_code: profile.classCode,
      nickname: profile.nickname,
      hero_id: cleanHero,
      spawn_id: spawn.id,
      spawn_tile: tileIndex,
      position: tileIndex,
      coins: 600,
      stars: 0,
      laps: 0,
    });
    if (pErr) throw pErr;
    return getBattleRoomState(createdRoom.room_code);
  }

  const code = generateRoomCode(5);
  const map = readLocalRooms();
  map[code] = {
    room: {
      room_code: code,
      host_user_id: profile.userId,
      mode: cleanMode,
      status: 'lobby',
      max_players: cleanMaxPlayers,
      max_turns: cleanMaxTurns,
      duration_minutes: cleanDuration,
      turn_timeout_sec: cleanTimeout,
      started_at: null,
      ends_at: null,
      current_turn_index: 0,
      turn_number: 1,
      turn_deadline: null,
      properties: {},
      battle_log: [],
      updated_at: new Date().toISOString(),
    },
    players: [{
      room_code: code,
      user_id: profile.userId,
      seat_index: 0,
      class_code: profile.classCode,
      nickname: profile.nickname,
      hero_id: cleanHero,
      spawn_id: spawn.id,
      spawn_tile: tileIndex,
      position: tileIndex,
      coins: 600,
      stars: 0,
      laps: 0,
      helper_count: 0,
      owned_rooms: 0,
      unlocked_landmarks: [],
      score: 0,
      is_ready: true,
    }],
  };
  writeLocalRooms(map);
  return getBattleRoomState(code);
}

export async function joinBattleRoom(roomCode, { heroId = null } = {}) {
  const profile = getProfile();
  if (!profile) throw new Error('請先登入「學生通行證（班級＋座號＋PIN）」再加入對戰房！');
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 5) throw new Error('請輸入正確的 5 碼對戰房號（例如 8A3K9）。');

  const state = await getBattleRoomState(code);
  if (!state) throw new Error(`找不到房號 ${code}，請確認房主提供的 5 碼房號。`);
  const { room, players } = state;

  const existing = players.find(p => p.userId === profile.userId);
  if (existing) {
    if (heroId && sanitizeHeroId(heroId) !== existing.heroId && room.status === 'lobby') {
      await updateLobbyHero(code, heroId);
      return getBattleRoomState(code);
    }
    return state;
  }

  if (room.status === 'finished') {
    throw new Error('這場校園對戰已經結算完畢，請建立新房間或加入其他房間。');
  }
  if (room.status === 'playing' && room.mode !== 'realtime') {
    throw new Error('這間輪流對戰房已經開局，僅「同步限時搶地賽」允許開局後中途加入。');
  }
  if (players.length >= room.maxPlayers) {
    throw new Error(`房間 ${code} 已達上限（${room.maxPlayers}／${room.maxPlayers} 人）。`);
  }

  const usedSeats = new Set(players.map(p => p.seatIndex));
  let seatIndex = 0;
  while (usedSeats.has(seatIndex) && seatIndex < room.maxPlayers) seatIndex++;

  let cleanHero = sanitizeHeroId(heroId || profile.heroId);
  if (room.mode === 'turn') {
    const usedHeroes = new Set(players.map(p => p.heroId));
    if (usedHeroes.has(cleanHero)) {
      const free = HEROES.find(h => !usedHeroes.has(h.id));
      if (free) cleanHero = free.id;
    }
  }

  const seedOffset = code.charCodeAt(0) % BATTLE_SPAWNS.length;
  const { spawn, tileIndex } = pickBattleSpawn(seatIndex, seedOffset);
  const supabase = getSupabaseClient();

  if (supabase && getOnlineMode() === 'supabase') {
    const { error } = await supabase.from('battle_players').insert({
      room_code: code,
      user_id: profile.userId,
      seat_index: seatIndex,
      class_code: profile.classCode,
      nickname: profile.nickname,
      hero_id: cleanHero,
      spawn_id: spawn.id,
      spawn_tile: tileIndex,
      position: tileIndex,
      coins: 600,
      stars: 0,
      laps: 0,
    });
    if (error) throw error;
    return getBattleRoomState(code);
  }

  const map = readLocalRooms();
  map[code].players.push({
    room_code: code,
    user_id: profile.userId,
    seat_index: seatIndex,
    class_code: profile.classCode,
    nickname: profile.nickname,
    hero_id: cleanHero,
    spawn_id: spawn.id,
    spawn_tile: tileIndex,
    position: tileIndex,
    coins: 600,
    stars: 0,
    laps: 0,
    helper_count: 0,
    owned_rooms: 0,
    unlocked_landmarks: [],
    score: 0,
    is_ready: true,
  });
  writeLocalRooms(map);
  return getBattleRoomState(code);
}

export async function updateLobbyHero(roomCode, heroId) {
  const profile = getProfile();
  if (!profile) return null;
  const code = normalizeRoomCode(roomCode);
  const cleanHero = sanitizeHeroId(heroId);
  const supabase = getSupabaseClient();

  if (supabase && getOnlineMode() === 'supabase') {
    const { error } = await supabase
      .from('battle_players')
      .update({ hero_id: cleanHero, last_seen_at: new Date().toISOString() })
      .eq('room_code', code)
      .eq('user_id', profile.userId);
    if (error) throw error;
    return getBattleRoomState(code);
  }
  const map = readLocalRooms();
  const target = map[code]?.players?.find(p => p.user_id === profile.userId);
  if (target) {
    target.hero_id = cleanHero;
    writeLocalRooms(map);
  }
  return getBattleRoomState(code);
}

export async function leaveBattleRoom(roomCode) {
  const profile = getProfile();
  if (!profile) return;
  const code = normalizeRoomCode(roomCode);
  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    await supabase.from('battle_players').delete().eq('room_code', code).eq('user_id', profile.userId);
    return;
  }
  const map = readLocalRooms();
  if (map[code]) {
    map[code].players = map[code].players.filter(p => p.user_id !== profile.userId);
    writeLocalRooms(map);
  }
}

export async function startBattleRoom(roomCode) {
  const profile = getProfile();
  if (!profile) throw new Error('請先登入再開始對戰。');
  const code = normalizeRoomCode(roomCode);
  const state = await getBattleRoomState(code);
  if (!state) throw new Error('找不到對戰房間。');
  if (state.room.hostUserId !== profile.userId) {
    throw new Error('只有房主可以按下開始對戰！');
  }

  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const endsAt = state.room.mode === 'realtime'
    ? new Date(nowMs + state.room.durationMinutes * 60_000).toISOString()
    : null;
  const turnDeadline = state.room.mode === 'turn'
    ? new Date(nowMs + state.room.turnTimeoutSec * 1000).toISOString()
    : null;

  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    const { error } = await supabase
      .from('battle_rooms')
      .update({
        status: 'playing',
        started_at: startedAt,
        ends_at: endsAt,
        turn_deadline: turnDeadline,
        current_turn_index: 0,
        turn_number: 1,
        updated_at: startedAt,
      })
      .eq('room_code', code);
    if (error) throw error;
    return getBattleRoomState(code);
  }

  const map = readLocalRooms();
  if (map[code]) {
    Object.assign(map[code].room, {
      status: 'playing',
      started_at: startedAt,
      ends_at: endsAt,
      turn_deadline: turnDeadline,
      current_turn_index: 0,
      turn_number: 1,
      updated_at: startedAt,
    });
    writeLocalRooms(map);
  }
  return getBattleRoomState(code);
}

export async function syncMyBattlePlayer(roomCode, {
  position,
  coins,
  stars,
  laps,
  helperCount,
  ownedRooms,
  unlockedLandmarks,
  score,
} = {}) {
  const profile = getProfile();
  if (!profile || !roomCode) return;
  const code = normalizeRoomCode(roomCode);
  const patch = {
    position: Math.max(0, Number(position) || 0),
    coins: Math.max(0, Number(coins) || 0),
    stars: Math.max(0, Number(stars) || 0),
    laps: Math.max(0, Number(laps) || 0),
    helper_count: Math.max(0, Number(helperCount) || 0),
    owned_rooms: Math.max(0, Number(ownedRooms) || 0),
    unlocked_landmarks: Array.isArray(unlockedLandmarks) ? unlockedLandmarks : [],
    score: Math.max(0, Number(score) || 0),
    last_seen_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    const { error } = await supabase
      .from('battle_players')
      .update(patch)
      .eq('room_code', code)
      .eq('user_id', profile.userId);
    if (error) console.warn('syncMyBattlePlayer error:', error.message);
    return;
  }

  const map = readLocalRooms();
  const target = map[code]?.players?.find(p => p.user_id === profile.userId);
  if (target) {
    Object.assign(target, patch);
    writeLocalRooms(map);
  }
}

export async function claimBattleProperty(roomCode, roomId, { level = 0, style = null, landmark = null } = {}) {
  const code = normalizeRoomCode(roomCode);
  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('claim_battle_property', {
      p_room_code: code,
      p_room_id: roomId,
      p_level: level,
      p_style: style,
      p_landmark: landmark,
    });
    if (error) return { ok: false, reason: error.message };
    return data || { ok: false, reason: 'unknown' };
  }

  const map = readLocalRooms();
  const entry = map[code];
  const profile = getProfile();
  if (!entry || !profile) return { ok: false, reason: 'not_found' };
  const seat = entry.players.find(p => p.user_id === profile.userId)?.seat_index ?? 0;
  const existing = entry.room.properties[roomId];
  if (existing && existing.owner !== seat) {
    return { ok: false, reason: 'already_owned', owner: existing.owner, properties: entry.room.properties };
  }
  entry.room.properties[roomId] = { owner: seat, ownerUserId: profile.userId, level, style, landmark };
  writeLocalRooms(map);
  return { ok: true, properties: entry.room.properties };
}

export async function advanceBattleTurn(roomCode, expectedTurn, nextIndex, logEntry = null) {
  const code = normalizeRoomCode(roomCode);
  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('advance_battle_turn', {
      p_room_code: code,
      p_expected_turn: expectedTurn,
      p_next_index: nextIndex,
      p_log_entry: logEntry,
    });
    if (error) return { ok: false, reason: error.message };
    return data || { ok: false, reason: 'unknown' };
  }

  const map = readLocalRooms();
  const entry = map[code];
  if (!entry) return { ok: false, reason: 'not_found' };
  entry.room.turn_number = expectedTurn + 1;
  entry.room.current_turn_index = nextIndex;
  entry.room.turn_deadline = new Date(Date.now() + entry.room.turn_timeout_sec * 1000).toISOString();
  if (logEntry) {
    entry.room.battle_log = [logEntry, ...(entry.room.battle_log || [])].slice(0, 30);
  }
  writeLocalRooms(map);
  return { ok: true, turn_number: entry.room.turn_number, current_turn_index: nextIndex };
}

export async function finishBattleRoom(roomCode) {
  const code = normalizeRoomCode(roomCode);
  const supabase = getSupabaseClient();
  if (supabase && getOnlineMode() === 'supabase') {
    await supabase
      .from('battle_rooms')
      .update({ status: 'finished', updated_at: new Date().toISOString() })
      .eq('room_code', code);
    return getBattleRoomState(code);
  }
  const map = readLocalRooms();
  if (map[code]) {
    map[code].room.status = 'finished';
    writeLocalRooms(map);
  }
  return getBattleRoomState(code);
}

export function subscribeBattleRoom(roomCode, { onRoomUpdate, onPlayersUpdate, onStateRefresh } = {}) {
  const code = normalizeRoomCode(roomCode);
  const supabase = getSupabaseClient();

  if (!supabase || getOnlineMode() !== 'supabase') {
    const timer = setInterval(() => {
      void getBattleRoomState(code).then(st => {
        if (st && onStateRefresh) onStateRefresh(st);
      }).catch(() => {});
    }, 1500);
    return { unsubscribe: () => clearInterval(timer) };
  }

  const refresh = () => {
    void getBattleRoomState(code).then(st => {
      if (st && onStateRefresh) onStateRefresh(st);
    }).catch(() => {});
  };

  const channel = supabase
    .channel(`battle:${code}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'battle_rooms',
      filter: `room_code=eq.${code}`,
    }, payload => {
      if (payload.new && onRoomUpdate) onRoomUpdate(normalizeBattleRoomRow(payload.new));
      else refresh();
    })
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'battle_players',
      filter: `room_code=eq.${code}`,
    }, () => {
      refresh();
      if (onPlayersUpdate) onPlayersUpdate();
    })
    .subscribe();

  return {
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
