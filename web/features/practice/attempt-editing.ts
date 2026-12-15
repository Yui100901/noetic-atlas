import type { AnswerVerdict, Attempt, AttemptAnswer } from '../../../shared/models/types';
import { isSubjectiveType } from '../../../shared/questions/question-utils';
import { reviewStateFromAttempt, type AttemptReviewState } from './attempt-review-state';

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function answerChanges(base: Attempt, local: Attempt['answers']) {
  return Object.fromEntries(
    Object.entries(local).filter(([id, answer]) => !equal(base.answers[id], answer)),
  );
}

export function reviewChanges(base: Attempt, local: AttemptReviewState) {
  const initial = reviewStateFromAttempt(base);
  const scores: Record<string, number | null> = {};
  const verdicts: Record<string, AnswerVerdict | null> = {};
  const mastery: Record<string, number> = {};
  for (const q of base.questions) {
    const id = q.id;
    if (isSubjectiveType(q.type)) {
      const numeric =
        base.scoring?.enabled !== false && (q.points ?? base.scoring?.questionPoints[id]) !== 0;
      if (numeric && local.scores[id] !== initial.scores[id]) {
        const score = local.scores[id];
        scores[id] = score === '' ? null : score;
      }
      if (!numeric && local.verdicts[id] !== initial.verdicts[id])
        verdicts[id] = local.verdicts[id] || null;
    }
    // An explicit self-assessment takes precedence over the default calculated
    // from a grade. Untouched questions must not be regraded or rescheduled.
    if (
      local.mastery[id] !== undefined &&
      (local.mastery[id] !== initial.mastery[id] ||
        Object.hasOwn(scores, id) ||
        Object.hasOwn(verdicts, id))
    ) {
      mastery[id] = local.mastery[id];
    }
  }
  return { scores, verdicts, mastery, expectedContentVersion: base.contentVersion };
}

// Preview a three-way merge. The caller confirms overlaps before adopting it.
// Even an explicit clearing of a verdict or score is a local edit.
export function mergeAttemptEdits(
  base: Attempt,
  latest: Attempt,
  answers: Attempt['answers'],
  review: AttemptReviewState,
) {
  const conflicts = new Set<string>();
  const merge = <T>(
    before: Record<string, T>,
    local: Record<string, T>,
    remote: Record<string, T>,
  ) => {
    const result = { ...remote };
    for (const [id, value] of Object.entries(local)) {
      if (equal(before[id], value)) continue;
      if (!equal(before[id], remote[id]) && !equal(value, remote[id])) conflicts.add(id);
      result[id] = value;
    }
    return result;
  };
  const initial = reviewStateFromAttempt(base),
    saved = reviewStateFromAttempt(latest);
  const mergedAnswers =
    latest.status === 'submitted'
      ? latest.answers
      : merge<AttemptAnswer>(base.answers, answers, latest.answers);
  const mergedReview = {
    scores: merge(initial.scores, review.scores, saved.scores),
    verdicts: merge(initial.verdicts, review.verdicts, saved.verdicts),
    mastery: merge(initial.mastery, review.mastery, saved.mastery),
  };
  return { answers: mergedAnswers, review: mergedReview, conflicts: [...conflicts] };
}
