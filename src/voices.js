import {setMusicDuck} from './audio.js';

export const VOICE_CUES = ['turn', 'roll', 'good', 'oops', 'special', 'win'];

export const HERO_VOICES = {
  'basketball-ace': {
    voiceName: 'Ellis',
    lines: {
      turn: '該我上場囉～熱身完畢！',
      roll: '看我三分球擲骰，衝啊！',
      good: '耶！這波超神，金幣進袋！',
      oops: '哎呀失誤了！下回合討回來！',
      special: '秘密招式發動，全場看我！',
      win: '全場歡呼！MVP 就是我啦！',
    },
  },
  'track-sprinter': {
    voiceName: 'Kai',
    lines: {
      turn: '換我啦！快點快點等不及了！',
      roll: '加速衝刺，給我大點數！',
      good: '破紀錄啦！領先就是爽！',
      oops: '煞車不及啦！荷包在哭！',
      special: '全速開外掛，誰都追不到！',
      win: '第一名衝線！風都追不上我！',
    },
  },
  'street-dancer': {
    voiceName: 'Ruby',
    lines: {
      turn: 'Yo～輪到我接管全場節奏囉！',
      roll: 'Drop the beat！骰子跳起來！',
      good: '水啦！這節奏簡直完美！',
      oops: '唉唷踩空拍了，好糗喔！',
      special: 'Free Style 時間，看我秀一手！',
      win: '全場尖叫！今晚焦點就是我！',
    },
  },
  'kendo-captain': {
    voiceName: 'Hugo',
    lines: {
      turn: '輪到在下了，集中精神！',
      roll: '氣合十足，看我一擊擲出！',
      good: '漂亮！這就是鍛鍊的成果！',
      oops: '大意了……下次絕不失手！',
      special: '秘技出鞘，承讓了各位！',
      win: '勝負已定，承蒙各位指教！',
    },
  },
  'science-maker': {
    voiceName: 'Chloe',
    lines: {
      turn: '嘿嘿～該我來做個小實驗囉！',
      roll: '根據機率公式，這把必中！',
      good: '太棒啦！實驗大成功耶！',
      oops: '咦？公式怎麼算錯了啦！',
      special: '最新發明啟動，注意看喔！',
      win: '科學萬歲！冠軍數據達標！',
    },
  },
  'code-maker': {
    voiceName: 'Leo',
    lines: {
      turn: '輪到我執行回合指令囉！',
      roll: '祈禱不要出 Bug，擲骰啟動！',
      good: '編譯零錯誤！獎勵收好收滿！',
      oops: '完蛋，系統當機啦救命！',
      special: '外掛模組載入，看我超車！',
      win: '通關成功！完美寫下傳說！',
    },
  },
  'math-strategist': {
    voiceName: 'Noah',
    lines: {
      turn: '該我出手啦，計畫通！',
      roll: '算好步數了，就停這一格！',
      good: '哈哈！一切都在掌握之中！',
      oops: '這劇本跟我算的不一樣啊！',
      special: '關鍵道具登場，逆轉局勢！',
      win: '最佳策略完勝，收工慶功！',
    },
  },
  'chess-tactician': {
    voiceName: 'Reid',
    lines: {
      turn: '輪到我落子了，請看仔細。',
      roll: '這一步，早已算到三回合後。',
      good: '正如所料，輕鬆收入囊中。',
      oops: '唔……竟有意外的變數。',
      special: '布局完成，準備收網吧。',
      win: '將軍，這盤棋我拿下了。',
    },
  },
  'astronomy-observer': {
    voiceName: 'Luna',
    lines: {
      turn: '輪到我囉～星星會指引方向！',
      roll: '許個願吧，流星快帶我飛！',
      good: '哇～好閃亮的好運降臨了！',
      oops: '哎呀，今天水逆了嗎……',
      special: '星光祝福發動，閃耀全場！',
      win: '摘到最亮的星啦，太開心了！',
    },
  },
  'puzzle-detective': {
    voiceName: 'Sam',
    lines: {
      turn: '嘿，輪到名偵探大川登場啦！',
      roll: '真相只有一個，骰子給答案！',
      good: '賓果！破案獎金我收下了！',
      oops: '糟了，中了犯人的陷阱啦！',
      special: '關鍵證物出擊，看你往哪跑！',
      win: '完美破案！今晚請喝珍奶！',
    },
  },
  'language-magician': {
    voiceName: 'Misa',
    lines: {
      turn: '登登～魔法秀輪到我上場囉！',
      roll: '見證奇蹟的時刻，變出六點！',
      good: '哇哈哈！幸運魔法大成功！',
      oops: '嗚哇，魔術穿幫了啦別看！',
      special: '華麗卡片召喚，驚喜來囉！',
      win: '謝謝觀眾掌聲！魔法大勝利！',
    },
  },
  'nature-researcher': {
    voiceName: 'Flora',
    lines: {
      turn: '該我出發去校園探險囉！',
      roll: '吹吹幸運風，向前走吧！',
      good: '太好了！今天收穫滿滿呢！',
      oops: '哇啊踩到小石頭了，沒事沒事！',
      special: '大自然的禮物，幫我加油吧！',
      win: '太棒啦！最棒的校園大冒險！',
    },
  },
};

