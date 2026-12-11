import { HEROES } from './characters.js';
import { BATTLE_SPAWNS, pickBattleSpawn } from './data.js';
import { getSupabaseClient, getProfile, getOnlineMode } from './online-client.js';
import {
  normalizeBattleMinigameIds,
  pickBattleMinigameIds,
  normalizeBattleDuelTiles,
  pickBattleDuelTiles,
} from './minigames/booth-tiles.js';

const LOCAL_ROOMS_KEY = 'daxi-battle-rooms-v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_HERO_IDS = new Set(HEROES.map(h => h.id));

const defaultDeps = {
  getSupabaseClient,
  getProfile,
  getOnlineMode,
};
let deps = { ...defaultDeps };

export function configureBattleClientDeps(overrides = null) {
  deps = overrides ? { ...defaultDeps, ...overrides } : { ...defaultDeps };
}

export function isMissingRpcError(error) {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '');
  const details = String(error.details || '');
  if (code === '42501' || /permission denied|row-level security/i.test(`${msg} ${details}`)) {
    return false;
  }
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist/i.test(`${msg} ${details}`)
  );
}

export function mapBattleRpcError(reason, ctx = {}) {
  switch (reason) {
    case 'invalid_room_code':
      return '請輸入正確的 5 碼對戰房號（例如 8A3K9）。';
    case 'not_found':
      return ctx.roomCode
        ? `找不到房號 ${ctx.roomCode}，請確認房主提供的 5 碼房號。`
        : '找不到這間對戰房間。';
    case 'room_finished':
      return '這場校園對戰已經結算完畢，請建立新房間或加入其他房間。';
    case 'room_already_playing':
      return '這間輪流對戰房已經開局，僅「同步限時搶地賽」允許開局後中途加入。';
    case 'room_full': {
      const cap = ctx.maxPlayers || '?';
      return ctx.roomCode
        ? `房間 ${ctx.roomCode} 已達上限（${cap}／${cap} 人）。`
        : `這間房間人數已達上限（${cap} 人）。`;
    }
    case 'not_host':
      return '只有房主可以按下開始對戰！';
    case 'not_in_lobby':
      return '這間對戰房已經開始或結束，無法再次開局。';
    case 'not_member':
      return '你不在此對戰房間內。';
    case 'room_not_playing':
      return '對戰尚未開始或已經結束。';
    case 'not_your_turn':
      return '還沒輪到你操作或目前不可交棒，請稍候再試。';
    case 'not_authorized_to_finish':
      return '尚未達到結束條件或權限不足，僅房主或倒數結束後可結算房間。';
    case 'invalid_room_id':
      return '這間教室不在正式校園土地清單內。';
    case 'invalid_style':
      return '無效的教室布置風格。';
    case 'invalid_landmark':
      return '無效的金品獎地標項目。';
    case 'duel_unavailable':
      return '目前無法設定或進行雙人對決攤位。';
    case 'invalid_candidates':
      return '對決攤位候選格數量不足或超出地圖範圍。';
    case 'invalid_tile':
      return '這個位置不是可擺設攤位的校園空地。';
    case 'invalid_booth_type':
      return '無效的校園攤位類型。';
    case 'tile_reserved':
      return '這格是對決擂台專用格，不能擺設一般攤位。';
    case 'invalid_level_jump':
    case 'invalid_initial_level':
      return '攤位等級變更異常，請重新整理後再試。';
    case 'not_on_room_tile':
      return '請先停在這間教室所在的格子，才能購買土地權！';
    case 'permit_required':
      return '請先在本回合答對這間教室的生活情境題，再購買土地權！';
    case 'insufficient_coins':
      return '目前金幣不足，無法完成這項操作。';
    case 'not_on_booth_tile':
      return '請先停在這格校園空地上，才能擺設或升級攤位！';
    case 'transfer_cooldown':
      return '金幣轉贈操作太頻繁，請稍候 2 秒再試。';
    case 'transfer_limit_reached':
      return '本場對戰累積轉贈金幣已達上限（600 枚）。';
    case 'no_toolkit_credit':
      return '沒有可用的免費工具箱次數。';
    case 'stale_turn':
      return '回合狀態已更新，已為你同步最新戰況。';
    default:
      return String(reason || '對戰房操作失敗，請稍後再試。');
  }
}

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
    const rooms = raw ? JSON.parse(raw) : {};
    if (!rooms || typeof rooms !== 'object' || Array.isArray(rooms)) return {};
    let removed = false;
    for (const [code, entry] of Object.entries(rooms)) {
      const room = entry?.room;
      const timestamp = room?.status === 'finished'
        ? room.finished_at || room.updated_at
        : room?.status === 'playing'
          ? room.ends_at || room.updated_at
          : room?.created_at || room?.updated_at;
      if (timestamp && Date.now() - new Date(timestamp).getTime() >= 7 * 24 * 60 * 60 * 1000) {
        delete rooms[code];
        removed = true;
      }
    }
    if (removed) writeLocalRooms(rooms);
    return rooms;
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
    booths: row.booths && typeof row.booths === 'object' ? row.booths : {},
    battleLog: Array.isArray(row.battle_log) ? row.battle_log : [],
    raceState: row.race_state && typeof row.race_state === 'object' ? row.race_state : null,
    duelId: row.duel_id || null,
    duelStatus: row.duel_status || null,
    duelTiles: normalizeBattleDuelTiles(row.duel_tiles),
    minigameIds: normalizeBattleMinigameIds(row.minigame_ids),
    recentQuestions: Array.isArray(row.recent_questions)
      ? row.recent_questions.filter(id => typeof id === 'string' && id.trim()).slice(-20)
      : [],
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
    receivedCoins: Math.max(0, Number(row.received_coins) || 0),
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
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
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

