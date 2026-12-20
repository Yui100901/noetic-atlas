/** Interpolate once. Placeholders and dollar signs inside arguments stay literal. */
export function formatMessage(pattern: string, values: readonly unknown[]): string {
  if (!values.length) return pattern;
  return pattern.replace(/\{(\d+)(?:\?([^:{}]*):([^{}]*))?\}/g, (slot, index, singular, plural) => {
    if (Number(index) >= values.length) return slot;
    const value = values[Number(index)];
    if (singular === undefined) return String(value ?? '');
    // English count forms: {0?question:questions}.
    return Number(value) === 1 ? singular : plural;
  });
}
