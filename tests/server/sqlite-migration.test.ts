import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { readdir, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import Fastify from 'fastify';
import { Store } from '../../server/core/store.js';
import { fixtureQuestion, learningSeed } from '../fixtures/learning-seed.js';
import { DEFAULT_SETTINGS } from '../../shared/models/settings.js';
import {
  buildPaper,
  createAttempt,
  submitAttempt,
  createQuickAttempt,
} from '../../server/modules/practice/service.js';
import {
  exportSQLiteMigration,
  sqliteMigrationPlan,
} from '../../server/modules/transfer/sqlite-migration.js';
import { registerAiRoutes } from '../../server/modules/ai/routes.js';
import { configureAiTransport } from '../../shared/ai/ai-transport.js';
import { registerTransferRoutes } from '../../server/modules/transfer/routes.js';
import { ApiError, documentSchema } from '../../server/core/validation.js';
import { archiveAttemptQuestionHistory } from '../../server/modules/questions/history-store.js';
import {
  createDocument,
  documentPage,
  updateDocument,
} from '../../server/modules/library/service.js';
import { documentListQuerySchema } from '../../server/modules/library/list.js';
import { captureDocumentVersion } from '../../server/modules/library/sources.js';
import { createAsset } from '../../server/modules/assets/service.js';
import { recordManualReview } from '../../server/modules/review-scheduler/service.js';
import { taskCommitKey } from '../../server/modules/tasks/commit-marker.js';

test('SQLite migration removes both temporary databases after success or a failed copy', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'atlas-migration-cleanup-test-'));
  const names = ['TEMP', 'TMP', 'TMPDIR'] as const;
  const environment = names.map((name) => process.env[name]);
  const store = new Store(':memory:');
  const scope = { domainIds: [] };
  const fingerprint = sqliteMigrationPlan(store, scope).preview.fingerprint;
  try {
    for (const name of names) process.env[name] = parent;
    const result = await exportSQLiteMigration(store, scope, fingerprint);
    assert.equal(Buffer.from(result.bytes.subarray(0, 16)).toString(), 'SQLite format 3\0');
    assert.deepEqual(await readdir(parent), []);

    store.database.backupTo = async (path) => {
      writeFileSync(path, 'incomplete test copy');
      throw new Error('simulated backup failure');
    };
    await assert.rejects(
      exportSQLiteMigration(store, scope, fingerprint),
      /simulated backup failure/,
    );
    assert.deepEqual(await readdir(parent), []);
  } finally {
    for (const [index, name] of names.entries()) {
      if (environment[index] === undefined) delete process.env[name];
      else process.env[name] = environment[index];
    }
    store.database.close();
    if ((await readdir(parent)).length === 0) await rmdir(parent);
  }
});