export async function previewBattleRoom(roomCode) {
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 5) throw new Error(mapBattleRpcError('invalid_room_code'));
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('preview_battle_room', { p_room_code: code });
    if (!error) {
      if (!data?.ok) {
        if (data?.reason === 'not_found') return null;
        throw new Error(mapBattleRpcError(data?.reason, { roomCode: code }));
      }
      return {
        roomCode: data.room_code || code,
        mode: data.mode === 'turn' ? 'turn' : 'realtime',
        status: data.status || 'lobby',
        maxPlayers: Number(data.max_players) || 12,
        playerCount: Number(data.player_count) || 0,
        durationMinutes: Number(data.duration_minutes) || 10,
        maxTurns: Number(data.max_turns) || 15,
        isMember: Boolean(data.is_member),
      };
    }
    if (!isMissingRpcError(error)) throw error;
  }
  const state = await getBattleRoomState(code);
  if (!state) return null;
  const profile = deps.getProfile();
  return {
    roomCode: state.room.roomCode,
    mode: state.room.mode,
    status: state.room.status,
    maxPlayers: state.room.maxPlayers,
    playerCount: state.players.length,
    durationMinutes: state.room.durationMinutes,
    maxTurns: state.room.maxTurns,
    isMember: Boolean(profile && state.players.some(p => p.userId === profile.userId)),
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
  if (mode === 'turn') throw new Error('網路輪流對戰模式已取消，請建立同步限時搶地賽。');
  const profile = deps.getProfile();
  if (!profile) throw new Error('請先登入「學生通行證（班級＋座號＋PIN）」再建立對戰房！');

  const cleanMode = mode === 'turn' ? 'turn' : 'realtime';
  const cleanMaxPlayers = cleanMode === 'turn'
    ? Math.max(2, Math.min(6, Number(maxPlayers) || 4))
    : Math.max(2, Math.min(30, Number(maxPlayers) || 12));
  const cleanMaxTurns = Math.max(5, Math.min(40, Number(maxTurns) || 15));
  const cleanDuration = Math.max(3, Math.min(60, Number(durationMinutes) || 10));
  const cleanTimeout = Math.max(15, Math.min(90, Number(turnTimeoutSec) || 30));
  const cleanHero = sanitizeHeroId(heroId || profile.heroId);
  const supabase = deps.getSupabaseClient();

  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('create_battle_room', {
      p_mode: cleanMode,
      p_max_players: cleanMaxPlayers,
      p_max_turns: cleanMaxTurns,
      p_duration_minutes: cleanDuration,
      p_turn_timeout_sec: cleanTimeout,
      p_hero_id: cleanHero,
      p_class_code: profile.classCode || null,
      p_nickname: profile.nickname || null,
    });
    if (!rpcErr) {
      if (!rpcData?.ok || !rpcData.room_code) {
        throw new Error(mapBattleRpcError(rpcData?.reason || 'code_generation_failed'));
      }
      return getBattleRoomState(rpcData.room_code);
    }
    if (!isMissingRpcError(rpcErr)) throw rpcErr;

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

    const { spawn, tileIndex } = pickBattleSpawn(0, createdRoom.room_code.charCodeAt(0) % BATTLE_SPAWNS.length);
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
  const { spawn, tileIndex } = pickBattleSpawn(0, code.charCodeAt(0) % BATTLE_SPAWNS.length);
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
      booths: {},
      battle_log: [],
      duel_tiles: null,
      minigame_ids: pickBattleMinigameIds(),
      created_at: new Date().toISOString(),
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
  const profile = deps.getProfile();
  if (!profile) throw new Error('請先登入「學生通行證（班級＋座號＋PIN）」再加入對戰房！');
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 5) throw new Error(mapBattleRpcError('invalid_room_code'));

  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('join_battle_room', {
      p_room_code: code,
      p_hero_id: heroId ? sanitizeHeroId(heroId) : null,
      p_class_code: profile.classCode || null,
      p_nickname: profile.nickname || null,
    });
    if (!rpcErr) {
      if (!rpcData?.ok) {
        throw new Error(mapBattleRpcError(rpcData?.reason, {
          roomCode: code,
          maxPlayers: rpcData?.max_players,
        }));
      }
      return getBattleRoomState(code);
    }
    if (!isMissingRpcError(rpcErr)) throw rpcErr;
  }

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

  if (supabase && deps.getOnlineMode() === 'supabase') {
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
  const profile = deps.getProfile();
  if (!profile) return null;
  const code = normalizeRoomCode(roomCode);
  const cleanHero = sanitizeHeroId(heroId);
  const supabase = deps.getSupabaseClient();

  if (supabase && deps.getOnlineMode() === 'supabase') {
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
  const profile = deps.getProfile();
  if (!profile) return;
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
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
  const profile = deps.getProfile();
  if (!profile) throw new Error('請先登入再開始對戰。');
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('start_battle_room', {
      p_room_code: code,
    });
    if (!rpcErr) {
      if (!rpcData?.ok) {
        throw new Error(mapBattleRpcError(rpcData?.reason, { roomCode: code }));
      }
      return getBattleRoomState(code);
    }
    if (!isMissingRpcError(rpcErr)) throw rpcErr;
  }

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

  if (supabase && deps.getOnlineMode() === 'supabase') {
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
    if (map[code].room.mode === 'realtime' && !normalizeBattleDuelTiles(map[code].room.duel_tiles)) {
      const raceTile = map[code].room.race_state?.tile;
      const exclude = Array.from({ length: 30 }, (_, i) => pickBattleSpawn(i).tileIndex);
      if (Number.isInteger(raceTile)) exclude.push(raceTile);
      map[code].room.duel_tiles = pickBattleDuelTiles(exclude);
    }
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
} = {}, { positionOnly = false } = {}) {
  const profile = deps.getProfile();
  if (!profile || !roomCode) return;
  const code = normalizeRoomCode(roomCode);
  const nowIso = new Date().toISOString();
  const safePos = Math.max(0, Number(position) || 0);
  const fullPatch = {
    position: safePos,
    coins: Math.max(0, Number(coins) || 0),
    stars: Math.max(0, Number(stars) || 0),
    laps: Math.max(0, Number(laps) || 0),
    helper_count: Math.max(0, Number(helperCount) || 0),
    owned_rooms: Math.max(0, Number(ownedRooms) || 0),
    unlocked_landmarks: Array.isArray(unlockedLandmarks) ? unlockedLandmarks : [],
    score: Math.max(0, Number(score) || 0),
    last_seen_at: nowIso,
  };

  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const patch = positionOnly ? { position: safePos, last_seen_at: nowIso } : fullPatch;
    const { error } = await supabase
      .from('battle_players')
      .update(patch)
      .eq('room_code', code)
      .eq('user_id', profile.userId);
    if (error && !positionOnly && error.code === '42501') {
      // 若資料庫已收回成績欄位直接更新權限，退回僅同步位置與心跳時間
      await supabase
        .from('battle_players')
        .update({ position: safePos, last_seen_at: nowIso })
        .eq('room_code', code)
        .eq('user_id', profile.userId);
    } else if (error) {
      console.warn('syncMyBattlePlayer error:', error.message);
    }
    return;
  }

  const map = readLocalRooms();
  const target = map[code]?.players?.find(p => p.user_id === profile.userId);
  if (target) {
    Object.assign(target, positionOnly ? { position: safePos, last_seen_at: nowIso } : fullPatch);
    writeLocalRooms(map);
  }
}

