import type { Question } from '../../../shared/models/types.js';
import {
  generatedEnglishGloss,
  prepareEnglishReverse,
} from '../../../shared/questions/english-reverse.js';
import type { Store } from '../../core/store.js';

/** The matching card may be in another wordlist or another ZIP partition.
 * Use the indexed language/gloss lookup. Never rewrite an existing snapshot. */
export function prepareStoredEnglishReverse(store: Store, questions: Question[]): Question[] {
  const prompts = [
    ...new Set(
      questions.flatMap((question) => {
        const v = generatedEnglishGloss(question);
        return v ? [v.meaningPrompt] : [];
      }),
    ),
  ];
  if (!prompts.length) return questions;
  const db = store.database,
    x = db.expressions;
  const peers = db.all(
    db.query
      .selectFrom('questions')
      .select([
        x.nestedField<string>('data', ['vocabulary', 'meaningPrompt']).as('meaningPrompt'),
        x.nestedField<string>('data', ['vocabulary', 'headword']).as('headword'),
      ])
      .where(x.nestedField('data', ['vocabulary', 'language']), '=', 'en')
      .where(x.nestedField('data', ['vocabulary', 'meaningPrompt']), 'in', prompts)
      .where(x.field('data', 'status'), '!=', 'archived')
      .where(x.field('data', 'type'), '=', 'short_answer'),
  );
  return prepareEnglishReverse(questions, peers);
}