function fixture(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-migration-test-')),
    store = new Store(':memory:'),
    copies: Store[] = [];
  t.after(() => {
    store.database.close();
    for (const copy of copies) copy.database.close();
    const target = resolve(dir);
    assert.equal(dirname(target), resolve(tmpdir()));
    assert.ok(basename(target).startsWith('atlas-migration-test-'));
    rmSync(target, { recursive: true, force: true });
  });
  const seed = learningSeed();
  for (const table of ['domains', 'categories', 'tags', 'questions'] as const)
    for (const row of seed[table]) store.put(table, row.id, row);
  store.put('domains', 'other', { id: 'other', name: '其他领域', description: '', sortOrder: 1 });
  store.put('categories', 'other-category', {
    id: 'other-category',
    domainId: 'other',
    parentId: null,
    name: '其他基础',
    description: '',
    sortOrder: 0,
  });
  store.put(
    'questions',
    'OTHER-DEPENDENCY',
    fixtureQuestion('OTHER-DEPENDENCY', 'true_false', {
      categoryIds: ['other-category'],
      tagIds: [],
    }),
  );
  store.put(
    'questions',
    'OTHER-PRIVATE',
    fixtureQuestion('OTHER-PRIVATE', 'true_false', {
      stemMarkdown: 'PRIVATE-UNRELATED-BODY-MUST-NOT-LEAK',
      categoryIds: ['other-category'],
      tagIds: [],
    }),
  );
  store.put('settings', 'system', structuredClone(DEFAULT_SETTINGS));
  const paper = buildPaper(store, {
    id: 'mixed',
    title: '跨领域题集',
    description: '',
    mode: 'manual',
    questionIds: ['FIXTURE-BOOL', 'OTHER-DEPENDENCY'],
  });
  store.put('papers', paper.id, paper);
  const otherPaper = buildPaper(store, {
    id: 'unrelated',
    title: '不相关题集',
    description: '',
    mode: 'manual',
    questionIds: ['OTHER-DEPENDENCY', 'OTHER-PRIVATE'],
  });
  store.put('papers', otherPaper.id, otherPaper);
  const attempt = submitAttempt(store, createAttempt(store, paper), {
    'FIXTURE-BOOL': { value: 'false' },
    'OTHER-DEPENDENCY': { value: 'true' },
  });
  const draft = createAttempt(store, paper);
  submitAttempt(store, createAttempt(store, otherPaper), { 'OTHER-PRIVATE': { value: 'false' } });
  const stamp = '2026-11-06T00:00:00.000Z';
  store.put('study', 'FIXTURE-BOOL', {
    questionId: 'FIXTURE-BOOL',
    favorite: true,
    mastery: 1,
    notes: '保留领域笔记',
    nextReviewAt: null,
    lastReviewedAt: null,
    wrongCount: 2,
  });
  store.database.putRecord('ai_settings', 'local', {
    enabled: true,
    baseUrl: 'https://example.com/v1',
    model: 'test',
    supportsImages: false,
    sendImages: false,
    timeoutSeconds: 60,
    maxTokens: 8192,
    key: 'SECRET-MIGRATION-TEST',
    fallbacks: [
      {
        modelId: 'backup',
        enabled: false,
        baseUrl: 'https://backup.example/v1',
        model: 'backup',
        supportsImages: false,
        timeoutSeconds: 30,
        maxTokens: 4096,
        key: 'FALLBACK-CREDENTIAL-MIGRATION',
      },
    ],
  });
  const run = {
    id: 'AI-MIGRATION',
    kind: 'explain',
    status: 'completed',
    createdAt: stamp,
    model: 'test',
    result: { explanationMarkdown: '解释历史', followUpsMarkdown: '', pitfallsMarkdown: '' },
    questionIds: ['FIXTURE-BOOL'],
    warnings: [],
    _context: { questionVersions: {}, sourceByItem: {} },
  };
  store.database.putRecord('ai_runs', run.id, run);
  const otherRun = {
    ...run,
    id: 'AI-UNRELATED',
    questionIds: ['OTHER-PRIVATE'],
    result: { ...run.result, explanationMarkdown: 'PRIVATE-UNRELATED-AI-MUST-NOT-LEAK' },
  };
  store.database.putRecord('ai_runs', otherRun.id, otherRun);
  const open = (bytes: Uint8Array) => {
    const path = join(dir, `copy-${crypto.randomUUID()}.sqlite`);
    writeFileSync(path, bytes);
    const copy = new Store(path);
    copies.push(copy);
    return copy;
  };
  return { store, attempt, draft, open };
}

test('domain SQLite migration preserves whole mixed attempts, drafts, learning evidence and AI history without reverse scope expansion', async (t) => {
  const { store, attempt, draft, open } = fixture(t),
    before = store.database.records('attempts');
  // Prepopulate all caches; excluded content must disappear from them as well.
  store.database.projections.refreshAll();
  store.database.imports.ensure();
  const selection = { domainIds: ['fixture-computer'] },
    plan = sqliteMigrationPlan(store, selection);
  assert.equal(plan.preview.seedQuestions, 6);
  assert.equal(plan.preview.dependencyQuestions, 1);
  const result = await exportSQLiteMigration(store, selection, plan.preview.fingerprint),
    copy = open(result.bytes);
  assert.equal(copy.all('questions').length, 7);
  assert.equal(copy.get('questions', 'OTHER-PRIVATE'), undefined);
  assert.ok(copy.get('papers', 'mixed'));
  assert.equal(copy.get('papers', 'unrelated'), undefined);
  assert.deepEqual(copy.get('attempts', attempt.id), store.get('attempts', attempt.id));
  assert.deepEqual(copy.get('attempts', draft.id), store.get('attempts', draft.id));
  assert.ok(copy.get('learning_results', attempt.id));
  assert.equal(copy.get('study', 'FIXTURE-BOOL').notes, '保留领域笔记');
  assert.equal(copy.database.getRecord<any>('ai_settings', 'local').key, '');
  assert.equal(copy.database.getRecord<any>('ai_settings', 'local').fallbacks[0].key, '');
  assert.equal(
    store.database.getRecord<any>('ai_settings', 'local').fallbacks[0].key,
    'FALLBACK-CREDENTIAL-MIGRATION',
  );
  assert.ok(copy.database.getRecord('ai_runs', 'AI-MIGRATION'));
  assert.equal(copy.database.getRecord('ai_runs', 'AI-UNRELATED'), undefined);
  assert.equal(
    copy.database.one(
      copy.database.query
        .selectFrom('question_import_index')
        .select('id')
        .where('id', '=', 'OTHER-PRIVATE'),
    ),
    undefined,
  );
  assert.equal(
    copy.database.one(
      copy.database.query
        .selectFrom('search_read_model')
        .select('source_id')
        .where('source_id', '=', 'OTHER-PRIVATE'),
    ),
    undefined,
  );
  const bytes = Buffer.from(result.bytes);
  for (const secret of [
    'SECRET-MIGRATION-TEST',
    'FALLBACK-CREDENTIAL-MIGRATION',
    'PRIVATE-UNRELATED-BODY-MUST-NOT-LEAK',
    'PRIVATE-UNRELATED-AI-MUST-NOT-LEAK',
  ])
    assert.equal(bytes.includes(Buffer.from(secret)), false);
  assert.deepEqual(store.database.records('attempts'), before);
  assert.equal(store.database.getRecord<any>('ai_settings', 'local').key, 'SECRET-MIGRATION-TEST');
  assert.equal(copy.database.storageHealth(true).integrity?.[0], 'ok');
});