async function raceRpc(name, params) {
  const supabase = deps.getSupabaseClient();
  if (!supabase || deps.getOnlineMode() !== 'supabase') throw new Error('搞笑障礙賽僅限網路對戰。');
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  if (!data?.ok) throw new Error(`競速操作失敗：${data?.reason || 'unknown'}`);
  return data;
}

export function configureBattleRace(roomCode, candidates) {
  return raceRpc('configure_battle_race', { p_room_code: normalizeRoomCode(roomCode), p_candidates: candidates });
}
export async function configureBattleDuelTiles(roomCode, candidates = []) {
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 5) throw new Error(mapBattleRpcError('invalid_room_code'));
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('configure_battle_duel_tiles', {
      p_room_code: code,
      p_candidates: candidates,
    });
    if (error) throw error;
    if (!data?.ok) {
      throw new Error(mapBattleRpcError(data?.reason, { roomCode: code }));
    }
    return data;
  }

  const map = readLocalRooms();
  const entry = map[code];
  if (!entry) throw new Error(mapBattleRpcError('not_found', { roomCode: code }));
  const profile = deps.getProfile();
  if (profile && entry.room.host_user_id !== profile.userId) {
    throw new Error(mapBattleRpcError('not_host'));
  }
  if (entry.room.mode !== 'realtime' || entry.room.status !== 'lobby') {
    throw new Error(mapBattleRpcError('duel_unavailable', { roomCode: code }));
  }
  const existing = normalizeBattleDuelTiles(entry.room.duel_tiles);
  if (existing) {
    return { ok: true, duel_tiles: existing };
  }

  const raceTile = entry.room.race_state?.tile;
  const exclude = Array.from({ length: 30 }, (_, i) => pickBattleSpawn(i).tileIndex);
  if (Number.isInteger(raceTile)) exclude.push(raceTile);
  const excludeSet = new Set(exclude);
  let poolArg = [...excludeSet];
  if (Array.isArray(candidates) && candidates.length >= 3) {
    const filtered = candidates.filter(idx => !excludeSet.has(idx));
    if (filtered.length >= 3) poolArg = filtered;
  }
  const duelTiles = pickBattleDuelTiles(poolArg);
  entry.room.duel_tiles = duelTiles;
  entry.room.updated_at = new Date().toISOString();
  writeLocalRooms(map);
  return { ok: true, duel_tiles: duelTiles };
}
export function startBattleRace(roomCode) {
  return raceRpc('start_battle_race', { p_room_code: normalizeRoomCode(roomCode) });
}
export function getBattleRaceQuestion(roomCode) {
  return raceRpc('get_battle_race_question', { p_room_code: normalizeRoomCode(roomCode) });
}
export function answerBattleRace(roomCode, questionId, choice) {
  return raceRpc('answer_battle_race', { p_room_code: normalizeRoomCode(roomCode), p_question_id: questionId, p_choice: choice });
}

