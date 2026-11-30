import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTION_BANK, getRoomQuestion } from '../src/room-questions.js';
import * as roomQuestions from '../src/room-questions.js';
import { EVENTS } from '../src/content.js';
import fs from 'node:fs';

test('room questions have complete safe education metadata and one clear good option', () => {
  assert.ok(QUESTION_BANK.length >= 36);
  const ids = new Set();
  for (const q of QUESTION_BANK) {
    assert.ok(!ids.has(q.id)); ids.add(q.id);
    for (const key of ['id', 'title', 'speaker', 'story', 'action', 'reflection']) assert.equal(typeof q[key], 'string');
    assert.equal(q.options.length, 3);
    assert.equal(q.options.filter(o => o.good === true).length, 1);
    assert.ok(q.options.every(o => typeof o.good === 'boolean' && o.text && o.feedback));
    assert.ok(['school-reward', 'school-growth'].includes(q.source));
    assert.ok(['C1', 'C2'].includes(q.competency));
    assert.ok(Array.isArray(q.tags) && q.tags.length > 0);
  }
});

test('specialist rooms select suitable questions by their actual purpose', () => {
  const cases = {
    圖書室: 'library', 圖書館: 'library', 理化實驗室: 'science', 生物實驗室: 'science',
    電腦教室一: 'computer', 資訊機房: 'computer', 音樂教室: 'music', 美術教室: 'art',
    木藝教室: 'woodworking', 餐飲教室: 'culinary', 健康中心: 'health', 輔導室: 'counseling',
    諮商會議室: 'counseling', 教務處: 'office', 學務處: 'office', 總務處: 'office', 校長室: 'office',
    '701 教室': 'classroom', 資源班: 'inclusive', 特教教室: 'inclusive',
    生科教室一: 'makerspace', 科技智慧教室: 'makerspace', 資源回收室: 'recycle',
    新大樓會議室: 'meeting', 語言教室: 'language', 員生合作社: 'store',
    體育器材室: 'equipment', 檔案室: 'archive', 表藝教室: 'performance', 桌遊教室: 'boardgame',
    會客室: 'visitor', 非營利幼兒園: 'community', 活動中心大禮堂: 'performance',
    教練室: 'sports', 輕艇隊訓練室: 'sports',
  };
  for (const [name, tag] of Object.entries(cases)) {
    for (let turn = 1; turn <= 3; turn++) assert.ok(getRoomQuestion({ id: name, name }, turn).tags.includes(tag), name);
  }
});

test('room name takes priority over generic metadata and legacy zone', () => {
  assert.ok(getRoomQuestion({ name: '圖書室', zone: 'multi', purpose: '辦公' }).tags.includes('library'));
  assert.ok(getRoomQuestion({ name: '諮商會議室', zone: 'multi' }).tags.includes('counseling'));
  assert.ok(getRoomQuestion({ name: '木藝教室', zone: 'grade8mid' }).tags.includes('woodworking'));
});

test('selection is deterministic, varies across turns, and does not share mutable options', () => {
  const room = { id: 'library-101', name: '圖書室' };
  const first = getRoomQuestion(room, 1, 0);
  assert.deepEqual(first, getRoomQuestion(room, 1, 0));
  assert.notEqual(first.id, getRoomQuestion(room, 2, 0).id);
  assert.notEqual(first.id, getRoomQuestion(room, 1, 1).id);
  first.options[0].text = 'mutated';
  assert.notEqual(getRoomQuestion(room, 1, 0).options[0].text, 'mutated');
});

test('missing or malformed room input safely selects a classroom question', () => {
  for (const room of [null, undefined, {}, 7, { name: 7 }]) {
    assert.ok(getRoomQuestion(room, NaN, Infinity).tags.includes('classroom'));
  }
  assert.ok(getRoomQuestion('圖書館').tags.includes('library'));
  assert.ok(getRoomQuestion({ name: '未命名空間', purpose: '電腦教室' }).tags.includes('computer'));
});

test('school PDF adaptations retain exact page/clause references without private paths', () => {
  const derived = QUESTION_BANK.filter(q => q.sourceDocument === 'school-standard-20261128');
  assert.ok(derived.length >= 24);
  assert.deepEqual(roomQuestions.SCHOOL_STANDARD_QUESTIONS, derived);
  for (const q of derived) {
    assert.match(q.sourceRef, /^記功獎懲標準表\.pdf，第 1 頁，/);
    assert.ok(!/[A-Z]:\\/.test(JSON.stringify(q)));
  }
  for (const section of ['伍', '陸', '柒', '拾第', '拾壹', '拾貳']) {
    assert.ok(derived.some(q => q.sourceRef.includes(section)), section);
  }
});

test('fire equipment room does not select computer-account scenarios', () => {
  assert.ok(getRoomQuestion({ name: '消防機房' }).tags.includes('equipment'));
});

test('download snapshots contain the current referenced questions and no private source path', () => {
  const json = JSON.parse(fs.readFileSync(new URL('../public/question-bank/school-standard-questions.json', import.meta.url), 'utf8'));
  const markdown = fs.readFileSync(new URL('../public/question-bank/school-standard-questions.md', import.meta.url), 'utf8');
  assert.equal(json.metadata.sourceRevisionDate, null);
  assert.equal(json.metadata.questionCount, roomQuestions.SCHOOL_STANDARD_QUESTIONS.length);
  assert.deepEqual(json.questions, roomQuestions.SCHOOL_STANDARD_QUESTIONS);
  assert.ok(!/Z:\\|03_註冊組長/.test(JSON.stringify(json) + markdown));
  for (const q of json.questions) {
    assert.ok(markdown.includes(q.id));
    assert.ok(markdown.includes(q.sourceRef));
    assert.ok(markdown.includes(q.options.find(o => o.good).feedback));
  }
});

test('all 238 scenarios use grounded campus scenes, balanced options and tailored feedback', () => {
  const mascotPattern = /精靈・|龍・|企鵝・|貓頭鷹・|機器人・|熊・|兔・|浣熊・|狐狸・/;
  const all = [...QUESTION_BANK, ...Object.values(EVENTS).flat()];
  assert.ok(QUESTION_BANK.length >= 200);
  assert.equal(all.length, 238);
  assert.ok(roomQuestions.SCHOOL_STANDARD_QUESTIONS.length >= 80);
  for (const clause of ['伍第 13 款', '拾壹第 12 款', '陸第 3 款', '拾貳第 3 款', '拾壹第 2 款', '拾第 3 款']) {
    assert.ok(roomQuestions.SCHOOL_STANDARD_QUESTIONS.some(q => q.sourceRef.includes(clause)), `Missing ${clause}`);
  }
  for (const q of all) {
    assert.ok(!mascotPattern.test(q.speaker), `${q.id} still uses mascot speaker: ${q.speaker}`);
    const good = q.options.find(o => o.good);
    const wrongs = q.options.filter(o => !o.good);
    const minWrongLen = Math.min(...wrongs.map(o => o.text.length));
    assert.ok(good.text.length <= Math.max(24, minWrongLen * 1.75), `${q.id} good option too long (${good.text.length} vs ${minWrongLen})`);
    for (const o of q.options) assert.ok(o.feedback.length >= 12, `${q.id} short feedback`);
  }
});