test('overall SQLite migration retains private records and standalone drafts, while stale previews reject before export', async (t) => {
  const { store, open } = fixture(t),
    selection = { domainIds: [] };
  store.put('ai_workspace_drafts', 'unscoped-ai-draft', {
    id: 'unscoped-ai-draft',
    kind: 'import',
    contextId: null,
    state: { text: '独立导入草稿' },
    createdAt: '2026-11-06T00:00:00.000Z',
    updatedAt: '2026-11-06T00:00:00.000Z',
  });
  const stale = sqliteMigrationPlan(store, selection).preview;
  store.put('study', 'OTHER-PRIVATE', {
    questionId: 'OTHER-PRIVATE',
    favorite: false,
    mastery: null,
    notes: '预览后改变',
    nextReviewAt: null,
    lastReviewedAt: null,
    wrongCount: 0,
  });
  await assert.rejects(
    exportSQLiteMigration(store, selection, stale.fingerprint),
    (error: any) => error.code === 'MIGRATION_PREVIEW_STALE',
  );
  const receipt = taskCommitKey('completed-import:0:1');
  store.database.run(
    store.database.query.insertInto('metadata').values({ key: receipt, value: 'committed' }),
  );
  const preview = sqliteMigrationPlan(store, selection).preview,
    output = await exportSQLiteMigration(store, selection, preview.fingerprint),
    copy = open(output.bytes);
  assert.equal(preview.scope, 'all');
  assert.equal(copy.all('questions').length, 8);
  assert.equal(copy.database.records('ai_runs').length, 2);
  assert.ok(copy.get('ai_workspace_drafts', 'unscoped-ai-draft'));
  const receiptIn = (source: Store) =>
    source.database.one(
      source.database.query.selectFrom('metadata').select('value').where('key', '=', receipt),
    );
  assert.equal(receiptIn(store)?.value, 'committed');
  assert.equal(receiptIn(copy), undefined);
  assert.equal(copy.database.getRecord<any>('ai_settings', 'local').key, '');
  assert.equal(store.database.records<any>('ai_settings')[0].key, 'SECRET-MIGRATION-TEST');
});

test('migration API validates domain selection and requires a current preview for SQLite downloads', async (t) => {
  const { store } = fixture(t),
    app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError)
      reply.code(error.status).send({ code: error.code, message: error.message });
    else reply.code(500).send({ message: error.message });
  });
  registerTransferRoutes(app, store);
  t.after(() => app.close());
  const unknown = await app.inject({
    method: 'POST',
    url: '/api/migrations/preview',
    payload: { domainIds: ['absent'] },
  });
  assert.equal(unknown.statusCode, 400);
  const preview = (
    await app.inject({
      method: 'POST',
      url: '/api/migrations/preview',
      payload: { domainIds: ['fixture-computer'] },
    })
  ).json();
  const response = await app.inject(
    `/api/migrations/database?domainIds=${encodeURIComponent(JSON.stringify(['fixture-computer']))}&fingerprint=${preview.fingerprint}`,
  );
  assert.equal(response.statusCode, 200, response.body.slice(0, 100));
  assert.match(String(response.headers['content-type']), /sqlite3/);
  assert.equal(Number(response.headers['content-length']), response.rawPayload.length);
  assert.equal(response.rawPayload.subarray(0, 16).toString(), 'SQLite format 3\0');
});