export async function claimBattleProperty(roomCode, roomId, { level = 0, style = null, landmark = null } = {}) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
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
  const profile = deps.getProfile();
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

export async function claimBattleBooth(roomCode, tileIndex, { type, level = 1 } = {}) {
  const code = normalizeRoomCode(roomCode);
  const idx = Number(tileIndex);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('claim_battle_booth', {
      p_room_code: code,
      p_tile_index: idx,
      p_booth_type: type,
      p_level: level,
    });
    if (error) return { ok: false, reason: error.message };
    return data || { ok: false, reason: 'unknown' };
  }

  const map = readLocalRooms();
  const entry = map[code];
  const profile = deps.getProfile();
  if (!entry || !profile) return { ok: false, reason: 'not_found' };
  if (entry.room.status !== 'playing') return { ok: false, reason: 'room_not_playing' };
  if (!entry.room.booths || typeof entry.room.booths !== 'object') entry.room.booths = {};
  const seat = entry.players.find(p => p.user_id === profile.userId)?.seat_index ?? 0;
  const key = String(idx);
  const existing = entry.room.booths[key];
  if (existing && existing.ownerUserId !== profile.userId) {
    return { ok: false, reason: 'already_owned', booths: entry.room.booths };
  }
  entry.room.booths[key] = { owner: seat, ownerUserId: profile.userId, type, level };
  entry.room.updated_at = new Date().toISOString();
  writeLocalRooms(map);
  return { ok: true, booths: entry.room.booths };
}

