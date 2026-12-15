import type { Store } from '../../core/store.js';
import { ApiError, fail } from '../../core/validation.js';

type JobTaxonomy = { categoryIds: string[]; tagIds: string[] };

/** A legacy scope can be ambiguous after either a category or a tag moved.
 * Keep the original record and its previews intact, but do not attribute new
 * content or private textbook text to a domain inferred from a broken pair. */
export function documentJobTaxonomy(store: Store, { categoryIds, tagIds }: JobTaxonomy) {
  const refs = { categoryIds, tagIds };
  try {
    store.validateRefs(refs);
    return { refs, unavailable: false };
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      !['INVALID_REFERENCE', 'TAG_DOMAIN_MISMATCH'].includes(error.code)
    )
      throw error;
    return { refs: { categoryIds: [], tagIds: [] }, unavailable: true };
  }
}

/** Completed jobs can still archive their private sources. Check only their
 * assigned IDs, without loading text or traversing generated question bodies. */
export function assertNotAssignedToDocumentJob(
  store: Store,
  table: 'categories' | 'tags',
  id: string,
) {
  const db = store.database;
  const key = table === 'categories' ? 'categoryIds' : 'tagIds';
  const job = db.one(
    db.query
      .selectFrom('ai_import_jobs')
      .select('id')
      .where(db.expressions.arrayAny('data', key, [id]))
      .limit(1),
  );
  if (job)
    fail(
      409,
      'TAXONOMY_IN_DOCUMENT_JOB',
      '教材任务仍引用此项，不能删除、更换领域或复用编号。请先在 AI 分批导入中核对相关任务。',
    );
}
