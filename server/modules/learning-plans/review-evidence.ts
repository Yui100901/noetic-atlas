import type { Store } from '../../core/store.js';
import type { ReviewDirection } from '../../../shared/models/adaptive-review.js';
import type { LearningDay, LearningTaskResult } from '../../../shared/models/learning-plan.js';
import { recordPlanEvidence, type PlanEvidence } from './progress.js';

interface ReviewRecord {
  id: string;
  questionId: string;
  partId?: string;
  source: string;
  reviewedAt: string;
  schedulerEventId?: string;
  direction?: ReviewDirection;
  learningDayId?: string;
}

/** FSRS ratings live in review_events, including automatic grades with no
 * mastery record. Fixed ratings and the plan context for focus sessions
 * live in reviews. A mastery change alone is not an FSRS rating. */
export function survivingPlanReviews(store: Store, questionIds: ReadonlySet<string>) {
  const db = store.database,
    x = db.expressions;
  const evidence: PlanEvidence[] = [];
  if (!questionIds.size) return evidence;
  const selected = [...questionIds];
  const events = db.all(
    db.query
      .selectFrom('review_events')
      .select('id')
      .select([
        x.field<string>('data', 'questionId').as('questionId'),
        x.field<string | null>('data', 'partId').as('partId'),
        x.field<ReviewDirection>('data', 'direction').as('direction'),
        x.field<string>('data', 'occurredAt').as('occurredAt'),
        x.field<string | null>('data', 'attemptId').as('attemptId'),
      ])
      .where(x.valueInJson(x.field('data', 'questionId'), selected)),
  );
  const attemptIds = [
    ...new Set(events.flatMap((event) => (event.attemptId ? [event.attemptId] : []))),
  ];
  const days = new Map(
    attemptIds.length
      ? db
          .all(
            db.query
              .selectFrom('learning_results')
              .select('id')
              .select(x.field<string>('data', 'learningDayId').as('dayId'))
              .where(x.idInJson('id', attemptIds)),
          )
          .map((row) => [row.id, row.dayId])
      : [],
  );
  const focusDays = new Map<string, string>();
  for (const row of db.all(
    db.query
      .selectFrom('reviews')
      .select('data')
      .where(x.valueInJson(x.field('data', 'questionId'), selected)),
  )) {
    const review = JSON.parse(row.data) as ReviewRecord;
    if (review.schedulerEventId) {
      if (review.learningDayId) focusDays.set(review.schedulerEventId, review.learningDayId);
      continue;
    }
    // Untagged attempt records also include independent mastery changes,
    // e.g. the self-score whose FSRS event was just withdrawn.
    if (review.source === 'attempt' && !review.direction) continue;
    evidence.push({
      dayId: review.learningDayId,
      questionId: review.questionId,
      partId: review.partId,
      direction: review.direction || 'standard',
      kind: 'review',
      at: review.reviewedAt,
      sourceId: review.id,
    });
  }
  for (const event of events)
    evidence.push({
      dayId: event.attemptId ? days.get(event.attemptId) : focusDays.get(event.id),
      questionId: event.questionId,
      partId: event.partId ?? undefined,
      direction: event.direction,
      kind: 'review',
      at: event.occurredAt,
      sourceId: event.id,
    });
  return evidence;
}

/** Each task retains only its first rating. Re-evaluate just the affected
 * tasks after removing the events, without losing independent answers. */
export function withdrawPlanReviews(store: Store, removed: ReadonlySet<string>) {
  if (!removed.size) return;
  const db = store.database,
    x = db.expressions;
  const affected = new Set<string>(),
    questionIds = new Set<string>();
  const days = new Map<string, LearningDay>();
  for (const row of db.all(
    db.query
      .selectFrom('learning_task_results')
      .select('data')
      .where(x.valueInJson(x.field('data', 'reviewId'), [...removed])),
  )) {
    const result = JSON.parse(row.data) as LearningTaskResult;
    const day = days.get(result.dayId) || store.require<LearningDay>('learning_days', result.dayId);
    days.set(day.id, day);
    const task = day.tasks.find((task) => task.id === result.taskId);
    if (!task) continue;
    affected.add(result.id);
    questionIds.add(task.questionId);
    if (!result.answeredAt) store.remove('learning_task_results', result.id);
    else
      store.put('learning_task_results', result.id, {
        ...result,
        reviewedAt: null,
        reviewId: null,
        completedAt: task.kind === 'new' ? result.answeredAt : null,
      });
  }
  const surviving = survivingPlanReviews(store, questionIds).sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.sourceId.localeCompare(b.sourceId),
  );
  for (let offset = 0; offset < surviving.length; offset += 1000)
    recordPlanEvidence(store, surviving.slice(offset, offset + 1000), affected);
}
