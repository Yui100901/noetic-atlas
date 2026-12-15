import type { PaperDraft } from '../../../shared/practice/paper-drafts.js';
import { nextStamp, type Store } from '../../core/store.js';
import type { StoredPaper } from './service.js';

type Filters = { paperId?: unknown };
type DraftFilters = { filters: Filters; random: Filters };

// These are authoring filters only. Never alter the selected question IDs,
// frozen paper snapshots, draft context or the paperId on an attempt.
export function detachPaperFilter(filters: Filters | null, missing: (id: string) => boolean) {
  if (
    !filters ||
    typeof filters.paperId !== 'string' ||
    !filters.paperId ||
    !missing(filters.paperId)
  )
    return false;
  delete filters.paperId;
  return true;
}

export function detachDraftFilters(state: DraftFilters, missing: (id: string) => boolean) {
  const manual = detachPaperFilter(state.filters, missing);
  const random = detachPaperFilter(state.random, missing);
  return manual || random;
}

/** Called in the deletion transaction, or on an independent portable copy.
 * Only a live edit should invalidate open editors' version tokens. */
export function detachStoredPaperFilters(store: Store, deleting?: string) {
  const db = store.database;
  const known = deleting
    ? undefined
    : new Set(db.all(db.query.selectFrom('papers').select('id')).map((row) => row.id));
  const missing = (id: string) => (known ? !known.has(id) : id === deleting);
  const filter = db.expressions.nestedField<string>('data', ['filters', 'paperId']);
  const papers = db.query.selectFrom('papers').select('data');
  for (const row of db.all(
    deleting ? papers.where(filter, '=', deleting) : papers.where(filter, 'is not', null),
  )) {
    const paper: StoredPaper = JSON.parse(row.data);
    if (!detachPaperFilter(paper.filters, missing)) continue;
    if (deleting) {
      paper.version++;
      paper.updatedAt = nextStamp(paper.updatedAt);
    }
    store.put('papers', paper.id, paper);
  }
  for (const draft of store.all<PaperDraft>('paper_drafts')) {
    if (!detachDraftFilters(draft.state, missing)) continue;
    if (deleting) draft.updatedAt = nextStamp(draft.updatedAt);
    store.put('paper_drafts', draft.id, draft);
  }
}
