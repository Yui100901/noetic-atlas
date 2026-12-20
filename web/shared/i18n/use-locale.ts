import { useSyncExternalStore } from 'react';
import { locale, subscribeLocale } from './locale';

/** Subscribe once at the application root and at memoized content boundaries. */
export function useLocale() {
  return useSyncExternalStore(subscribeLocale, locale);
}