test('shared source text never pulls unrelated documents, drafts or assets into a domain copy', async (t) => {
  const { store, open } = fixture(t);
  const image = createAsset(store, {
    filename: 'private.png',
    mimeType: 'image/png',
    dataBase64:
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  });
  for (const domainId of ['fixture-computer', 'other']) {
    const document = createDocument(store, {
      id: domainId,
      title: `资料 ${domainId}`,
      kind: '文档',
      domainIds: [domainId],
      bodyMarkdown: '笔记模板',
    });
    const { id, updatedAt, ...state } = updateDocument(store, document.id, {
      ...document,
      bodyMarkdown: domainId === 'other' ? 'PRIVATE-DOCUMENT' : '公开笔记',
    });
    if (domainId === 'other')
      store.put('document_drafts', 'private', {
        id: 'private',
        documentId: id,
        baseDocumentUpdatedAt: updatedAt,
        state: { ...state, bodyMarkdown: `PRIVATE-DRAFT ![草图](/api/assets/${image.id}/content)` },
        createdAt: updatedAt,
        updatedAt,
      });
  }
  const selection = { domainIds: ['fixture-computer'] },
    preview = sqliteMigrationPlan(store, selection).preview;
  assert.equal(preview.counts.documents, 1);
  assert.equal(preview.counts.document_versions, 1);
  assert.equal(preview.counts.document_drafts, 0);
  assert.equal(preview.counts.assets, 0);
  const { bytes } = await exportSQLiteMigration(store, selection, preview.fingerprint),
    copy = open(bytes);
  assert.deepEqual(
    documentPage(copy, documentListQuerySchema.parse({})).items.map((item) => item.id),
    selection.domainIds,
  );
  assert.deepEqual(
    copy.all<any>('document_versions').map((item) => item.documentId),
    selection.domainIds,
  );
  assert.deepEqual(copy.all('document_drafts'), []);
  assert.equal(copy.get('assets', image.id), undefined);
  for (const text of ['PRIVATE-DOCUMENT', 'PRIVATE-DRAFT'])
    assert.equal(bytes.includes(Buffer.from(text)), false);
  assert.equal(store.all('document_versions').length, 2);
  assert.ok(store.get('document_drafts', 'private'));
});

test('domain migration retains cited source versions, associated editing drafts/assets and independent answers after whole-history cleanup', async (t) => {
  const { store, open } = fixture(t),
    stamp = '2026-11-06T00:00:00.000Z';
  const image = createAsset(store, {
    filename: 'source.png',
    mimeType: 'image/png',
    dataBase64:
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  });
  const unused = createAsset(store, {
    filename: 'unused.png',
    mimeType: 'image/png',
    dataBase64:
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  });
  const document = documentSchema.parse({
    id: 'other-book',
    title: '来自其他领域的引用原文',
    kind: '书籍',
    domainIds: ['other'],
    categoryIds: ['other-category'],
    bodyMarkdown: `原文内容 ![示意](/api/assets/${image.id}/content)`,
  });
  store.put('documents', document.id, document);
  store.put(
    'documents',
    'unrelated-book',
    documentSchema.parse({
      ...document,
      id: 'unrelated-book',
      title: '不相关教材',
      bodyMarkdown: 'PRIVATE-UNRELATED-SOURCE-BODY',
    }),
  );
  const version = captureDocumentVersion(store, document),
    question = store.require<any>('questions', 'FIXTURE-BOOL');
  store.put('questions', question.id, {
    ...question,
    documentLinks: [
      {
        documentId: document.id,
        versionId: version.versionId,
        title: document.title,
        relation: 'reference',
        label: '引用',
        excerpt: '原文内容',
      },
    ],
  });
  const { id: _documentId, updatedAt: _updatedAt, ...draftState } = document;
  store.put('document_drafts', 'source-edit-draft', {
    id: 'source-edit-draft',
    documentId: document.id,
    baseDocumentUpdatedAt: stamp,
    state: { ...draftState, bodyMarkdown: '未完成的原文编辑' },
    createdAt: stamp,
    updatedAt: stamp,
  });
  const quick = submitAttempt(store, createQuickAttempt(store, { questionId: 'FIXTURE-BOOL' }), {
    'FIXTURE-BOOL': { value: 'false' },
  });
  archiveAttemptQuestionHistory(store, quick);
  store.remove('attempts', quick.id);
  const selection = { domainIds: ['fixture-computer'] },
    preview = sqliteMigrationPlan(store, selection).preview;
  assert.equal(preview.counts.assets, 1);
  assert.match(preview.warnings.join(''), /另含 1 篇.*资料.*草稿/);
  assert.equal(preview.counts.documents, 1);
  assert.equal(preview.counts.document_drafts, 1);
  const result = await exportSQLiteMigration(store, selection, preview.fingerprint),
    copy = open(result.bytes);
  assert.ok(copy.get('documents', document.id));
  assert.ok(copy.get('document_versions', version.id));
  assert.ok(copy.get('document_drafts', 'source-edit-draft'));
  assert.ok(copy.get('assets', image.id));
  assert.equal(copy.get('assets', unused.id), undefined);
  assert.equal(copy.get('documents', 'unrelated-book'), undefined);
  const independent = copy.all<any>('question_history').find((row) => row.attemptId === quick.id)!;
  assert.equal(copy.get('attempts', quick.id), undefined);
  assert.equal(independent.detail.answer.value, 'false');
  assert.equal(
    Buffer.from(result.bytes).includes(Buffer.from('PRIVATE-UNRELATED-SOURCE-BODY')),
    false,
  );
});

