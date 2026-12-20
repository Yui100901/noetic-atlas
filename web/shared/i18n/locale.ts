import { formatMessage } from '../../../shared/i18n/format';
import { DEFAULT_LOCALE, type Locale } from '../../../shared/models/settings';

export type Messages = Readonly<Record<string, string>>;
const cacheKey = 'noetic-atlas-locale';
const listeners = new Set<() => void>();
let current: Locale = DEFAULT_LOCALE;
let dictionary: Messages = {};
let pending: Promise<Messages> | undefined;
let generation = 0;
let renderSystemTemplate: typeof import('./english').renderSystemTemplate | undefined;

export function locale() {
  return current;
}

export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cache is only a startup hint. SQLite is authoritative, including in a portable
 * desktop session with a new loopback port. Keep an unknown locale distinct
 * from an explicit Chinese preference until bootstrap has loaded. */
export function cachedLocale(): Locale | undefined {
  try {
    const hint = localStorage.getItem(cacheKey);
    return hint === 'zh-CN' || hint === 'en' ? hint : undefined;
  } catch {
    return undefined;
  }
}

export function prepareLocale(value: Locale): Promise<Messages> {
  if (value !== 'en') return Promise.resolve({});
  return (pending ??= import('./english')
    .then((module) => {
      renderSystemTemplate = module.renderSystemTemplate;
      return module.default;
    })
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}

export async function applyLocale(value: Locale, persist = false) {
  const next = value === 'en' ? value : DEFAULT_LOCALE;
  const version = ++generation;
  const messages = await prepareLocale(next);
  if (version !== generation) return;
  const changed = current !== next;
  current = next;
  dictionary = messages;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', tr('认知星图，本地优先的个人知识与学习工作台。'));
  }
  if (persist) {
    try {
      localStorage.setItem(cacheKey, next);
    } catch {
      /* optional browser cache */
    }
  }
  if (changed) for (const listener of listeners) listener();
}

/** Source phrases double as the Chinese catalog and offline fallback. Only
 * application-owned literals are keys. User data goes into slots, never HTML. */
export function message(source: string): string {
  return Object.hasOwn(dictionary, source) ? dictionary[source] : source;
}

export function tr(source: string, ...values: unknown[]): string {
  return formatMessage(message(source), values);
}

/** Localize only text produced by the service or shared validation code. */
export function systemText(value?: string | null): string {
  if (typeof value !== 'string') return '';
  if (!value || current !== 'en') return value;
  if (value.startsWith('用户反馈：') && value !== '用户反馈：')
    return message('用户反馈：') + ' ' + value.slice('用户反馈：'.length);
  // A server-side recheck can reject an export after the original preview.
  // Its compact error concatenates complete budget reasons and a fixed hint.
  const hint = ' 请使用下方建议的导出方式。';
  if (value.length < 4096 && value.endsWith(hint)) {
    const reasons = value.slice(0, -hint.length).split('。 ');
    return (
      reasons
        .map((part, index) => {
          const sentence = index + 1 < reasons.length ? part + '。' : part;
          return translateSystemPhrase(sentence);
        })
        .join(' ') + message(hint)
    );
  }
  return translateSystemPhrase(value);
}

function translateSystemPhrase(value: string) {
  return Object.hasOwn(dictionary, value)
    ? message(value)
    : (renderSystemTemplate?.(value, tr) ?? value);
}

/** Textbook tasks store a compact diagnostic with several messages. A Chinese
 * semicolon can also be part of a complete message, so match whole segments
 * before separating them. Never call this on book text or model responses. */
export function taskDiagnostic(message: string): string {
  if (current !== 'en' || !message) return message;
  const parts = message.split('；');
  if (parts.length > 28) return systemText(message);
  const output: string[] = [];
  for (let i = 0; i < parts.length;) {
    const part = parts[i];
    let value = systemText(part);
    if (value === part && /^(?:[\w.\[\]-]+|结果)：/u.test(part)) {
      const colon = part.indexOf('：');
      value = tr('{0}：{1}', systemText(part.slice(0, colon)), systemText(part.slice(colon + 1)));
    }
    let consumed = 1;
    if (value === part && /\p{Script=Han}/u.test(part)) {
      for (let size = Math.min(5, parts.length - i); size > 1; size--) {
        const clause = parts.slice(i, i + size).join('；');
        const translated = systemText(clause);
        if (clause === translated || translated.includes('；')) continue;
        value = translated;
        consumed = size;
        break;
      }
    }
    output.push(value);
    i += consumed;
  }
  return output.join(' · ');
}

/** Keep the existing enum keys and enumeration order. A locale change must
 * not change data values or capture a translated label at module load. */
export function labels<T extends Readonly<Record<string, string>>>(source: T, context?: string) {
  const result = {} as Record<keyof T, string>;
  for (const key of Object.keys(source)) {
    const name = source[key];
    const contextual = context && `${context}::${name}`;
    Object.defineProperty(result, key, {
      enumerable: true,
      get: () => (contextual && Object.hasOwn(dictionary, contextual) ? tr(contextual) : tr(name)),
    });
  }
  return result;
}
