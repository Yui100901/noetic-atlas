import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../../server/index.js';
import { Store } from '../../server/core/store.js';
import { questionIdsWithHistory } from '../../server/modules/questions/identity.js';

async function fixture(t: test.TestContext) {
  const app = await buildApp({
    databasePath: ':memory:',
    seedPath: 'missing-library-lifecycle-seed',
    staticRoot: 'missing-library-lifecycle-web',
    dailyPushScheduler: false,
  });
  t.after(() => app.close());
  async function api(
    url: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' = 'GET',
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
  return api;
}

test('recreating deleted question IDs isolates cards and feedback while a backup can restore the source', async (t) => {
  const api = await fixture(t);
  const approve = async (q: { id: string; updatedAt: string }) =>
    (
      await api('questions/review', 'POST', {
        ids: [q.id],
        action: 'approve',
        confirmed: true,
        expectedUpdatedAt: { [q.id]: q.updatedAt },
      })
    ).items[0];
  const remove = (q: { id: string; updatedAt: string }) =>
    api(`questions/${q.id}?expectedUpdatedAt=${q.updatedAt}`, 'DELETE');
  const source = await approve(
    await api(
      'questions',
      'POST',
      {
        id: 'Q01',
        type: 'short_answer',
        title: '内部排序',
        stemMarkdown: '什么是内部排序？',
      },
      201,
    ),
  );
  const report = await api(
    'question-feedback',
    'POST',
    {
      questionId: source.id,
      kind: 'answer',
      description: '排序参考答案有误',
    },
    201,
  );
  await api('review-scheduler/review', 'POST', {
    questionId: source.id,
    rating: 'hard',
    requestId: 'old-rating',
  });
  await api('review-scheduler/card', 'PATCH', {
    questionId: source.id,
    dueAt: '2020-01-01T00:00:00.000Z',
  });
  const backup = await api('export');
  await remove(source);
  const incoming = {
    id: source.id,
    type: 'short_answer',
    title: '上海',
    stemMarkdown: '上海属于哪个国家？',
  };
  assert.equal(
    (await api('questions', 'POST', incoming, 409)).error.code,
    'QUESTION_ID_HAS_HISTORY',
  );
  const data = { format: 'learning-new-questions', schemaVersion: 1, questions: [incoming] };
  for (const enabled of [true, false]) {
    const result = await api(
      'questions/bulk-import',
      'POST',
      { data, confirmed: true, dedup: { enabled } },
      201,
    );
    const fresh = await approve(result.items[0]);
    assert.notEqual(fresh.id, source.id);
    assert.equal(result.idMap[source.id], fresh.id);
    assert.equal((await api('review-scheduler/card?questionId=' + fresh.id)).eventCount, 0);
    assert.equal((await api('review-scheduler/queue')).total, 0);
    assert.equal((await api('question-feedback/' + report.id)).sourceAvailable, false);
    await remove(fresh);
  }
  await api('import', 'POST', { mode: 'merge', data: backup });
  assert.equal((await api('questions/Q01')).title, source.title);
  assert.equal((await api('question-feedback/' + report.id)).sourceAvailable, true);
  assert.equal((await api('review-scheduler/card?questionId=Q01')).eventCount, 1);
  await remove(source);
  assert.equal((await api('question-feedback/' + report.id)).sourceAvailable, false);
  assert.equal(
    (await api('questions', 'POST', incoming, 409)).error.code,
    'QUESTION_ID_HAS_HISTORY',
  );
});

test('isolated historical evidence reserves the source question, not a flattened leaf or unrelated ID', () => {
  const store = new Store(':memory:');
  try {
    for (const table of [
      'review_cards',
      'review_events',
      'question_feedback',
      'quality_issues',
      'question_history',
    ] as const) {
      store.put(table, 'historical', { questionId: table });
    }
    store.put('attempts', 'draft', { questions: [{ sourceQuestionId: 'G', id: 'G::a' }] });
    store.put('learning_results', 'pruned', { items: [{ id: 'Q' }] });
    store.put('focus_sessions', 'focus', { items: [{ questionId: 'F' }] });
    store.put('learning_days', 'day', { tasks: [{ questionId: 'D' }] });
    const reserved = [
      'review_cards',
      'review_events',
      'question_feedback',
      'quality_issues',
      'question_history',
      'Q',
      'F',
      'D',
      'G',
    ];
    assert.deepEqual(
      questionIdsWithHistory(store, [...reserved, 'G::a', 'free']),
      new Set(reserved),
    );
  } finally {
    store.database.close();
  }
});

test('archive view and version-checked restore preserve document citations and allow releasing taxonomy', async (t) => {
  const api = await fixture(t);
  await api('domains', 'POST', { id: 'lang', name: '语言' }, 201);
  await api('categories', 'POST', { id: 'syntax', name: '句法', domainId: 'lang' }, 201);
  await api('tags', 'POST', { id: 'verb', name: '动词', domainId: 'lang' }, 201);
  const doc = await api(
    'documents',
    'POST',
    {
      id: 'book',
      title: '语法教材',
      kind: '语法',
      bodyMarkdown: '动词举例',
      categoryIds: ['syntax'],
      tagIds: ['verb'],
    },
    201,
  );
  const version = (await api('documents/book')).contentVersion;
  await api(
    'questions',
    'POST',
    {
      title: '词性',
      type: 'short_answer',
      stemMarkdown: '请举例。',
      documentLinks: [
        {
          documentId: 'book',
          versionId: version,
          title: doc.title,
          relation: 'reference',
          label: '第一章',
          excerpt: '动词举例',
        },
      ],
    },
    201,
  );
  const current = await api('documents/book', 'PUT', { ...doc, bodyMarkdown: '新版本' });
  const currentVersion = (await api('documents/book')).contentVersion;
  await api('documents/book?expectedUpdatedAt=' + doc.updatedAt, 'DELETE', undefined, 409);
  await api('documents/book?expectedUpdatedAt=' + current.updatedAt, 'DELETE');
  assert.equal((await api('documents/page')).total, 0);
  assert.equal((await api('search?q=语法教材')).total, 0);
  await api('documents/book', 'GET', undefined, 404);
  assert.deepEqual(await api('documents/kinds'), []);
  assert.deepEqual(await api('documents/kinds?status=archived'), ['语法']);
  const page = await api(
    'documents/page?status=archived&domainId=lang&categoryId=syntax&tagIds=verb',
  );
  assert.equal(page.total, 1);
  assert.equal(page.items[0].id, 'book');
  assert.equal(page.items[0].bodyMarkdown, undefined);
  const archived = await api('documents/book?includeArchived=true');
  assert.equal(archived._archived, true);
  assert.equal(archived.contentVersion, currentVersion);
  assert.equal((await api('documents/book', 'PUT', archived, 409)).error.code, 'DOCUMENT_ARCHIVED');
  await api('tags/verb', 'DELETE', undefined, 409);
  await api('categories/syntax', 'DELETE', undefined, 409);
  await api('documents/book/restore', 'POST', { expectedUpdatedAt: current.updatedAt }, 409);
  await api('documents/book/restore', 'POST', { expectedUpdatedAt: archived.updatedAt });
  await api('documents/book/restore', 'POST', { expectedUpdatedAt: archived.updatedAt }, 409);
  const restored = await api('documents/book');
  assert.equal(restored.contentVersion, currentVersion);
  assert.equal((await api('documents/book/versions/' + version)).bodyMarkdown, doc.bodyMarkdown);
  assert.equal((await api('documents/book/questions')).total, 1);
  assert.equal((await api('search?q=语法教材')).total, 1);
  assert.equal((await api('documents/page?status=archived')).total, 0);
  assert.deepEqual(restored.categoryIds, doc.categoryIds);
  assert.deepEqual(restored.tagIds, doc.tagIds);
  await api('documents/book', 'PUT', { ...restored, categoryIds: [], tagIds: [] });
  await api('tags/verb', 'DELETE');
  await api('categories/syntax', 'DELETE');
});

test('reserved IDs cannot shadow document routes and imported legacy records stay readable, editable and searchable', async (t) => {
  const api = await fixture(t);
  const docs = ['page', 'kinds', 'new'].map((id) => ({
    id,
    title: '旧教材' + id,
    bodyMarkdown: '正文' + id,
  }));
  for (const doc of docs) {
    assert.equal((await api('documents', 'POST', doc, 400)).error.code, 'DOCUMENT_ID_RESERVED');
  }
  await api('import', 'POST', {
    mode: 'merge',
    data: {
      schemaVersion: 1,
      domains: [],
      categories: [],
      tags: [],
      questions: [],
      documents: docs,
      papers: [],
    },
  });
  const results = await api('search?q=旧教材');
  for (const doc of docs) {
    const path = 'documents/' + doc.id;
    const legacy = await api(path + '/detail');
    assert.equal(legacy.bodyMarkdown, doc.bodyMarkdown);
    assert.equal(
      results.items.find((row: { id: string }) => row.id === doc.id).href,
      '#/' + path + '/detail',
    );
    await api(path, 'PUT', { ...legacy, title: '已更新' + doc.id });
    assert.equal((await api(path + '/detail')).title, '已更新' + doc.id);
    await api(path, 'DELETE');
    const archived = await api(path + '/detail?includeArchived=true');
    await api(path + '/restore', 'POST', { expectedUpdatedAt: archived.updatedAt });
    assert.equal((await api(path + '/detail')).contentVersion, legacy.contentVersion);
  }
  assert.equal((await api('documents/page')).total, 3);
  assert.deepEqual(await api('documents/kinds'), ['学习笔记']);
  await api('documents', 'POST', { id: 'ordinary', title: '普通资料', bodyMarkdown: '正文' }, 201);
  assert.deepEqual(await api('documents/ordinary'), await api('documents/ordinary/detail'));
});
