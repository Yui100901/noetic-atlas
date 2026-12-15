import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFocusItems } from '../../server/modules/focus-review/service.js';
import { Store } from '../../server/core/store.js';
import { questionSchema } from '../../server/core/validation.js';
import {
  buildPaper,
  createAttempt,
  isCorrect,
  validateAttemptSnapshot,
} from '../../server/modules/practice/service.js';
import { reverseVocabularyQuestion } from '../../server/modules/practice/vocabulary-practice.js';
import {
  auditReversePrompts,
  disjointReversePrompts,
} from '../../scripts/content/vocabulary/check-reverse.js';
import { validatePack } from '../../scripts/content/manage.js';
import { readDataPackage } from '../../shared/packages/data-package.js';
import type { Question } from '../../shared/models/types.js';
import { prepareEnglishReverse } from '../../shared/questions/english-reverse.js';
import { vocabularyIssues } from '../../shared/questions/vocabulary.js';

function word(headword: string, meaningPrompt: string): Question {
  return questionSchema.parse({
    id: 'EN-V-' + headword,
    title: headword,
    type: 'short_answer',
    stemMarkdown: '**' + headword + '**\n\n请回忆其英文含义、中文释义及搭配。',
    sourceRefs: [{ label: 'WordNet', url: 'https://wordnet.princeton.edu/' }],
    answerMarkdown: '中文义项：' + meaningPrompt,
    explanationMarkdown: '例句',
    vocabulary: {
      language: 'en',
      headword,
      meaningPrompt,
      acceptedAnswers: [headword],
      pronunciations: [],
    },
    status: 'pending',
  }) as Question;
}

test('catalog repairs only reviewed spellings and disambiguates distinct words with the same gloss', () => {
  const questions = [
    ...['adviser', 'advisor', 'consultant'].map((w) => word(w, '指导教授；顾问')),
    ...['accomplish', 'achieve', 'attain'].map((w) => word(w, '取得；完成；实现；达到')),
    ...['section', 'segment'].map((w) => word(w, '部分')),
  ];
  const pack = validatePack({ schemaVersion: 1, domains: [], tags: [], categories: [], questions });
  const review = auditReversePrompts(questions, pack.questions);
  assert.equal(review.original.length, 3);
  assert.deepEqual(review.unresolved, []);
  assert.deepEqual(review.disabledForReview, []);
  for (const q of pack.questions) {
    const reverse = reverseVocabularyQuestion(q);
    assert.equal(isCorrect(reverse, { value: [q.title] }), true);
    assert.equal(
      isCorrect(reverse, { value: ['advisor'] }),
      ['adviser', 'advisor'].includes(q.title),
    );
    assert.equal(
      isCorrect(reverse, { value: ['adviser'] }),
      ['adviser', 'advisor'].includes(q.title),
    );
    assert.equal(reverse.stemMarkdown.includes(q.title), false);
  }
  assert.match(pack.questions[3]!.vocabulary!.meaningPrompt, /task/);
  assert.equal(new Set(pack.questions.slice(3).map((q) => q.vocabulary!.meaningPrompt)).size, 5);
  assert.deepEqual(prepareEnglishReverse(pack.questions), pack.questions);
  assert.equal(
    disjointReversePrompts([pack.questions[0]!, pack.questions[1]!, questions[2]!]).length,
    0,
  );
  const overlap = structuredClone(questions.slice(0, 3));
  overlap[0]!.vocabulary!.acceptedAnswers.push('advisor');
  assert.equal(disjointReversePrompts(overlap).length, 1);
});

test('new reverse sessions include other lists, preserving old snapshots, custom hints and strict grading', (t) => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const rows = ['adviser', 'advisor', 'consultant'].map((w) => ({
    ...word(w, '指导教授；顾问'),
    status: 'published' as const,
  }));
  for (const row of rows) store.put('questions', row.id, row);
  const paper = buildPaper(store, {
    title: '分词表',
    mode: 'manual',
    description: '',
    practiceKind: 'vocabulary',
    questionIds: [rows[0]!.id],
  });
  const saved = structuredClone(paper);
  const attempt = createAttempt(store, paper, { vocabularyDirection: 'meaning_to_word' });
  assert.match(attempt.questions[0]!.stemMarkdown, /选课/);
  assert.ok(isCorrect(attempt.questions[0]!, { value: ['Advisor'] }));
  validateAttemptSnapshot(attempt);
  const focus = createFocusItems(store, [
    { questionId: rows[0]!.id, direction: 'meaning_to_word' },
  ]);
  assert.deepEqual(focus[0]!.question.blanks, attempt.questions[0]!.blanks);
  assert.deepEqual(paper, saved);
  const legacy = { ...attempt, questions: [reverseVocabularyQuestion(rows[0]!)] };
  validateAttemptSnapshot(legacy);
  assert.equal(isCorrect(legacy.questions[0]!, { value: ['advisor'] }), false);
  const custom = structuredClone(rows);
  custom[0]!.vocabulary!.meaningPrompt = '我的自定义提示';
  custom[1]!.vocabulary!.caseSensitive = true;
  custom[2]!.vocabulary!.reverseEnabled = false;
  assert.deepEqual(prepareEnglishReverse(custom), custom);
  const ambiguous = ['a', 'b'].map((w) => word(w, '字母'));
  assert.equal(auditReversePrompts(ambiguous).disabledForReview.length, 2);
});

test(
  'complete English archive has no disjoint prompts after preparation',
  {
    skip: !process.env.NOETIC_ENGLISH_ZIP,
  },
  async () => {
    const zip = await readDataPackage(await readFile(process.env.NOETIC_ENGLISH_ZIP!));
    const rows = zip.payloads.flatMap((part) => (part.data as { questions: Question[] }).questions);
    const prepared = prepareEnglishReverse(rows);
    const report = auditReversePrompts(rows, prepared);
    assert.equal(report.original.length, 652);
    assert.equal(
      report.original.reduce((n, g) => n + g.cards.length, 0),
      1424,
    );
    assert.deepEqual(report.unresolved, []);
    assert.deepEqual(report.disabledForReview, []);
    for (const { vocabulary: v } of prepared)
      if (v)
        assert.ok(!vocabularyIssues(v).some((issue) => issue.severity === 'error'), v.headword);
  },
);
