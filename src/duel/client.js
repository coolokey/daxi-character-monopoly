import { getSupabaseClient } from '../online-client.js';

const REASONS = Object.freeze({
  login_required: '請先登入學生通行證，再開始網路對決。',
  room_unavailable: '房間已結束或過期，請重新建立。',
  duel_unavailable: '這場對決已結束或無法加入。',
  duel_busy: '本房已有一場對決進行中，請稍後再試。',
  tile_already_played: '你已在這個攤位挑戰過，繼續探索其他格子吧。',
  not_on_duel_tile: '請先抵達對決攤位再發起挑戰。',
  invalid_target: '請指定房內另一位玩家。',
  same_player: '練習對決需要另一位玩家加入。',
  answer_unavailable: '這題已由其他玩家搶先作答，正在同步下一題。',
  code_unavailable: '暫時無法建立房號，請重試。',
});

export function createDuelClient({ getSupabase = getSupabaseClient } = {}) {
  async function call(name, args) {
    const supabase = getSupabase();
    if (!supabase) throw new Error('網路連線未設定，暫時無法開始雙人對決。');
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(error.message || '網路對決連線失敗。');
    if (!data?.ok) throw new Error(REASONS[data?.reason] || '對決暫時無法進行，請稍後再試。');
    return data;
  }
  return {
    createFormal: (roomCode, targetUserId, tileIndex) => call('duel_create_formal', {
      p_room_code: roomCode, p_target_user_id: targetUserId, p_tile_index: tileIndex,
    }),
    createPractice: (name, hero) => call('duel_create_practice', { p_name: name, p_hero: hero }),
    joinPractice: (code, name, hero) => call('duel_join_practice', { p_code: code, p_name: name, p_hero: hero }),
    acceptFormal: id => call('duel_accept_formal', { p_id: id }),
    getState: id => call('duel_get_state', { p_id: id }),
    answer: (id, questionIndex, choice) => call('duel_answer', {
      p_id: id, p_question_index: questionIndex, p_choice: choice,
    }),
    cancel: id => call('duel_cancel', { p_id: id }),
  };
}
