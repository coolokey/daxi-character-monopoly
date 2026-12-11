export const MAX_BAG_SIZE = 3;
export const OVERFLOW_COINS = 25;
export const COOP_DISCOUNT = 5;

export const ITEMS = [
  {
    id: 'umbrella',
    name: '泡泡晴天傘',
    icon: '☂️',
    badge: '防護',
    price: 20,
    phases: ['roll', 'event', 'end'],
    summary: '開啟友善護盾，自動擋掉下一次命運卡扣幣或免付一次他人教室使用費，並額外獲得 ＋15 禮貌紅利。',
    flavor: '撐傘不只是防泡泡雨，更是禮貌借過的好信號！',
  },
  {
    id: 'chicken-soup',
    name: '暖心雞湯',
    icon: '🍲',
    badge: '加倍',
    price: 25,
    phases: ['roll', 'room', 'event', 'end'],
    summary: '下一次完成新情境題時，金幣獎勵加倍（＋30 → ＋60）。',
    flavor: '喝完一碗，連題目都變得親切起來。',
  },
  {
    id: 'magnifier',
    name: '偵探放大鏡',
    icon: '🔍',
    badge: '提示',
    price: 25,
    phases: ['room', 'event'],
    summary: '在生活情境答題時使用，刪去 1 個錯誤選項（互動題顯示步驟提示）。',
    flavor: '狐狸偵探小探友情贊助，這次不用夾在耳朵上了。',
  },
  {
    id: 'remote-dice',
    name: '遙控小骰子',
    icon: '🎯',
    badge: '精準',
    price: 45,
    phases: ['roll'],
    summary: '指定本回合前進 1～6 步，沿固定路線逐格前進，不跳過任何校舍。',
    flavor: '精準停在想逛的教室前，絕不抄近路！',
  },
  {
    id: 'toolkit',
    name: '教室美化工具箱',
    icon: '🧰',
    badge: '布置',
    price: 30,
    phases: ['end'],
    summary: '任選自己 1 間未滿 3 級的教室，免費升級布置＋1 級（省下 40 金幣）。',
    flavor: '螺絲發誓這次真的帶了起子，不是蝴蝶結。',
  },
  {
    id: 'megaphone',
    name: '友善大聲公',
    icon: '📣',
    badge: '互助',
    price: 40,
    phases: ['roll', 'end'],
    summary: '花費 40 金幣（合作社區折 5 → 35）替夥伴加油：對方獲 ＋35 金幣，自己獲 ＋25 金幣（幫落後夥伴改拿 ＋35 金幣，在合作社區買剛好回本！）。',
    flavor: '「你超棒的！」全校操場都聽見了。',
  },
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map(item => [item.id, item]));
export const ITEM_IDS = ITEMS.map(item => item.id);

/** Returns the shop price of an item, applying a discount in the health/co-op district. */
export function getItemPrice(itemId, zoneId) {
  const item = ITEM_MAP[itemId];
  if (!item) throw Error('找不到這個道具');
  return zoneId === 'health' ? Math.max(5, item.price - COOP_DISCOUNT) : item.price;
}
