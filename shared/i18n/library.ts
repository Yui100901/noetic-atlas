import type { documentKinds } from '../models/library.js';

/** Built-in names double as search terms. Index both languages so changing
 * the display language does not require a rebuild or a data rewrite. */
export const englishDocumentKinds = {
  书籍: 'Book',
  学习笔记: 'Study notes',
  学习路线: 'Learning path',
  参考资料: 'Reference',
  项目资料: 'Project material',
} satisfies Record<(typeof documentKinds)[number], string>;

export function documentKindTerms(kind: string) {
  return Object.hasOwn(englishDocumentKinds, kind)
    ? [kind, englishDocumentKinds[kind as keyof typeof englishDocumentKinds]].join(' ')
    : kind;
}
