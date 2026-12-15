import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Fastify from 'fastify';
import { Store } from '../../server/core/store.js';
import { ApiError } from '../../server/core/validation.js';
import { registerPracticeRoutes } from '../../server/modules/practice/routes.js';
import { registerPaperDraftRoutes } from '../../server/modules/practice/paper-drafts.js';
import { registerTransferRoutes } from '../../server/modules/transfer/routes.js';
import { exportData, importData } from '../../server/modules/transfer/migration.js';
import { DEFAULT_SETTINGS } from '../../shared/models/settings.js';
import { fixtureQuestion, learningSeed } from '../fixtures/learning-seed.js';

function fixture(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-practice-backup-'));
  const store = new Store(':memory:');
  const app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) reply.code(error.status).send({ code: error.code });
    else reply.send(error);
  });
  registerPracticeRoutes(app, store);
  registerPaperDraftRoutes(app, store);
  registerTransferRoutes(app, store);
  t.after(async () => {
    await app.close();
    store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  async function api(
    url: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    payload?: object,
    status = 200,
  ) {
    const r = await app.inject({ method, url, payload });
    assert.equal(r.statusCode, status, r.body);
    return r.json();
  }
  async function roundTrip(verify: (copy: Store) => void) {
    const json = new Store(':memory:');
    try {
      importData(json, await api('/api/export'));
      verify(json);
    } finally {
      json.db.close();
    }
    const domainIds = ['fixture-computer'];
    const { fingerprint } = await api('/api/migrations/preview', 'POST', { domainIds });
    const query = new URLSearchParams({ fingerprint, domainIds: JSON.stringify(domainIds) });
    for (const url of ['/api/backup.sqlite', '/api/migrations/database?' + query]) {
      const r = await app.inject(url);
      assert.equal(r.statusCode, 200, r.statusCode === 200 ? '' : r.body);
      const path = join(dir, url.endsWith('.sqlite') ? 'full.sqlite' : 'domain.sqlite');
      writeFileSync(path, r.rawPayload);
      const db = new Store(path);
      try {
        verify(db);
      } finally {
        db.db.close();
      }
    }
  }
  return { store, api, roundTrip };
}

test('mastery on omitted single, multiple, grouped and reverse blanks round trips without converting omissions to answers', async (t) => {
  const { store, api, roundTrip } = fixture(t);
  const seed = learningSeed();
  const blanks = ['a', 'b'].map((id) => ({
    id,
    label: id,
    answers: ['TCP'],
    trim: true,
    caseSensitive: false,
  }));
  const part = {
    type: 'fill_blank' as const,
    title: '子题',
    stemMarkdown: '填空',
    answerMarkdown: 'TCP',
    explanationMarkdown: '',
    options: [],
    correctAnswers: [],
    weight: 1,
  };
  seed.questions.push(
    fixtureQuestion('one', 'fill_blank', { blanks: blanks.slice(0, 1) }),
    fixtureQuestion('two', 'fill_blank', { blanks }),
    fixtureQuestion('group', 'group', {
      parts: [
        { ...part, id: 'x', blanks },
        { ...part, id: 'y', blanks: blanks.slice(0, 1) },
      ],
    }),
    fixtureQuestion('term', 'short_answer', {
      concept: {
        term: '沉没成本',
        meaningPrompt: '已经发生且无法收回的支出',
        acceptedAnswers: ['沉没成本'],
      },
    }),
    fixtureQuestion('word', 'short_answer', {
      vocabulary: {
        language: 'en',
        headword: 'retain',
        meaningPrompt: '继续拥有；保持',
        acceptedAnswers: ['retain'],
        pronunciations: [
          {
            label: '美式',
            ipa: '/rɪˈteɪn/',
            sourceLabel: 'IPA',
            sourceUrl: 'https://example.org/ipa',
            license: 'MIT',
            method: 'source',
          },
        ],
      },
    }),
  );
  importData(store, seed);
  const ids: string[] = [];
  for (const [practiceKind, questionIds] of [
    ['standard', ['one', 'two', 'group']],
    ['concept', ['term']],
    ['vocabulary', ['word']],
  ] as const) {
    const paper = await api(
      '/api/papers',
      'POST',
      {
        title: practiceKind,
        practiceKind,
        mode: 'manual',
        questionIds,
        scoring: { enabled: false },
      },
      201,
    );
    const a = await api(
      '/api/papers/' + paper.id + '/attempts',
      'POST',
      practiceKind === 'standard' ? {} : { vocabularyDirection: 'meaning_to_word' },
      201,
    );
    ids.push(a.id);
    const url = '/api/attempts/' + a.id;
    await api(url, 'PUT', { answers: { [a.questions[0].id]: { value: '' } } }, 400);
    await api(url + '/submit', 'POST', { answers: {} });
    const mastery = Object.fromEntries(a.questions.map((q: { id: string }) => [q.id, 1]));
    const reviewed = await api(url + '/review', 'PUT', { mastery });
    for (const q of reviewed.questions) {
      assert.equal(reviewed.answerStates[q.id], 'unanswered');
      assert.deepEqual(reviewed.answers[q.id], { value: q.blanks.map(() => ''), mastery: 1 });
    }
  }
  // Recreate an affected on-disk database and an already downloaded legacy JSON.
  const legacy = exportData(store) as any;
  for (const a of legacy.attempts) {
    for (const q of a.questions) a.answers[q.id].value = '';
    store.db.putRecord('attempts', a.id, a);
  }
  const verify = (copy: Store) => {
    for (const id of ids) {
      const a = copy.db.getRecord<any>('attempts', id);
      for (const q of a.questions)
        assert.deepEqual(a.answers[q.id], { value: q.blanks.map(() => ''), mastery: 1 });
    }
  };
  const restored = new Store(':memory:');
  try {
    importData(restored, legacy);
    verify(restored);
  } finally {
    restored.db.close();
  }
  await roundTrip(verify);
  assert.equal(
    store.db.getRecord<any>('attempts', ids[0]!).answers.one.value,
    '',
    'backup leaves the live SQLite source unchanged',
  );
});

test('deleting a filter source clears manual and random draft filters and keeps snapshots and attempts in portable backups', async (t) => {
  const { store, api, roundTrip } = fixture(t);
  importData(store, learningSeed());
  const questionIds = ['FIXTURE-BOOL'],
    scoring = { enabled: false };
  const a = await api(
    '/api/papers',
    'POST',
    { title: '来源', mode: 'manual', questionIds, scoring },
    201,
  );
  const filters = { paperId: a.id, domainId: 'fixture-computer' };
  const b = await api(
    '/api/papers',
    'POST',
    { title: '随机', mode: 'random', count: 1, filters, scoring },
    201,
  );
  const attempt = await api('/api/papers/' + a.id + '/attempts', 'POST', {}, 201);
  await api('/api/attempts/' + attempt.id + '/submit', 'POST', {
    answers: { 'FIXTURE-BOOL': { value: 'true' } },
  });
  const state = {
    title: '组卷',
    description: '',
    mode: 'manual',
    organization: 'other',
    domainId: '',
    questionIds,
    filters,
    random: filters,
    count: 1,
    enabled: false,
    total: 10,
    objectivePercent: 60,
    pointsByType: DEFAULT_SETTINGS.pointsByType,
    overrides: {},
    autoTotal: true,
  };
  const draft = await api('/api/paper-drafts', 'POST', { context: 'new', state }, 201);
  const original = store.require('papers', b.id);
  const verify = (copy: Store) => {
    const paper = copy.require('papers', b.id),
      saved = copy.require('paper_drafts', draft.id);
    assert.deepEqual(paper.filters, { domainId: 'fixture-computer' });
    assert.deepEqual(paper.snapshot, original.snapshot);
    assert.deepEqual(saved.state.questionIds, questionIds);
    assert.deepEqual(saved.state.filters, paper.filters);
    assert.deepEqual(saved.state.random, paper.filters);
    assert.equal(copy.require('attempts', attempt.id).paperId, a.id);
  };
  await api('/api/papers/' + a.id, 'DELETE');
  assert.deepEqual(store.require('papers', b.id).filters, filters);
  await api('/api/papers/' + a.id + '?permanent=true', 'DELETE');
  verify(store);
  assert.ok(store.require('paper_drafts', draft.id).updatedAt > draft.updatedAt);
  await roundTrip(verify);

  store.put('paper_drafts', draft.id, draft);
  store.put('papers', b.id, original);
  const legacy = exportData(store) as any;
  legacy.papers = [original];
  legacy.paperDrafts = [draft];
  const restored = new Store(':memory:');
  try {
    importData(restored, legacy);
    verify(restored);
  } finally {
    restored.db.close();
  }
  await roundTrip(verify);
  assert.deepEqual(store.require('papers', b.id).filters, filters);
});
