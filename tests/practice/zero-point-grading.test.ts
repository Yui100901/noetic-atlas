import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../../server/core/store.js';
import { answerState } from '../../shared/practice/attempt-timing.js';
import {
  buildPaper,
  createAttempt,
  submitAttempt,
  reviewAttempt,
  attemptView,
  validateAttemptSnapshot,
} from '../../server/modules/practice/service.js';
import { learningJudgment } from '../../server/modules/practice/learning-state.js';
import { exportData, importData } from '../../server/modules/transfer/migration.js';
import { attemptExportDocument } from '../../server/modules/transfer/exports.js';
import { fixtureQuestion, learningSeed } from '../fixtures/learning-seed.js';
import { reviewStateFromAttempt } from '../../web/features/practice/attempt-review-state.js';
import { reviewChanges } from '../../web/features/practice/attempt-editing.js';

for (const [total, weight] of [
  [1, 300],
  [0.01, 1],
])
  test(
    'zero-point subjective leaves use independent verdicts at ' +
      total +
      ' points and weight ' +
      weight,
    (t) => {
      const store = new Store(':memory:'),
        copy = new Store(':memory:');
      t.after(() => {
        store.db.close();
        copy.db.close();
      });
      const seed = learningSeed();
      const part = {
        title: '小题',
        stemMarkdown: '试题',
        answerMarkdown: '参考',
        explanationMarkdown: '',
        options: [],
      };
      seed.questions.push(
        fixtureQuestion('G', 'group', {
          parts: [
            { ...part, id: 'a', type: 'true_false', correctAnswers: ['true'], weight },
            { ...part, id: 'b', type: 'short_answer', correctAnswers: [], weight: 1 },
          ],
        }),
      );
      importData(store, seed);
      const paper = buildPaper(store, {
        title: '组合题',
        description: '',
        mode: 'manual',
        questionIds: ['G'],
        scoring: { enabled: true, totalPoints: total, questionPoints: { G: total } },
      });
      store.put('papers', paper.id, paper);
      const id = 'G::b';
      const attempt = submitAttempt(store, createAttempt(store, paper), {
        'G::a': { value: 'true' },
        [id]: { value: '答错了' },
      });
      assert.equal(attempt.scoring!.questionPoints[id], 0);
      assert.equal(attemptView(attempt).pendingSubjectiveCount, 1);
      assert.throws(() => reviewAttempt(store, attempt, { [id]: 0 }), /本小题不计分/);
      assert.equal(attempt.answers[id].mastery, undefined);
      assert.equal(
        store.all('review_events').some((event) => event.partId === 'b'),
        false,
      );
      assert.equal(
        learningJudgment({
          id,
          type: 'short_answer',
          scoringEnabled: true,
          maximumPoints: 0,
          selfScore: 0,
        }),
        undefined,
      );
      assert.equal(
        answerState({ type: 'short_answer' }, { value: '回答', selfScore: 0 }, true, 0),
        'ungraded',
      );
      const view = attemptView(attempt),
        local = reviewStateFromAttempt(view);
      local.verdicts[id] = 'incorrect';
      const body = reviewChanges(view, local);
      assert.deepEqual(body.scores, {});
      assert.deepEqual(body.verdicts, { [id]: 'incorrect' });
      reviewAttempt(store, attempt, body.scores, body.mastery, body.verdicts);
      assert.equal(attemptView(attempt).answerStates![id], 'incorrect');
      assert.equal(attemptView(attempt).totalScore, total);
      assert.equal(attempt.answers[id].mastery, 0);
      assert.equal(
        store.all('review_events').find((event) => event.partId === 'b')?.rating,
        'again',
      );
      assert.equal(store.require('learning_results', attempt.id).items[1].judgment, 'incorrect');
      assert.match(attemptExportDocument(attempt).markdown, /阅卷：错误（本小题不计分）/);
      validateAttemptSnapshot(attempt);
      importData(copy, exportData(store));
      const old = copy.require('attempts', attempt.id);
      // Historical 0/0 scores may carry an old verdict. Allow a correction without
      // forcing a numeric regrade, and honor a later withdrawal.
      old.answers[id] = { value: '答错了', selfScore: 0, verdict: 'correct', mastery: 3 };
      reviewAttempt(copy, old, {}, {}, { [id]: 'partial' });
      assert.equal(old.answers[id].selfScore, null);
      assert.equal(old.answers[id].mastery, 2);
      assert.equal(attemptView(old).answerStates![id], 'partial');
      reviewAttempt(copy, old, {}, {}, { [id]: null });
      assert.equal(attemptView(old).pendingSubjectiveCount, 1);
      assert.equal(attemptView(old).answerStates![id], 'ungraded');
    },
  );
