import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Store } from '../../server/core/store.js';
import { questionSchema } from '../../server/core/validation.js';
import {
  buildPaper,
  createAttempt,
  submitAttempt,
  validateAttemptSnapshot,
} from '../../server/modules/practice/service.js';
import type { Question } from '../../shared/models/types.js';
import { readDataPackage } from '../../shared/packages/data-package.js';
import {
  checkChoiceDistribution,
  layoutCommonChoices,
} from '../../shared/questions/common-choices.js';
import { groups } from '../../scripts/content/common-2026-10/computer-common.mjs';
import { english } from '../../scripts/content/common-2026-10/language-english.mjs';
import { japanese } from '../../scripts/content/common-2026-10/language-japanese.mjs';
import { chinese } from '../../scripts/content/common-2026-10/language-chinese.mjs';
import { driving } from '../../scripts/content/common-2026-10/driving-common.mjs';
import { stemCommonCatalogs } from '../../scripts/content/common-2026-10/stem-common.mjs';
import { psychologyGroups } from '../../scripts/content/common-2026-10/psychology-common.mjs';
import { economicsGroups } from '../../scripts/content/common-2026-10/economics-common.mjs';
const catalogs = [
  { id: 'computer-common-202610', groups },
  english,
  japanese,
  chinese,
  driving,
  ...stemCommonCatalogs,
  { id: 'psychology-common-202610', groups: psychologyGroups },
  { id: 'economics-common-202610', groups: economicsGroups },
];

test('each finalized 202610 catalog balances answer positions without short cycles', () => {
  let checked = 0;
  for (const { id, groups } of catalogs) {
    const rows = groups.flatMap((g) => g.questions).filter((q) => q.type.endsWith('_choice'));
    const problems = checkChoiceDistribution(
      rows.map((q) => ({ type: q.type, correctAnswers: q.correct })),
    );
    assert.deepEqual(problems, [], id);
    checked += rows.length;
  }
  assert.equal(checked, 496);
  const single = (sequence: string) =>
    [...sequence].map((key) => ({ type: 'single_choice' as const, correctAnswers: [key] }));
  assert.match(checkChoiceDistribution(single('ABCDABCDABCD')).join(), /周期/);
  assert.match(checkChoiceDistribution(single('AAAABB')).join(), /不均衡/);
  assert.match(
    checkChoiceDistribution(
      Array.from({ length: 12 }, () => ({
        type: 'multiple_choice',
        correctAnswers: ['A', 'B', 'C'],
      })),
    ).join(),
    /不均衡/,
  );
});

function question(i: number, multiple = false) {
  const correctAnswers = multiple ? ['A', 'B', 'C'] : ['ABCD'[i % 4]!];
  return questionSchema.parse({
    id: 'ENGLISH-COMMON-202610-SENTENCE-' + String(i + 1).padStart(3, '0'),
    type: multiple ? 'multiple_choice' : 'single_choice',
    title: '选择题' + i,
    stemMarkdown: '选择合适的句子',
    status: 'published',
    options: [...'ABCD'].map((key, i) => ({ key, text: String(i) })),
    answerMarkdown: correctAnswers.map((key) => key + '：' + 'ABCD'.indexOf(key)).join('；'),
    correctAnswers,
    explanationMarkdown: multiple ? '前三项正确，最后一项错误。' : 'A是0，B是1，C是2，D是3。',
  }) as Question;
}

test('new sessions shuffle positions with labels while old papers and attempts keep their grading keys', (t) => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const rows = Array.from({ length: 48 }, (_, i) => question(i, i >= 24));
  for (const q of rows) store.put('questions', q.id, q);
  const paper = buildPaper(store, {
    mode: 'manual',
    title: '常用考点',
    description: '',
    questionIds: rows.map((q) => q.id),
    scoring: { enabled: true },
  });
  const saved = structuredClone(paper);
  const current = createAttempt(store, paper);
  const old = {
    ...structuredClone(current),
    id: 'legacy',
    questions: structuredClone(paper.snapshot),
  };
  assert.deepEqual(checkChoiceDistribution(current.questions), []);
  assert.deepEqual(paper, saved);
  assert.notDeepEqual(
    current.questions.map((q) => q.correctAnswers),
    rows.map((q) => q.correctAnswers),
  );
  const values = (q: Question) =>
    q.correctAnswers.map((key) => q.options.find((o) => o.key === key)!.text).sort();
  for (const [i, q] of current.questions.entries()) {
    assert.deepEqual(values(q), values(rows[i]!));
    const labels = ['0', '1', '2', '3'].map((text) => q.options.find((o) => o.text === text)!.key);
    if (i < 24)
      labels.forEach((key, index) => assert.ok(q.explanationMarkdown.includes(key + '是' + index)));
    else
      assert.equal(
        q.explanationMarkdown,
        labels.slice(0, 3).join('、') + '正确，' + labels[3] + '错误。',
      );
    assert.equal(
      q.answerMarkdown,
      q.correctAnswers.map((key) => key + '：' + labels.indexOf(key)).join('；'),
    );
  }
  for (const attempt of [current, old]) {
    validateAttemptSnapshot(attempt);
    submitAttempt(
      store,
      attempt,
      Object.fromEntries(attempt.questions.map((q) => [q.id, { value: q.correctAnswers }])),
    );
    assert.equal(attempt.objectiveScore, attempt.objectiveMax);
    validateAttemptSnapshot(attempt);
  }
});

test('mathematical units, Japanese comparison subjects, custom references and authored answers survive', () => {
  const q = question(0);
  const guarded = { ...q, answerMarkdown: '自定义答案' };
  const local = { ...q, id: 'local' };
  const physics = {
    ...q,
    id: q.id.replace('ENGLISH', 'PHYSICS'),
    explanationMarkdown: '电流是 2 A，电荷量为 3 C。',
  };
  const japanese = {
    ...q,
    id: q.id.replace('ENGLISH', 'JAPANESE'),
    explanationMarkdown: 'D实际仍表示A更高。',
  };
  const next = layoutCommonChoices([guarded, local, physics, japanese], () => 0);
  assert.equal(next[0], guarded);
  assert.equal(next[1], local);
  assert.equal(next[2]!.explanationMarkdown, physics.explanationMarkdown);
  assert.equal(
    next[3]!.explanationMarkdown,
    next[3]!.options.find((o) => o.text === '3')!.key + '实际仍表示A更高。',
  );
});

for (const [path, count] of [
  [process.env.NOETIC_ENGLISH_ZIP, 24],
  [process.env.NOETIC_COMPUTER_ZIP, 80],
] as const) {
  test(
    'historical catalog retains the same correct texts for ' + count + ' single-choice questions',
    { skip: !path },
    async () => {
      const zip = await readDataPackage(await readFile(path!));
      const rows = zip.payloads
        .flatMap((part) => (part.data as { questions: Question[] }).questions)
        .filter((q) => q.id.includes('COMMON-202610') && q.type.endsWith('_choice'));
      assert.equal(rows.filter((q) => q.type === 'single_choice').length, count);
      assert.ok(checkChoiceDistribution(rows).length);
      const next = layoutCommonChoices(rows, (size) => Math.floor(Math.random() * size));
      assert.deepEqual(checkChoiceDistribution(next), []);
      const correct = (q: Question) =>
        q.options
          .filter((o) => q.correctAnswers.includes(o.key))
          .map((o) => o.text)
          .sort();
      assert.deepEqual(next.map(correct), rows.map(correct));
    },
  );
}
