import assert from 'node:assert/strict';
import test from 'node:test';
import { configureAiTransport } from '../../shared/ai/ai-transport.js';
import { buildApp } from '../../server/index.js';
import { Store } from '../../server/core/store.js';
import { questionIdsWithHistory } from '../../server/modules/questions/identity.js';

test('AI records reserve source IDs without treating leaf, block or run IDs as bank questions', () => {
  const store = new Store(':memory:');
  try {
    store.database.putRecord('ai_runs', 'run', {
      id: 'run',
      questionIds: ['group::x', 'ordinary::x'],
      _context: { sourceByItem: { 'group::x': 'group' } },
      result: { items: [{ questionId: 'group::x' }], candidates: [{ id: 'candidate' }] },
      importedQuestionIds: ['imported'],
      correctedQuestionIds: ['corrected'],
    });
    store.database.putRecord('ai_import_jobs', 'job', {
      id: 'job',
      blocks: [{ id: 'block', text: 'unrelated', importedQuestionIds: ['reused', 'reused'] }],
    });
    store.database.putRecord('ai_workspace_drafts', 'draft', {
      id: 'draft',
      kind: 'paper',
      state: { ids: ['selected'] },
    });
    const expected = [
      'group',
      'ordinary::x',
      'candidate',
      'imported',
      'corrected',
      'reused',
      'selected',
    ];
    assert.deepEqual(
      questionIdsWithHistory(store, [
        ...expected,
        'group::x',
        'unrelated',
        'run',
        'block',
        'draft',
        'job',
      ]),
      new Set(expected),
    );
  } finally {
    store.database.close();
  }
});

test('AI explanations and private textbook blocks never follow reused question IDs to a different domain', async (t) => {
  const app = await buildApp({
    databasePath: ':memory:',
    seedPath: 'missing-identity-test-seed',
    staticRoot: 'missing-identity-test-static',
    dailyPushScheduler: false,
  });
  t.after(async () => {
    configureAiTransport();
    await app.close();
  });
  async function api(
    url: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    payload?: unknown,
    expected = 200,
  ) {
    const response = await app.inject({
      url: '/api/' + url,
      method,
      ...(payload === undefined ? {} : { payload }),
    });
    assert.equal(response.statusCode, expected, response.body);
    return response.json();
  }
  for (const id of ['A', 'B']) {
    await api('domains', 'POST', { id, name: id }, 201);
    await api('categories', 'POST', { id: 'c' + id, name: id, domainId: id }, 201);
  }
  const { hasKey: _hasKey, ...settings } = await api('ai/settings');
  await api('ai/settings', 'PUT', {
    ...settings,
    enabled: true,
    model: 'mock',
    baseUrl: 'https://mock.invalid/v1',
  });
  const textbook = {
    type: 'short_answer',
    title: '事务',
    stemMarkdown: '说明事务原子性。',
    answerMarkdown: '全部执行或全部回滚',
    explanationMarkdown: '原子性是事务的特征之一。',
    difficulty: 2,
    categoryIds: ['cA'],
    tagIds: [],
  };
  const source = '仅在甲领域保存的私有教材原文';
  const explanation = '仅在甲领域保存的旧题解析';
  const results = [
    { explanationMarkdown: explanation },
    { title: '事务', summary: '事务特性', topics: ['原子性'] },
    { questions: [textbook], taxonomySuggestions: { domains: [], categories: [], tags: [] } },
  ];
  configureAiTransport(async () => ({
    status: 200,
    body: JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(results.shift()) } }],
    }),
  }));
  const ids = ['explained', 'reused'];
  const first = await api(
    'questions',
    'POST',
    { ...textbook, id: ids[0], title: '排序', stemMarkdown: '如何判断排序算法是否稳定？' },
    201,
  );
  const second = await api('questions', 'POST', { ...textbook, id: ids[1] }, 201);
  await api('questions/review', 'POST', {
    action: 'approve',
    confirmed: true,
    ids,
    expectedUpdatedAt: { explained: first.updatedAt, reused: second.updatedAt },
  });
  await api('ai/explain', 'POST', { questionId: ids[0] });
  const job = await api(
    'ai/document-jobs',
    'POST',
    {
      confirmed: true,
      sourceName: '教材',
      categoryIds: ['cA'],
      sections: [{ text: source }],
      questionsPerBlock: 1,
      maxQuestions: 1,
    },
    201,
  );
  const path = 'ai/document-jobs/' + job.id,
    blockIds = [job.blocks[0].id];
  await api(path + '/plan', 'POST', { blockIds });
  await api(path + '/generate', 'POST', { blockIds });
  const preview = await api(path + '/import-preview', 'POST', { confirmed: true, blockIds });
  const imported = await api(path + '/import', 'POST', {
    confirmed: true,
    blockIds,
    dedup: { enabled: true, expectedFingerprint: preview.fingerprint },
  });
  assert.deepEqual(imported.job.blocks[0].importedQuestionIds, ['reused']);
  const backup = await api('export');
  for (const id of ids) {
    const q = await api('questions/' + id);
    await api('questions/' + id + '?expectedUpdatedAt=' + q.updatedAt, 'DELETE');
  }
  const questions = ids.map((id, index) => ({
    id,
    type: 'short_answer',
    categoryIds: ['cB'],
    title: index ? '首都' : '纬度',
    stemMarkdown: index ? '中国首都是什么？' : '赤道的纬度是多少？',
  }));
  for (const q of questions)
    assert.equal((await api('questions', 'POST', q, 409)).error.code, 'QUESTION_ID_HAS_HISTORY');
  const data = { schemaVersion: 1, format: 'learning-new-questions', questions };
  for (const enabled of [true, false]) {
    const plan = await api('questions/import-preview', 'POST', { data, dedup: { enabled } });
    assert.deepEqual(plan.historyReservedIds, ids);
    const result = await api(
      'questions/bulk-import',
      'POST',
      { confirmed: true, data, dedup: { enabled, expectedFingerprint: plan.fingerprint } },
      201,
    );
    for (const q of result.items) assert.ok(!ids.includes(q.id));
    const p = await api('migrations/preview', 'POST', { domainIds: ['B'] });
    assert.equal(p.counts.questions, 2);
    assert.equal(p.counts.ai_runs, 0);
    assert.equal(p.counts.ai_import_jobs, 0);
    const file = await app.inject(
      '/api/migrations/database?' +
        new URLSearchParams({ domainIds: '["B"]', fingerprint: p.fingerprint }),
    );
    assert.equal(file.statusCode, 200);
    for (const marker of [source, explanation])
      assert.equal(file.rawPayload.includes(Buffer.from(marker)), false);
    for (const q of result.items)
      await api('questions/' + q.id + '?expectedUpdatedAt=' + q.updatedAt, 'DELETE');
  }
  await api('import', 'POST', { mode: 'merge', data: backup });
  assert.equal((await api('questions/reused')).title, '事务');
  const original = await api('migrations/preview', 'POST', { domainIds: ['A'] });
  assert.equal(original.counts.ai_runs, 3);
  assert.equal(original.counts.ai_import_jobs, 1);
});
