import { documentKinds } from '../../../shared/models/library';
import { tr } from './locale';

/** Built-in kinds have stable, language-independent storage values. Free-form
 * kinds belong to the user and are not looked up in the general dictionary. */
export function documentKindLabel(kind: string) {
  return documentKinds.some((value) => value === kind) ? tr(kind) : kind;
}

export function documentKindValue(label: string) {
  return documentKinds.find((kind) => tr(kind) === label) ?? label;
}
