import type { ReviewDirection } from '../../../shared/models/adaptive-review.js';

export function canPracticeDirection(
  direction: ReviewDirection,
  directional: boolean,
  reverseEnabled: boolean,
) {
  return (
    direction === 'standard' || (directional && (direction !== 'meaning_to_word' || reverseEnabled))
  );
}

/** Historical cards stay intact when a source loses a direction. A concept
 * with an established standard card has only one live forward schedule. */
export function queueDirection(
  direction: ReviewDirection,
  source: {
    hasVocabulary: number | boolean;
    hasConcept: number | boolean;
    reverseEnabled: number | null;
  },
  hasLegacyStandard: boolean,
): ReviewDirection | null {
  if (
    !canPracticeDirection(
      direction,
      !!(source.hasVocabulary || source.hasConcept),
      source.reverseEnabled !== 0,
    )
  )
    return null;
  if (source.hasConcept) {
    if (direction === 'standard') return 'word_to_meaning';
    if (direction === 'word_to_meaning' && hasLegacyStandard) return null;
  }
  return direction;
}
