/** Normalize known legacy representations only at their structured paths.
 * Text, arbitrary user objects, personal collections and learning history remain intact.
 */
type ObjectRecord = Record<string, unknown>;
const object = (value: unknown): value is ObjectRecord => value !== null && typeof value === 'object' && !Array.isArray(value);
function without(value: unknown, key: string): unknown {
  if (!object(value) || !Object.hasOwn(value, key)) return value;
  const copy = { ...value }; delete copy[key]; return copy;
}
function field(value: unknown, key: string, transform: (input: unknown) => unknown): unknown {
  if (!object(value) || !Object.hasOwn(value, key)) return value;
  const next = transform(value[key]);
  return next === value[key] ? value : { ...value, [key]: next };
}
function array(value: unknown, transform: (input: unknown) => unknown): unknown {
  if (!Array.isArray(value)) return value;
  const next = value.map(transform);
  return next.some((item, index) => item !== value[index]) ? next : value;
}
const question = (value: unknown) => without(value, 'resumePriority');
const filters = (value: unknown) => without(value, 'priority');
export const learningMetadataTables = ['questions', 'papers', 'attempts', 'learning_results', 'paper_drafts'] as const;

// Older reviews created {value: '', mastery} for untouched blanks. Match
// only that submitted shape. Ordinary answer writes still use strict validation.
function cleanSkippedBlanks(value: unknown): unknown {
  if (!object(value) || value.status !== 'submitted' || !Array.isArray(value.questions) || !object(value.answers)) return value;
  let answers = value.answers;
  for (const question of value.questions) {
    if (!object(question) || question.type !== 'fill_blank' || typeof question.id !== 'string' || !Array.isArray(question.blanks)) continue;
    const answer = answers[question.id];
    if (!object(answer) || answer.value !== '' || answer.mastery == null) continue;
    if (answers === value.answers) answers = { ...answers };
    answers[question.id] = { ...answer, value: question.blanks.map(() => '') };
  }
  return answers === value.answers ? value : { ...value, answers };
}

// Older FSRS due sessions copied the entire queue row, including a second
// copy of card memory. Only remove these known fields from that exact path.
// The rated item's dueAt is its new schedule, not the old queue date.
function cleanQueueItem(value: unknown): unknown {
  if (!object(value) || !Object.hasOwn(value, 'card') || typeof value.href !== 'string' || typeof value.reason !== 'string') return value;
  const copy = { ...value };
  for (const key of [
    'title', 'partTitle', 'href', 'card', 'reason', 'logicalDirection', 'practiceKind',
    'id', 'algorithm', 'libraryVersion', 'baseline', 'memory', 'lastReviewedAt',
    'legacyDueAt', 'legacyLastReviewedAt', 'suspended', 'manualDueAt', 'createdAt', 'updatedAt',
  ]) delete copy[key];
  if (value.phase !== 'rated') delete copy.dueAt;
  return copy;
}
function cleanFocusSession(value: unknown): unknown {
  if (!object(value) || value.scope !== 'due' || value.strategy !== 'fsrs') return value;
  return field(value, 'items', items => array(items, cleanQueueItem));
}

export function cleanLearningRecord<T>(table: string, value: T): T {
  let next: unknown = value;
  if (table === 'questions') next = question(next);
  if (table === 'papers') {
    next = field(next, 'filters', filters);
    next = field(next, 'snapshot', items => array(items, question));
  }
  if (table === 'attempts' || table === 'learning_results') next = field(next, 'questions', items => array(items, question));
  if (table === 'attempts') next = cleanSkippedBlanks(next);
  if (table === 'focus_sessions') next = cleanFocusSession(next);
  if (table === 'paper_drafts') next = field(next, 'state', state => field(field(state, 'filters', filters), 'random', filters));
  return next as T;
}

/** Normalize an imported full backup without interpreting notes or arbitrary fields. */
export function cleanLearningEnvelope<T>(value: T): T {
  let next: unknown = value;
  for (const table of learningMetadataTables) {
    const key = table === 'paper_drafts' ? 'paperDrafts' : table === 'learning_results' ? 'learningResults' : table;
    next = field(next, key, items => array(items, item => cleanLearningRecord(table, item)));
  }
  return field(next, 'focusSessions', items => array(items, cleanFocusSession)) as T;
}