export async function grantBattleRoomPermit(roomCode, roomId, questionId = null) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('grant_battle_room_permit', {
      p_room_code: code,
      p_room_id: roomId,
      p_question_id: questionId,
    });
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, fallback: true };
      return { ok: false, reason: error.message };
    }
    return data || { ok: false, reason: 'unknown' };
  }
  return { ok: true, room_id: roomId };
}

export async function useBattleToolkitProperty(roomCode, roomId, style) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('use_battle_toolkit_property', {
      p_room_code: code,
      p_room_id: roomId,
      p_style: style,
    });
    if (error) {
      if (isMissingRpcError(error)) {
        return claimBattleProperty(code, roomId, { style });
      }
      return { ok: false, reason: error.message };
    }
    return data || { ok: false, reason: 'unknown' };
  }
  const map = readLocalRooms();
  const entry = map[code];
  const existing = entry?.room?.properties?.[roomId];
  if (!existing) return { ok: false, reason: 'not_owned' };
  return claimBattleProperty(code, roomId, { level: Math.min(3, (existing.level || 0) + 1), style });
}

export async function applyBattleTurnEvent(roomCode, eventKind, payload = {}) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('apply_battle_turn_event', {
      p_room_code: code,
      p_event_kind: eventKind,
      p_payload: payload,
    });
    if (error) {
      if (isMissingRpcError(error)) return { ok: false, missingRpc: true };
      return { ok: false, reason: error.message };
    }
    return data || { ok: false, reason: 'unknown' };
  }
  return { ok: true, local: true };
}

