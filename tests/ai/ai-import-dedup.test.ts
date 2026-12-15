import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { configureAiTransport } from '../../shared/ai/ai-transport.js';
import { registerAssetRoutes } from '../../server/modules/assets/routes.js';
import {
  assetIsReferenced,
  validateAllAssetReferences,
  validateStartupAssetReferences,
} from '../../server/modules/assets/service.js';
import { registerTransferRoutes } from '../../server/modules/transfer/routes.js';
import { validateSQLitePrivateRecords } from '../../server/modules/transfer/sqlite-validation.js';
import {
  aiDocumentCounts,
  aiDocumentStatus,
  validateStoredAiDocumentJob,
} from '../../server/modules/ai/document-schema.js';
import { Store } from '../../server/core/store.js';
import { ApiError, questionSchema } from '../../server/core/validation.js';
import { registerAiRoutes } from '../../server/modules/ai/routes.js';
import { putCompletedAiRun } from '../../server/modules/ai/run-storage.js';
import { registerAiDocumentRoutes } from '../../server/modules/ai/document-routes.js';
import { createDocumentJob, documentJob } from '../../server/modules/ai/document-service.js';

async function fixture(t: test.TestContext) {
  const store = new Store(':memory:'),
    app = Fastify();
  t.after(async () => {
    await app.close();
    store.database.close();
  });
  app.setErrorHandler((error, _request, reply) => {
    const e = error as ApiError;
    return reply.code(e.status || 500).send({ error: { code: e.code, message: e.message } });
  });
  registerTransferRoutes(app, store);
  registerAiRoutes(app, store);
  registerAiDocumentRoutes(app, store);
  const question = questionSchema.parse({
    id: 'tcp',
    title: 'TCP连接',
    type: 'short_answer',
    stemMarkdown: '为什么需要三次握手？',
    answerMarkdown: '双方确认收发能力及初始序号。',
    status: 'published',
  });
  store.put('questions', question.id!, question);
  const makeRun = (id: string, questions = [question]) =>
    putCompletedAiRun(store, {
      id,
      kind: 'import',
      status: 'completed',
      model: 'fixture',
      createdAt: new Date().toISOString(),
      warnings: [],
      questionIds: [],
      result: { questions, taxonomySuggestions: { domains: [], categories: [], tags: [] } },
      _context: { questionVersions: {}, sourceByItem: {} },
    });
  const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url, payload });
  return { store, app, question, makeRun, post };
}

test('AI import exact duplicates reuse one bank row and retain a unique completed-run reference', async (t) => {
  const { store, question, makeRun, post } = await fixture(t);
  makeRun('run-exact', [question, { ...question, id: 'other-source' }]);
  const inspected = await post('/api/ai/runs/run-exact/import-preview', {});
  assert.equal(inspected.statusCode, 200, inspected.body);
  const preview = inspected.json();
  assert.equal(preview.counts.exact, 2);
  assert.equal(store.all('questions').length, 1);
  const applied = await post('/api/ai/runs/run-exact/import', {
    confirmed: true,
    dedup: { expectedFingerprint: preview.fingerprint, decisions: [] },
  });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.equal(applied.json().added, 0);
  assert.equal(applied.json().items.length, 2);
  assert.deepEqual(applied.json().run.importedQuestionIds, ['tcp']);
  assert.equal(store.all('questions').length, 1);
  assert.equal((await post('/api/ai/runs/run-exact/import', { confirmed: true })).statusCode, 409);
});

test('AI import similar decisions are explicit and replacement preserves identity, study and revision history', async (t) => {
  const { store, question, makeRun, post } = await fixture(t);
  const changed = {
    ...question,
    answerMarkdown: '确认双方收发能力、同步初始序号，避免旧连接请求造成资源分配。',
  };
  makeRun('run-change', [changed]);
  store.put('study', 'tcp', { questionId: 'tcp', favorite: true, notes: '私人笔记', mastery: 2 });
  const beforeStudy = store.get('study', 'tcp');
  const preview = (await post('/api/ai/runs/run-change/import-preview', {})).json();
  assert.equal(preview.counts.similar, 1);
  const unresolved = await post('/api/ai/runs/run-change/import', {
    confirmed: true,
    dedup: { expectedFingerprint: preview.fingerprint, decisions: [] },
  });
  assert.equal(unresolved.statusCode, 409, unresolved.body);
  const applied = await post('/api/ai/runs/run-change/import', {
    confirmed: true,
    dedup: {
      expectedFingerprint: preview.fingerprint,
      decisions: [{ key: 'i-0', action: 'replace', targetId: 'tcp' }],
    },
  });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.equal(applied.json().updated, 1);
  assert.equal(applied.json().items[0].id, 'tcp');
  assert.deepEqual(store.get('study', 'tcp'), beforeStudy);
  assert.equal(store.get<any>('questions', 'tcp').answerMarkdown, changed.answerMarkdown);
  assert.ok(store.all('question_revisions').length >= 2);
});

