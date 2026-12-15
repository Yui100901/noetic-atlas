import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../../server/index.js';
import { learningSeed } from '../fixtures/learning-seed.js';
import {
  answerChanges,
  mergeAttemptEdits,
  reviewChanges,
} from '../../web/features/practice/attempt-editing.js';
import { reviewStateFromAttempt } from '../../web/features/practice/attempt-review-state.js';

async function fixture(t: test.TestContext) {
  const app = await buildApp({
    databasePath: ':memory:',
    seedPath: 'no-attempt-edit-seed',
    staticRoot: 'no-attempt-edit-static',
  });
  t.after(() => app.close());
  const api = async (
    url: string,
    method: 'POST' | 'PUT' | 'GET' = 'GET',
    payload?: object,
    status = 200,
  ) => {
    const response = await app.inject({ url, method, payload });
    assert.equal(response.statusCode, status, response.body);
    return response.json();
  };
  const data = learningSeed();
  data.questions.push({ ...data.questions.find((q) => q.id === 'FIXTURE-BOOL')!, id: 'second' });
  await api('/api/import', 'POST', { mode: 'merge', data });
  return api;
}

for (const mode of ['practice', 'exam'])
  test(
    mode +
      ' rejects stale saves and submits, then merges unrelated answers without heartbeat conflicts',
    async (t) => {
      const api = await fixture(t);
      const paper = await api(
        '/api/papers',
        'POST',
        {
          title: '跨页作答',
          mode: 'manual',
          questionIds: ['FIXTURE-BOOL', 'second'],
          scoring: { enabled: true },
        },
        201,
      );
      const created = await api('/api/papers/' + paper.id + '/attempts', 'POST', { mode }, 201),
        url = '/api/attempts/' + created.id;
      const base = await api(url, 'PUT', {
        expectedContentVersion: created.contentVersion,
        answers: { 'FIXTURE-BOOL': { value: 'false' } },
      });
      assert.match(base.contentVersion, /^[0-9a-f]{64}$/);
      if (mode === 'practice') {
        await api(url + '/timing', 'POST', {
          action: 'resume',
          sessionId: 'pageA',
          expectedSessionId: null,
        });
        const checkpoint = await api(url + '/timing', 'POST', {
          action: 'checkpoint',
          sessionId: 'pageA',
          elapsedMilliseconds: 5000,
        });
        assert.notEqual(checkpoint.updatedAt, base.updatedAt);
        assert.equal(checkpoint.contentVersion, base.contentVersion);
      }
      const first = await api(url, 'PUT', {
        answers: { 'FIXTURE-BOOL': { value: 'true' } },
        expectedContentVersion: base.contentVersion,
      });
      const local = { ...base.answers, second: { value: 'true' } };
      const stale = { answers: local, expectedContentVersion: base.contentVersion };
      assert.equal((await api(url, 'PUT', stale, 409)).error.code, 'ATTEMPT_VERSION_CONFLICT');
      assert.equal(
        (await api(url + '/submit', 'POST', stale, 409)).error.code,
        'ATTEMPT_VERSION_CONFLICT',
      );
      const latest = await api(url);
      assert.equal(latest.status, 'in_progress');
      assert.deepEqual(latest.answers, first.answers);
      const review = reviewStateFromAttempt(base);
      const conflict = mergeAttemptEdits(base, latest, { 'FIXTURE-BOOL': { value: '' } }, review);
      assert.deepEqual(conflict.conflicts, ['FIXTURE-BOOL']);
      const merged = mergeAttemptEdits(base, latest, local, review);
      assert.deepEqual(merged.conflicts, []);
      assert.deepEqual(answerChanges(latest, merged.answers), { second: { value: 'true' } });
      assert.equal(local['FIXTURE-BOOL'].value, 'false');
      const submitted = await api(url + '/submit', 'POST', {
        answers: answerChanges(latest, merged.answers),
        expectedContentVersion: latest.contentVersion,
      });
      assert.equal(submitted.totalScore, 2);
      assert.equal(submitted.answers['FIXTURE-BOOL'].value, 'true');
      assert.equal(
        (await api(url + '/submit', 'POST', stale, 409)).error.code,
        'ATTEMPT_VERSION_CONFLICT',
      );
    },
  );

test('manual grades merge only edited questions, including explicit zero, withdrawal and overlapping edits', async (t) => {
  const api = await fixture(t),
    one = 'FIXTURE-SHORT-1',
    two = 'FIXTURE-SHORT-2';
  const paper = await api(
    '/api/papers',
    'POST',
    { title: '跨页阅卷', mode: 'manual', questionIds: [one, two], scoring: { enabled: true } },
    201,
  );
  const created = await api('/api/papers/' + paper.id + '/attempts', 'POST', {}, 201),
    url = '/api/attempts/' + created.id;
  const base = await api(url + '/submit', 'POST', {
    answers: { [one]: { value: '甲' }, [two]: { value: '乙' } },
  });
  const local = reviewStateFromAttempt(base);
  local.scores[two] = 3;
  const first = await api(url + '/review', 'PUT', {
    scores: { [one]: 3 },
    expectedContentVersion: base.contentVersion,
  });
  const stale = await api(
    url + '/review',
    'PUT',
    { scores: { [one]: null, [two]: 3 }, expectedContentVersion: base.contentVersion },
    409,
  );
  assert.equal(stale.error.code, 'ATTEMPT_VERSION_CONFLICT');
  const merged = mergeAttemptEdits(base, first, base.answers, local);
  const changes = reviewChanges(first, merged.review);
  assert.deepEqual(changes.scores, { [two]: 3 });
  assert.deepEqual(changes.mastery, {});
  const complete = await api(url + '/review', 'PUT', changes);
  assert.equal(complete.totalScore, 6);
  const updated = await api(url + '/review', 'PUT', {
    scores: { [two]: 0 },
    expectedContentVersion: complete.contentVersion,
  });
  const clear = reviewStateFromAttempt(complete);
  clear.scores[two] = '';
  const withdrawal = reviewChanges(complete, clear);
  assert.deepEqual(withdrawal.scores, { [two]: null });
  await api(url + '/review', 'PUT', withdrawal, 409);
  assert.equal((await api(url)).answers[two].selfScore, 0);
  assert.deepEqual(mergeAttemptEdits(complete, updated, complete.answers, clear).conflicts, [two]);
  const pending = await api(url + '/review', 'PUT', reviewChanges(updated, clear));
  assert.equal(pending.answers[two].selfScore, null);
  assert.equal(pending.pendingSubjectiveCount, 1);
  assert.equal(pending.answers[one].selfScore, 3);
});
