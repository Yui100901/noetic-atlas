import type { FocusSession } from '../../../shared/models/focus-review.js';
import type { LearningDay } from '../../../shared/models/learning-plan.js';
import { isAnswerPresent } from '../../../shared/practice/attempt-timing.js';
import type { StoredAttempt } from './service.js';

export interface TaskSources {
  day?: LearningDay;
  session?: FocusSession;
}

/** Written focus answers own one unscored snapshot. Session retention is
 * independent of attempt retention, so the session may have been pruned. */
export function isWrittenFocusAttempt(a: StoredAttempt, session?: FocusSession) {
  const [q] = a.questions;
  if (
    !a.focusSessionId ||
    a.practiceMode !== 'practice' ||
    a.status !== 'submitted' ||
    a.scoring?.enabled !== false ||
    a.referenceViewedAt ||
    a.questions.length !== 1 ||
    !isAnswerPresent(a.answers[q.id])
  )
    return false;
  if (!session) return a.paperTitle.startsWith('专注复习 · ');
  const item = session.items.find((entry) => entry.attemptId === a.id);
  return (
    session.id === a.focusSessionId &&
    item?.mode === 'written' &&
    item.question.id === q.id &&
    item.question.partIndex === q.partIndex &&
    item.direction === (a.vocabularyDirection || 'standard') &&
    (item.paperId || session.paperId || null) === (a.source === 'quick' ? null : a.paperId)
  );
}

/** Day plans can select only the due parts and put them in urgency order.
 * Validate against frozen task IDs, since the original question can change. */
export function isPlanAttempt(a: StoredAttempt, day?: LearningDay) {
  if (
    !day ||
    a.learningDayId !== day.id ||
    a.focusSessionId ||
    a.source !== 'paper' ||
    a.practiceMode !== 'practice' ||
    !a.scoring?.enabled ||
    !day.goals.some((g) => g.goal.id === a.learningGoalId && g.paperId === a.paperId)
  )
    return false;
  const tasks = day.tasks.filter(
    (task) =>
      task.goalId === a.learningGoalId && task.direction === (a.vocabularyDirection || 'standard'),
  );
  return a.questions.every((q) =>
    tasks.some(
      (task) =>
        task.questionId === (q.groupId || q.id) &&
        task.partId === q.partId &&
        task.points === a.scoring!.questionPoints[q.id],
    ),
  );
}
