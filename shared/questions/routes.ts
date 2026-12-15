/** New questions may not shadow fixed actions. Full backups can already contain
 * these IDs, so an explicit detail route addresses them without changing IDs. */
export const reservedQuestionId = (id: string) =>
  ['new', 'review', 'import', 'import-template'].includes(id);

export const questionDetailPath = (id: string) =>
  '/questions/' + encodeURIComponent(id) + (reservedQuestionId(id) ? '/detail' : '');

export const questionHref = (id: string, partId?: string) =>
  '#' + questionDetailPath(id) + (partId ? '?part=' + encodeURIComponent(partId) : '');