test('an edited target invalidates AI import preview without applying any question or run changes', async (t) => {
  const { store, question, makeRun, post } = await fixture(t);
  makeRun('run-stale', [{ ...question, answerMarkdown: '新版解释。' }]);
  const preview = (await post('/api/ai/runs/run-stale/import-preview', {})).json();
  store.put('questions', 'tcp', {
    ...question,
    answerMarkdown: '预览后的本地编辑。',
    updatedAt: new Date().toISOString(),
  });
  const response = await post('/api/ai/runs/run-stale/import', {
    confirmed: true,
    dedup: {
      expectedFingerprint: preview.fingerprint,
      decisions: [{ key: 'i-0', action: 'replace', targetId: 'tcp' }],
    },
  });
  assert.equal(response.statusCode, 409, response.body);
  assert.equal(store.get<any>('questions', 'tcp').answerMarkdown, '预览后的本地编辑。');
  assert.equal(store.get<any>('ai_runs', 'run-stale').appliedAt, undefined);
});

test('textbook block imports share deduplication and preserve one-to-one block references for repeated questions', async (t) => {
  const { store, question, post } = await fixture(t);
  const created = createDocumentJob(store, {
    confirmed: true,
    sourceName: '公开教材测试',
    sections: [{ text: 'TCP通过握手确认双方的收发能力并协商初始序号。'.repeat(5), label: '握手' }],
    questionsPerBlock: 2,
    maxQuestions: 10,
  });
  const job = documentJob(store, created.id),
    block = job.blocks[0]!;
  block.planStatus = 'completed';
  block.generationStatus = 'completed';
  block.questions = [question, { ...question, id: 'duplicate-model-id' }];
  store.put('ai_import_jobs', job.id, job);
  const body = { confirmed: true, blockIds: [block.id] };
  const response = await post(`/api/ai/document-jobs/${job.id}/import-preview`, body);
  assert.equal(response.statusCode, 200, response.body);
  const preview = response.json();
  assert.equal(preview.counts.exact, 2);
  const applied = await post(`/api/ai/document-jobs/${job.id}/import`, {
    ...body,
    dedup: { expectedFingerprint: preview.fingerprint, decisions: [] },
  });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.equal(applied.json().added, 0);
  assert.deepEqual(applied.json().job.blocks[0].importedQuestionIds, ['tcp', 'tcp']);
  assert.equal(store.all('questions').length, 1);
});

