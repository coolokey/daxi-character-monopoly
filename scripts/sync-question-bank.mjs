import fs from 'node:fs/promises';
import { QUESTION_BANK, SCHOOL_STANDARD_QUESTIONS } from '../src/room-questions.js';

const meta = {
  title: '記功獎懲標準表・正向情境改編題庫',
  sourceDocument: 'school-standard-20261128',
  sourceFile: '記功獎懲標準表.pdf',
  sourcePage: 1,
  sourceRevisionDate: null,
  preparedDate: '2026-11-29',
  questionCount: SCHOOL_STANDARD_QUESTIONS.length,
  totalRoomQuestionCount: QUESTION_BANK.length,
  notice: '來源文件未標示修訂日期，正式適用版本仍需校方核對。本檔完整涵蓋《記功獎懲標準表.pdf》第 1 頁 6 大類具體生活條款之原創教育改編，非真實處分、不承諾嘉獎或銷過，錯選可重試。',
};

await fs.writeFile(
  new URL('../public/question-bank/school-standard-questions.json', import.meta.url),
  JSON.stringify({ metadata: meta, questions: SCHOOL_STANDARD_QUESTIONS }, null, 2) + '\n',
  'utf8',
);

const letters = ['A', 'B', 'C'];
const lines = [
  `# ${meta.title}`,
  '',
  `整理日期：${meta.preparedDate}。本檔收錄 ${meta.questionCount} 題；全部場所／通用題庫共 ${meta.totalRoomQuestionCount} 題。`,
  '',
  meta.notice,
  '',
  '每題只有一項正向做法；其他選項的回饋用於提示與重試，不扣真實品德分數。',
  '',
];

SCHOOL_STANDARD_QUESTIONS.forEach((q, idx) => {
  const goodIdx = q.options.findIndex(o => o.good);
  lines.push(
    `## ${idx + 1}．${q.title}`,
    '',
    `題目 ID：${q.id}。分類：${q.tags.join('、')}。`,
    '',
    `場景：${q.speaker}`,
    '',
    q.story,
    '',
    `**情境問題：${q.action}**`,
    '',
  );
  q.options.forEach((o, i) => {
    lines.push(`${letters[i]}．${o.text}`, '', `解析：${o.feedback}`, '');
  });
  lines.push(
    `**正向做法：${letters[goodIdx]}。**`,
    '',
    `反思：${q.reflection}`,
    '',
    `能力對應：${q.competency === 'C1' ? 'C1 道德實踐與公民意識' : 'C2 人際關係與團隊合作'}。`,
    '',
    `來源對照：${q.sourceRef}。`,
    '',
  );
});

await fs.writeFile(
  new URL('../public/question-bank/school-standard-questions.md', import.meta.url),
  lines.join('\n'),
  'utf8',
);

console.log(`Synced ${SCHOOL_STANDARD_QUESTIONS.length} school standard questions (total bank: ${QUESTION_BANK.length}).`);
