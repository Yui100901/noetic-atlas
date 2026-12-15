import type { Store } from '../../core/store.js';
import { questionRefs } from '../../database/record-references.js';

/** Permanently deleting a question leaves independent evidence behind. Reserve
 * only the referenced source IDs, including evidence from pre-upgrade deletes.
 * Project IDs in SQLite once per batch, without reading answers or snapshots.
 * Full backup restoration intentionally preserves the original identities. */
export function questionIdsWithHistory(store: Store, candidates: string[]) {
  const remaining = new Set(candidates);
  const reserved = new Set<string>();
  const db = store.database,
    x = db.expressions;
  const record = (rows: { questionId: string }[]) => {
    for (const { questionId } of rows) {
      reserved.add(questionId);
      remaining.delete(questionId);
    }
  };
  for (const table of [
    'review_cards',
    'question_feedback',
    'question_history',
    'quality_issues',
    'review_events',
  ] as const) {
    if (!remaining.size) return reserved;
    const id = x.field<string>('data', 'questionId');
    record(
      db.all(
        db.query
          .selectFrom(table)
          .select(id.as('questionId'))
          .distinct()
          .where(x.idInJson(id, [...remaining])),
      ),
    );
  }
  for (const [table, key] of [
    ['attempts', 'questions'],
    ['learning_results', 'items'],
    ['focus_sessions', 'items'],
    ['learning_days', 'tasks'],
  ] as const) {
    if (!remaining.size) return reserved;
    const id =
      table === 'attempts' || table === 'learning_results'
        ? db.query.fn
            .coalesce(
              x.field<string>('item.value', 'sourceQuestionId'),
              x.field<string>('item.value', 'id'),
            )
            .as('questionId')
        : x.field<string>('item.value', 'questionId').as('questionId');
    record(
      db.all(
        db.query
          .selectFrom(table)
          .crossJoin(x.arrayElements(table + '.data', key).as('item'))
          .select(id)
          .distinct()
          .where(x.valueInJson(id.expression, [...remaining])),
      ),
    );
  }
  // AI previews, applied imports and textbook jobs can all survive the
  // question. Match the exact references used by domain migration, projecting
  // only metadata once per table even for a large batch of new questions.
  for (const table of ['ai_runs', 'ai_import_jobs', 'ai_workspace_drafts'] as const) {
    if (!remaining.size) return reserved;
    const rows = db.all(
      db.query
        .selectFrom(table)
        .select(x.migrationReferences('data').as('refs'))
        .$if(table === 'ai_runs', (query) =>
          query.select(
            x.nestedField<string>('data', ['_context', 'sourceByItem']).as('sourceByItem'),
          ),
        ),
    );
    for (const row of rows) {
      const ids = questionRefs(
        JSON.parse(row.refs),
        row.sourceByItem ? JSON.parse(row.sourceByItem) : undefined,
      );
      for (const id of ids) if (remaining.delete(id)) reserved.add(id);
      if (!remaining.size) return reserved;
    }
  }
  return reserved;
}
