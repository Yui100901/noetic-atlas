/** Metadata projected by migrationReferences, shared by scoped exports and
 * authoring. An ID that would pull older AI records into a domain copy must
 * not be reassigned to an unrelated question. */
export interface Reference {
  key: string;
  path: string;
  value: string;
}

export const parentKey = (ref: Reference) =>
  ref.path
    .split('.')
    .at(-1)
    ?.replace(/\[\d+\]$/, '') || '';
// IDs may contain "::" and even equal another question's flattened leaf ID.
// Only explicit ownership on that snapshot or AI run identifies a leaf.
export function questionRefs(refs: Reference[], sourceByItem?: Record<string, string>) {
  const owners = new Set(
    refs
      .filter((ref) => ref.key === 'sourceQuestionId' || ref.key === 'groupId')
      .map((ref) => ref.path),
  );
  return refs
    .filter(
      (ref) =>
        ['questionId', 'sourceQuestionId', 'groupId'].includes(ref.key) ||
        [
          'questionIds',
          'ids',
          'importedQuestionIds',
          'correctedQuestionIds',
          'previewQuestionIds',
        ].includes(parentKey(ref)) ||
        (ref.key === 'id' &&
          !owners.has(ref.path) &&
          /(?:\.(?:questions|snapshot|items|candidates)\[\d+\]|\.question)$/.test(ref.path)),
    )
    .map((ref) =>
      sourceByItem && Object.hasOwn(sourceByItem, ref.value) ? sourceByItem[ref.value]! : ref.value,
    );
}