test('domain migration preserves independent summaries and FSRS chains for deleted roots identified only by retained history snapshots', async (t) => {
  const { store, open } = fixture(t),
    questionId = 'DELETED-ROOT';
  store.put('domains', 'retired-domain', {
    id: 'retired-domain',
    name: '只剩历史的领域',
    description: '',
    sortOrder: 2,
  });
  store.put('categories', 'retired-category', {
    id: 'retired-category',
    domainId: 'retired-domain',
    parentId: null,
    name: '历史分类',
    description: '',
    sortOrder: 0,
  });
  store.put(
    'questions',
    questionId,
    fixtureQuestion(questionId, 'true_false', { categoryIds: ['retired-category'], tagIds: [] }),
  );
  const attempt = submitAttempt(store, createQuickAttempt(store, { questionId }), {
    [questionId]: { value: 'true' },
  });
  archiveAttemptQuestionHistory(store, attempt);
  store.remove('attempts', attempt.id);
  store.remove('questions', questionId);
  if (store.get('study', questionId)) store.remove('study', questionId);
  // Old compact summaries may omit classification metadata. The retained
  // detailed response is now the sole evidence that this was in the domain.
  const result = store.require<any>('learning_results', attempt.id);
  result.items = result.items.map(
    ({ categoryIds: _categories, tagIds: _tags, ...item }: any) => item,
  );
  store.put('learning_results', result.id, result);
  const cards = store.all<any>('review_cards').filter((row) => row.questionId === questionId);
  const events = store.all<any>('review_events').filter((row) => row.questionId === questionId);
  assert.equal(cards.length, 1);
  assert.equal(events.length, 1);
  const selection = { domainIds: ['retired-domain'] },
    preview = sqliteMigrationPlan(store, selection).preview;
  assert.equal(preview.counts.questions, 0);
  assert.equal(preview.seedQuestions, 0);
  assert.equal(preview.counts.question_history, 1);
  const exported = await exportSQLiteMigration(store, selection, preview.fingerprint),
    copy = open(exported.bytes);
  assert.equal(copy.get('questions', questionId), undefined);
  assert.equal(copy.get('attempts', attempt.id), undefined);
  assert.deepEqual(copy.get('learning_results', attempt.id), result);
  assert.equal(
    copy.all<any>('question_history').filter((row) => row.questionId === questionId).length,
    1,
  );
  assert.deepEqual(
    copy.all<any>('review_cards').filter((row) => row.questionId === questionId),
    cards,
  );
  assert.deepEqual(
    copy.all<any>('review_events').filter((row) => row.questionId === questionId),
    events,
  );
});

