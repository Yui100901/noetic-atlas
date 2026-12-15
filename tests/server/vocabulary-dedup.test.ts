import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Store } from '../../server/core/store.js';
import { questionSchema } from '../../server/core/validation.js';
import {
  applyQuestionImport,
  previewQuestionImport,
} from '../../server/modules/question-imports/service.js';
import { importShare, planShareImport } from '../../server/modules/sharing/service.js';
import type { Question } from '../../shared/models/types.js';
import { importQuestionFeatures } from '../../shared/questions/import-dedup.js';
import { bulkImportDecision } from '../../web/shared/lib/import-review-state.js';
import {
  exportPackageQuestionPreviewContext,
  importDataPackage,
  previewDataPackage,
} from '../../server/modules/transfer/packages.js';

function card(headword: string, meaningPrompt: string, id = headword): Question {
  return questionSchema.parse({
    id,
    title: '词卡',
    type: 'short_answer',
    stemMarkdown:
      '请回忆其英文含义、中文释义、主要词性及使用方式；可尝试先口头或书面造句，再查看释义与来源用例。',
    answerMarkdown: meaningPrompt,
    status: 'pending',
    vocabulary: {
      language: 'en',
      headword,
      meaningPrompt,
      acceptedAnswers: [headword],
      pronunciations: [],
    },
  }) as Question;
}

test('word cards cannot be reused by generic instructions, title, gloss, language mismatch or an ID collision', (t) => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const apple = card('apple', '苹果'),
    apologise = card('apologise', '道歉');
  const data = {
    format: 'learning-share',
    schemaVersion: 1,
    title: '词卡',
    exportedAt: new Date().toISOString(),
    domains: [],
    categories: [],
    tags: [],
    assets: [],
    questions: [apologise, apple],
    papers: [],
    questionBanks: [],
  };
  const initial = planShareImport(store, data).preview;
  assert.deepEqual(initial.dedup!.counts, { new: 2, exact: 0, similar: 0 });
  const decisions = bulkImportDecision(initial.dedup!, [], 'keep');
  assert.deepEqual(decisions, []);
  importShare(store, data, initial.fingerprint, { decisions });
  assert.equal(store.all('questions').length, 2);
  assert.deepEqual(planShareImport(store, data).preview.dedup!.counts, {
    new: 0,
    exact: 2,
    similar: 0,
  });
  assert.deepEqual(importQuestionFeatures(apple).tokens, []);
  const alt = card('apple', '苹果', 'ja');
  alt.vocabulary!.language = 'ja';
  const incoming = [
    alt,
    card('fruit', '苹果', 'apple'),
    { ...card('generic', '新题'), vocabulary: undefined },
  ];
  assert.deepEqual(previewQuestionImport(store, incoming).counts, { new: 3, exact: 0, similar: 0 });
  applyQuestionImport(store, incoming);
  assert.equal(store.all('questions').length, 5);
  assert.equal(store.require<Question>('questions', 'apple').vocabulary!.headword, 'apple');
});

test('same lexical head ranks matching senses above different forms and distinct senses in both candidate paths', (t) => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const bank = card('bank', '银行');
  const alternate = card('bank', '河岸', 'shore');
  const variant = card('bank', '银行', 'plural');
  variant.vocabulary!.acceptedAnswers.push('banks');
  const revised = { ...bank, id: 'new', explanationMarkdown: '新例句' };
  const rows = [alternate, variant, revised];
  const initial = previewQuestionImport(store, [...rows, bank]);
  assert.deepEqual(
    initial.items[3]!.candidates.map((c) => c.score),
    [96, 85, 70],
  );
  for (const q of rows) store.put('questions', q.id, q);
  const preview = previewQuestionImport(store, [bank, { ...bank, id: 'copy' }]);
  assert.deepEqual(
    preview.items[0]!.candidates.map((c) => c.id),
    ['new', 'plural', 'shore'],
  );
  assert.match(preview.items[0]!.candidates.at(-1)!.reason, /义项/);
  assert.equal(preview.items[1]!.kind, 'exact');
});

test(
  '1.0 English ZIP leaves independent entries new, then fully reuses identical records',
  { skip: !process.env.NOETIC_ENGLISH_ZIP },
  async (t) => {
    const store = new Store(':memory:');
    t.after(() => store.db.close());
    const dataBase64 = await readFile(process.env.NOETIC_ENGLISH_ZIP!, 'base64');
    const first = await previewDataPackage(store, { dataBase64 });
    const context = exportPackageQuestionPreviewContext(store, first.fingerprint)!;
    const words = first.dedup!.items.filter((item) => context.questions[item.index]!.vocabulary);
    t.diagnostic(JSON.stringify(first.dedup!.counts));
    assert.equal(words.length, 10000);
    assert.equal(words.filter((q) => q.kind !== 'new').length, 0);
    const decisions = bulkImportDecision(first.dedup!, [], 'both');
    await importDataPackage(store, {
      dataBase64,
      confirmed: true,
      expectedFingerprint: first.fingerprint,
      decisions,
    });
    const again = await previewDataPackage(store, { dataBase64 });
    assert.deepEqual(again.dedup!.counts, { new: 0, similar: 0, exact: 10294 });
  },
);