export async function claimBattleLandmarkShare(roomCode, tileIndex, kind, targetUserId) {
  const code = normalizeRoomCode(roomCode);
  const idx = Number(tileIndex);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('claim_battle_landmark_share', {
      p_room_code: code,
      p_tile_index: idx,
      p_kind: kind,
      p_target_user_id: targetUserId,
    });
    if (error) {
      if (isMissingRpcError(error)) {
        const bonus = kind === 'wishing-well' ? 15 : 10;
        return grantBattlePeerCoins(code, targetUserId, bonus, kind);
      }
      return { ok: false, reason: error.message };
    }
    return data || { ok: false, reason: 'unknown' };
  }

  const bonus = kind === 'wishing-well' ? 15 : 10;
  const map = readLocalRooms();
  const entry = map[code];
  const profile = deps.getProfile();
  if (!entry || !profile || entry.room.status !== 'playing') return { ok: false, reason: 'room_not_playing' };
  const visitor = entry.players.find(p => p.user_id === profile.userId);
  const owner = entry.players.find(p => p.user_id === targetUserId && p.user_id !== profile.userId);
  if (!visitor || !owner) return { ok: false, reason: 'not_member' };
  visitor.coins = (Number(visitor.coins) || 0) + bonus;
  owner.coins = (Number(owner.coins) || 0) + bonus;
  owner.received_coins = (Number(owner.received_coins) || 0) + bonus;
  writeLocalRooms(map);
  return { ok: true, bonus, visitor_coins: visitor.coins, owner_coins: owner.coins, owner_received_coins: owner.received_coins };
}

export async function grantBattlePeerCoins(roomCode, targetUserId, amount, reason = null, { idempotencyKey = null } = {}) {
  const code = normalizeRoomCode(roomCode);
  const cleanAmount = Math.trunc(Number(amount) || 0);
  if (code.length !== 5 || !targetUserId || cleanAmount < 1 || cleanAmount > 60) {
    return { ok: false, reason: 'invalid_amount' };
  }
  const cleanReason = reason ? String(reason).slice(0, 40) : null;
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    if (idempotencyKey) {
      const { data: v2Data, error: v2Err } = await supabase.rpc('grant_battle_peer_coins_v2', {
        p_room_code: code,
        p_target_user_id: targetUserId,
        p_amount: cleanAmount,
        p_reason: cleanReason,
        p_idempotency_key: idempotencyKey,
      });
      if (!v2Err) return v2Data || { ok: false, reason: 'unknown' };
      if (!isMissingRpcError(v2Err)) return { ok: false, reason: v2Err.message };
    }
    const { data, error } = await supabase.rpc('grant_battle_peer_coins', {
      p_room_code: code,
      p_target_user_id: targetUserId,
      p_amount: cleanAmount,
      p_reason: cleanReason,
    });
    if (error) return { ok: false, reason: error.message };
    return data || { ok: false, reason: 'unknown' };
  }

  const map = readLocalRooms();
  const entry = map[code];
  const profile = deps.getProfile();
  if (!entry || !profile || entry.room.status !== 'playing') return { ok: false, reason: 'room_not_playing' };
  const sender = entry.players.find(p => p.user_id === profile.userId);
  const target = entry.players.find(p => p.user_id === targetUserId && p.user_id !== profile.userId);
  if (!sender) return { ok: false, reason: 'not_member' };
  if (!target) return { ok: false, reason: 'target_not_member' };
  if (!Array.isArray(entry.room.peer_tx_keys)) entry.room.peer_tx_keys = [];
  if (idempotencyKey && entry.room.peer_tx_keys.includes(idempotencyKey)) {
    return { ok: true, deduplicated: true, target_user_id: targetUserId, amount: cleanAmount, coins: target.coins, received_coins: target.received_coins, sender_coins: sender.coins };
  }
  const nowMs = Date.now();
  if (sender.last_peer_transfer_ms && nowMs - sender.last_peer_transfer_ms < 2000) {
    return { ok: false, reason: 'transfer_cooldown' };
  }
  const sentTotal = Number(sender.sent_coins) || 0;
  if (sentTotal + cleanAmount > 600) {
    return { ok: false, reason: 'transfer_limit_reached' };
  }
  if ((Number(sender.coins) || 0) < cleanAmount) {
    return { ok: false, reason: 'insufficient_coins' };
  }

  sender.coins = (Number(sender.coins) || 0) - cleanAmount;
  sender.sent_coins = sentTotal + cleanAmount;
  sender.last_peer_transfer_ms = nowMs;
  target.coins = (Number(target.coins) || 0) + cleanAmount;
  target.received_coins = (Number(target.received_coins) || 0) + cleanAmount;
  if (idempotencyKey) entry.room.peer_tx_keys.push(idempotencyKey);
  entry.room.updated_at = new Date(nowMs).toISOString();
  writeLocalRooms(map);
  return { ok: true, target_user_id: targetUserId, amount: cleanAmount, coins: target.coins, received_coins: target.received_coins, sender_coins: sender.coins };
}

