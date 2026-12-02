import { createMarbleView } from '../../marble-ui.js';
import { playMinigameCue } from '../sfx.js';

export const marbleAdapter = {
  id: 'k13',
  code: 'K13',
  title: 'K13｜校園彈珠競速台',
  eyebrow: '✦ 大溪校慶夜市攤位・物理彈珠競速',
  markerColor: '#38c4d9',
  selfHandlesPrep: true,
  controlsHint: '選擇第 1～5 軌發射，彈珠滾動時可使用左右輕拍救援。',
  shieldHint: '免疫膠水減速＋落洞 ＋10 金幣',
  mount(_stageEl, _infoEl, _actionEl, { playerName, hero, question, reducedMotion, sfx, onSound, onComplete, finish }) {
    let view = null;
    try {
      view = createMarbleView({
        playerName,
        hero,
        question,
        reducedMotion,
        onSound: cue => (sfx ? sfx(cue) : playMinigameCue(onSound, undefined, cue)),
        onComplete: onComplete || finish,
      });
    } catch (err) {
      throw new Error(err?.message || 'marble_init_failed');
    }
    return {
      fastSolve() {
        return {
          slotIndex: 2,
          coins: 50,
          tier: 'master',
          shieldBonus: 0,
          grantItem: false,
          label: '金品冠軍杯（快速結算）',
        };
      },
      dispose() {
        view?.dispose?.();
        view = null;
      },
    };
  },
};