test('domain copies distinguish an ordinary question with :: from a matching group leaf', async (t) => {
  const { store, open } = fixture(t);
  const groupId = 'A::series',
    questionId = `${groupId}::001`;
  const group = fixtureQuestion(groupId, 'group', {
    categoryIds: ['other-category'],
    tagIds: [],
    answerMarkdown: '',
    explanationMarkdown: '',
    parts: ['001', '002'].map((id) => ({
      id,
      title: `小题 ${id}`,
      type: 'true_false',
      stemMarkdown: `判断 ${id}`,
      answerMarkdown: '正确',
      explanationMarkdown: '',
      options: [],
      correctAnswers: ['true'],
    })),
  });
  store.put('questions', groupId, group);
  store.put('questions', questionId, fixtureQuestion(questionId, 'short_answer'));
  store.putStudy({ ...store.study(questionId), favorite: true, notes: '独立题笔记' });
  recordManualReview(store, { questionId, rating: 'good', requestId: 'ordinary' });
  store.putStudy({ ...store.study(groupId, '001'), notes: '组合题笔记' });
  const attempt = submitAttempt(store, createQuickAttempt(store, { questionId: groupId }), {
    [questionId]: { value: 'false' },
    [`${groupId}::002`]: { value: 'true' },
  });
  const ai = store.database.getRecord<any>('ai_runs', 'AI-MIGRATION');
  store.database.putRecord('ai_runs', 'AI-PART', {
    ...ai,
    id: 'AI-PART',
    questionIds: [questionId],
    _context: { questionVersions: {}, sourceByItem: { [questionId]: groupId } },
  });
  const tables = ['study', 'study_parts', 'reviews', 'review_cards', 'review_events'] as const;
  for (const [domainId, included, excluded] of [
    ['fixture-computer', questionId, groupId],
    ['other', groupId, questionId],
  ] as const) {
    const selection = { domainIds: [domainId] },
      preview = sqliteMigrationPlan(store, selection).preview;
    const { bytes } = await exportSQLiteMigration(store, selection, preview.fingerprint),
      copy = open(bytes);
    assert.ok(copy.get('questions', included));
    assert.equal(copy.get('questions', excluded), undefined);
    assert.equal(!!copy.get('attempts', attempt.id), included === groupId);
    assert.equal(!!copy.database.getRecord('ai_runs', 'AI-PART'), included === groupId);
    for (const table of tables) {
      const rows = copy.all<any>(table);
      assert.equal(preview.counts[table], rows.length);
      assert.deepEqual(
        rows.filter((row) => row.questionId === included),
        store.all<any>(table).filter((row) => row.questionId === included),
      );
      assert.equal(
        rows.some((row) => row.questionId === excluded),
        false,
      );
    }
  }
});

test('portable SQLite copies require explicit AI reactivation, even for keyless endpoints', async (t) => {
  const { store, open } = fixture(t);
  const settings = store.database.getRecord<any>('ai_settings', 'local');
  const calls: string[] = [];
  configureAiTransport(async (url) => {
    calls.push(url);
    return { status: 401, body: '' };
  });
  t.after(() => configureAiTransport());
  for (const keyless of [false, true]) {
    const original = {
      ...settings,
      key: keyless ? '' : settings.key,
      fallbacks: settings.fallbacks.map((item: any) => ({
        ...item,
        enabled: true,
        key: keyless ? '' : item.key,
      })),
    };
    store.database.putRecord('ai_settings', 'local', original);
    const selection = { domainIds: keyless ? ['fixture-computer'] : [] },
      preview = sqliteMigrationPlan(store, selection).preview,
      copy = open((await exportSQLiteMigration(store, selection, preview.fingerprint)).bytes);
    const app = Fastify();
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof ApiError) reply.code(error.status).send({ code: error.code });
      else reply.code(500).send();
    });
    registerAiRoutes(app, copy);
    try {
      const restored = (await app.inject('/api/ai/settings')).json();
      assert.equal(restored.enabled, false);
      assert.equal(restored.hasKey, false);
      assert.equal(restored.fallbacks[0].hasKey, false);
      assert.equal(restored.fallbacks[0].enabled, true);
      assert.equal(restored.fallbacks[0].modelId, original.fallbacks[0].modelId);
      const result = await app.inject({ method: 'POST', url: '/api/ai/test', payload: {} });
      assert.equal(result.statusCode, 409);
      assert.equal(result.json().code, 'AI_DISABLED');
      assert.deepEqual(calls, []);
      assert.deepEqual(store.database.getRecord('ai_settings', 'local'), original);
    } finally {
      await app.close();
    }
  }
});