const base = import.meta.env?.BASE_URL ?? './';
const voicePool = new Map();
let activeVoice = null;
let duckTimer = null;
let lastTriggerKey = '';
let lastTriggerAt = 0;

export function getVoiceLine(heroId, cue) {
  return HERO_VOICES[heroId]?.lines?.[cue] ?? null;
}

export function getVoiceUrl(heroId, cue) {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}audio/voices/${heroId}/${cue}.mp3`;
}

export function syncHeroVoiceVolume(settings = {}) {
  const vol = typeof settings.volume === 'number' && Number.isFinite(settings.volume)
    ? Math.min(1, Math.max(0, settings.volume))
    : 0.45;
  if (settings.muted || vol === 0) {
    stopHeroVoice();
    return;
  }
  if (activeVoice) {
    activeVoice.volume = Math.min(1, vol * 1.15);
  }
}

export function stopHeroVoice() {
  if (duckTimer) {
    clearTimeout(duckTimer);
    duckTimer = null;
  }
  if (activeVoice) {
    activeVoice.onended = null;
    activeVoice.onerror = null;
    try {
      activeVoice.pause();
      activeVoice.currentTime = 0;
    } catch { /* Safe stop. */ }
    activeVoice = null;
  }
  setMusicDuck(false);
}

export function speakHero(heroId, cue, settings = {}, onSpeak = null) {
  const text = getVoiceLine(heroId, cue);
  if (!text) return null;

  const now = Date.now();
  const key = `${heroId}:${cue}`;
  if (key === lastTriggerKey && now - lastTriggerAt < 350) {
    return { heroId, cue, text, played: false, throttled: true };
  }
  lastTriggerKey = key;
  lastTriggerAt = now;

  if (typeof onSpeak === 'function') {
    onSpeak({ heroId, cue, text });
  }

  const vol = typeof settings.volume === 'number' && Number.isFinite(settings.volume)
    ? Math.min(1, Math.max(0, settings.volume))
    : 0.45;
  if (typeof globalThis.Audio === 'undefined' || settings.muted || vol === 0) {
    return { heroId, cue, text, played: false };
  }

  try {
    stopHeroVoice();
    const url = getVoiceUrl(heroId, cue);
    let audio = voicePool.get(key);
    if (!audio) {
      audio = new globalThis.Audio(url);
      audio.preload = 'auto';
      voicePool.set(key, audio);
    }
    audio.currentTime = 0;
    audio.volume = Math.min(1, vol * 1.15);
    activeVoice = audio;
    setMusicDuck(true);

    const cleanup = ev => {
      if (ev?.type === 'error' && voicePool.get(key) === audio) {
        voicePool.delete(key);
      }
      if (activeVoice !== audio) return;
      activeVoice.onended = null;
      activeVoice.onerror = null;
      activeVoice = null;
      if (duckTimer) {
        clearTimeout(duckTimer);
        duckTimer = null;
      }
      setMusicDuck(false);
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    duckTimer = setTimeout(() => cleanup(), 8000);
    audio.play().catch(() => cleanup());
    return { heroId, cue, text, played: true };
  } catch {
    setMusicDuck(false);
    return { heroId, cue, text, played: false };
  }
}