export async function recordBattleQuestion(roomCode, questionId) {
  const code = normalizeRoomCode(roomCode);
  const qid = String(questionId || '').trim().slice(0, 80);
  if (code.length !== 5 || !qid) return { ok: false, reason: 'invalid_question' };
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data, error } = await supabase.rpc('record_battle_question', {
      p_room_code: code,
      p_question_id: qid,
    });
    if (error) return { ok: false, reason: error.message };
    return data || { ok: false, reason: 'unknown' };
  }

  const map = readLocalRooms();
  const entry = map[code];
  if (!entry || entry.room.status !== 'playing') return { ok: false, reason: 'room_not_playing' };
  const prev = Array.isArray(entry.room.recent_questions) ? entry.room.recent_questions : [];
  const next = [...prev.filter(id => id !== qid), qid].slice(-20);
  entry.room.recent_questions = next;
  entry.room.updated_at = new Date().toISOString();
  writeLocalRooms(map);
  return { ok: true, recent_questions: next };
}

export async function advanceBattleTurn(roomCode, expectedTurn, nextIndex, logEntry = null) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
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
  const supabase = deps.getSupabaseClient();
  if (supabase && deps.getOnlineMode() === 'supabase') {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('finish_battle_room', {
      p_room_code: code,
    });
    if (!rpcErr) {
      if (!rpcData?.ok) {
        throw new Error(mapBattleRpcError(rpcData?.reason, { roomCode: code }));
      }
      return getBattleRoomState(code);
    }
    if (!isMissingRpcError(rpcErr)) throw rpcErr;

    await supabase
      .from('battle_rooms')
      .update({ status: 'finished', updated_at: new Date().toISOString() })
      .eq('room_code', code);
    return getBattleRoomState(code);
  }
  const map = readLocalRooms();
  if (map[code]) {
    map[code].room.status = 'finished';
    map[code].room.finished_at = new Date().toISOString();
    map[code].room.updated_at = map[code].room.finished_at;
    writeLocalRooms(map);
  }
  return getBattleRoomState(code);
}

export function subscribeBattleRoom(roomCode, { onRoomUpdate, onPlayersUpdate, onStateRefresh } = {}) {
  const code = normalizeRoomCode(roomCode);
  const supabase = deps.getSupabaseClient();

  if (!supabase || deps.getOnlineMode() !== 'supabase') {
    const timer = setInterval(() => {
      void getBattleRoomState(code).then(st => {
        if (st && onStateRefresh) onStateRefresh(st);
      }).catch(() => {});
    }, 1500);
    return { unsubscribe: () => clearInterval(timer) };
  }

  let polling = false;
  const refresh = () => {
    if (polling) return;
    polling = true;
    void getBattleRoomState(code).then(st => {
      if (st && onStateRefresh) onStateRefresh(st);
    }).catch(() => {}).finally(() => { polling = false; });
  };

  const timer = setInterval(refresh, 3000);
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
    .subscribe(status => {
      if (status === 'SUBSCRIBED') refresh();
    });

  return {
    unsubscribe: () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    },
  };
}