async function confirmRoundTrips(
  { app, post }: Awaited<ReturnType<typeof fixture>>,
  check: (restored: Store) => void,
) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-textbook-test-'));
  try {
    const { fingerprint } = (await post('/api/migrations/preview', { domainIds: [] })).json();
    for (const [name, path] of [
      ['backup', '/api/backup.sqlite'],
      ['migration', '/api/migrations/database?format=zip&fingerprint=' + fingerprint],
    ] as const) {
      const response = await app.inject(path);
      assert.equal(response.statusCode, 200, response.statusCode === 200 ? '' : response.body);
      const file = join(dir, name + '.sqlite');
      writeFileSync(
        file,
        name === 'backup'
          ? response.rawPayload
          : unzipSync(response.rawPayload)['database/migration.sqlite']!,
      );
      const copy = new Store(file);
      try {
        validateSQLitePrivateRecords(copy);
        check(copy);
      } finally {
        copy.database.close();
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

type Fixture = Awaited<ReturnType<typeof fixture>>;
function textbook({ store }: Fixture, candidates: Fixture['question'][][], saveSources = false) {
  const created = createDocumentJob(store, {
    confirmed: true,
    sourceName: '教材',
    sections: candidates.map((_, i) => ({ text: '章节正文' + i })),
    questionsPerBlock: 3,
    saveSources,
  });
  const job = documentJob(store, created.id);
  for (const [index, block] of job.blocks.entries()) {
    block.planStatus = block.generationStatus = 'completed';
    block.title = block.summary = '主题';
    block.topics = ['知识点'];
    block.questions = candidates[index]!.map((q) => ({ ...q, id: undefined, status: 'pending' }));
  }
  Object.assign(job, aiDocumentCounts(job.blocks), { status: aiDocumentStatus(job.blocks) });
  store.put('ai_import_jobs', job.id, validateStoredAiDocumentJob(job));
  return {
    path: '/api/ai/document-jobs/' + job.id,
    body: { confirmed: true, blockIds: job.blocks.map((b) => b.id) },
    id: job.id,
  };
}

test('published reuse, cross-block and same-block duplicates survive backup, ZIP migration and old snapshots', async (t) => {
  const f = await fixture(t);
  const incoming = { ...f.question, title: '事务', stemMarkdown: '什么是原子性？' };
  const { path, body, id } = textbook(f, [[f.question, f.question], [incoming], [incoming]]);
  const preview = (await f.post(path + '/import-preview', body)).json();
  const applied = await f.post(path + '/import', {
    ...body,
    dedup: { expectedFingerprint: preview.fingerprint },
  });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.equal(applied.json().added, 1);
  assert.equal(applied.json().reused, 3);
  const job = documentJob(f.store, id);
  const check = (copy: Store) => {
    const restored = documentJob(copy, id);
    assert.equal(restored.importedCount, 4);
    assert.equal(restored.questionCount, 4);
    assert.equal(copy.all('questions').length, 2);
    assert.equal(copy.require<any>('questions', 'tcp').status, 'published');
    assert.deepEqual(restored.blocks[0]!.importedQuestionIds, ['tcp', 'tcp']);
    assert.deepEqual(
      restored.blocks[1]!.importedQuestionIds,
      restored.blocks[2]!.importedQuestionIds,
    );
  };
  assert.deepEqual(
    job.blocks.map((b) => b.importActions),
    [['exact', 'exact'], ['new'], ['exact']],
  );
  assert.ok(job.blocks.every((b) => b.questions.every((q) => q.status === 'pending')));
  await confirmRoundTrips(f, check);
  const invalid = structuredClone(job);
  invalid.blocks[0]!.importActions!.pop();
  assert.throws(() => validateStoredAiDocumentJob(invalid), { code: 'INVALID_AI_DOCUMENT_JOB' });
  job.blocks[0]!.questions[0]!.status = 'published';
  assert.throws(() => validateStoredAiDocumentJob(job), { code: 'INVALID_AI_DOCUMENT_JOB' });
  for (const block of job.blocks) delete block.importActions;
  f.store.put('ai_import_jobs', id, job);
  await confirmRoundTrips(f, check);
});

for (const saveSources of [false, true]) {
  test(
    'keep and its duplicate skip textbook citations while exact reuse and new candidates retain them, saveSources=' +
      saveSources,
    async (t) => {
      const f = await fixture(t);
      const other = { ...f.question, stemMarkdown: '解释 TCP 连接的挥手过程。' };
      const fresh = { ...f.question, title: '事务', stemMarkdown: '说明原子性。' };
      const { path, body, id } = textbook(
        f,
        [[other], [other], [f.question, f.question], [fresh]],
        saveSources,
      );
      const preview = (await f.post(path + '/import-preview', body)).json();
      const applied = await f.post(path + '/import', {
        ...body,
        dedup: {
          expectedFingerprint: preview.fingerprint,
          decisions: [{ key: 'i-0', action: 'keep', targetId: 'tcp' }],
        },
      });
      assert.equal(applied.statusCode, 200, applied.body);
      const job = documentJob(f.store, id);
      assert.deepEqual(
        job.blocks.map((b) => b.importActions),
        [['keep'], ['keep'], ['exact', 'exact'], ['new']],
      );
      assert.equal(job.blocks[0]!.questions[0]!.stemMarkdown, other.stemMarkdown);
      assert.equal(f.store.require<any>('questions', 'tcp').stemMarkdown, f.question.stemMarkdown);
      const result = await f.post(path + '/link-sources', {
        confirmed: true,
        expectedUpdatedAt: job.updatedAt,
      });
      assert.equal(result.statusCode, 200, result.body);
      assert.equal(result.json().linked, saveSources ? 0 : 2);
      assert.equal(result.json().skipped, saveSources ? 0 : 3);
      const linked = (qid: string) =>
        f.store.require<any>('questions', qid).documentLinks.map((link: any) => link.excerpt);
      assert.deepEqual(linked('tcp'), ['章节正文2']);
      assert.deepEqual(linked(job.blocks[3]!.importedQuestionIds[0]!), ['章节正文3']);
      validateSQLitePrivateRecords(f.store);
    },
  );
}

test('AI previews reject missing images, protect existing files and retain older dangling history on restore', async (t) => {
  const f = await fixture(t);
  const { store, app, post } = f;
  registerAssetRoutes(app, store);
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9WQAAAAASUVORK5CYII=';
  const asset = (
    await post('/api/assets', { filename: 'diagram.png', mimeType: 'image/png', dataBase64: png })
  ).json();
  const image = '![示意图](/api/assets/' + asset.id + '/content)';
  const missing = '![缺失](/api/assets/missing-image/content)';
  const answers = [
    {
      questions: [
        {
          ...f.question,
          stemMarkdown: '请根据图片作答 ' + missing,
          explanationMarkdown: '测试解析',
        },
      ],
    },
    { explanationMarkdown: '分析 ' + image },
  ];
  configureAiTransport(async () => ({
    status: 200,
    body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] }),
  }));
  t.after(() => configureAiTransport());
  const settings = {
    enabled: true,
    baseUrl: 'https://example.test/v1',
    model: 'test',
    supportsImages: false,
    sendImages: false,
    timeoutSeconds: 10,
    maxTokens: 4096,
  };
  assert.equal(
    (await app.inject({ method: 'PUT', url: '/api/ai/settings', payload: settings })).statusCode,
    200,
  );
  const invalid = await post('/api/ai/import', { text: '请提炼测试问题。', mode: 'generate' });
  assert.equal(invalid.statusCode, 502, invalid.body);
  assert.equal(invalid.json().error.code, 'AI_INVALID_ASSET');
  assert.match(invalid.json().error.message, /图片/);
  const failure = store.all<any>('ai_runs')[0]!;
  assert.equal(failure.status, 'failed');
  assert.equal(failure.result, undefined);
  const explanation = await post('/api/ai/explain', { questionId: 'tcp' });
  assert.equal(explanation.statusCode, 200, explanation.body);
  assert.equal((await app.inject('/api/assets')).json()[0].referenced, true);
  const remove = (url: string) => app.inject({ method: 'DELETE', url });
  assert.equal((await remove('/api/assets/' + asset.id)).statusCode, 409);

  // Simulate an old installation whose AI output was never indexed.
  const run = store.require<any>('ai_runs', explanation.json().id);
  run.result.explanationMarkdown += ' ' + missing;
  store.put('ai_runs', run.id, run);
  const d = store.database;
  d.projections.refreshAll();
  d.run(d.query.deleteFrom('asset_references').where('source_table', '=', 'ai_runs'));
  d.run(
    d.query
      .updateTable('metadata')
      .set({ value: '7' })
      .where('key', '=', 'read_projection_version'),
  );
  d.projections.initialize();
  assert.ok(assetIsReferenced(store, asset.id));
  validateStartupAssetReferences(store);
  await confirmRoundTrips(f, (copy) => {
    assert.deepEqual(copy.require('ai_runs', run.id), run);
    assert.equal(copy.require<any>('assets', asset.id).dataBase64, png);
    assert.equal(assetIsReferenced(copy, asset.id), true);
    validateAllAssetReferences(copy);
  });
  assert.equal((await remove('/api/ai/runs/' + run.id)).statusCode, 200);
  assert.equal((await remove('/api/assets/' + asset.id)).statusCode, 200);
  assert.equal((await app.inject('/api/backup.sqlite')).statusCode, 200);
});
