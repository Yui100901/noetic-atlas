import type { Locale } from '../../shared/models/settings.js';
import { apiCopy } from './openapi-copy.js';
import { englishGroups, englishOperations } from './openapi-operations.js';

const englishCopy = new Map<string, string>(Object.values(apiCopy).map(({ zh, en }) => [zh, en]));
const originalFields = new Set([
  'default',
  'enum',
  'const',
  'examples',
  'example',
  'required',
  'operationId',
]);
type ApiSpec = Readonly<Record<string, unknown>>;

function record(value: unknown): value is ApiSpec {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function requestedLanguage(query: unknown, preference?: () => Locale): Locale {
  const lang = record(query) ? query.lang : undefined;
  if (lang === 'en' || lang === 'zh-CN') return lang;
  return preference?.() ?? 'zh-CN';
}

/** Copy only branches with translated documentation. In particular, schema
 * defaults, IDs and examples containing study data must survive verbatim. */
function localizeProse(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  if (Array.isArray(value)) {
    const items = value.map((item) => localizeProse(item, seen));
    const result = items.some((item, index) => item !== value[index]) ? items : value;
    seen.set(value, result);
    return result;
  }
  if (!record(value)) return value;
  let copy: Record<string, unknown> | undefined;
  for (const [key, item] of Object.entries(value)) {
    let next = item;
    if (key === 'description' && typeof item === 'string') {
      next = item
        .split('\n\n')
        .map((paragraph) => englishCopy.get(paragraph) ?? paragraph)
        .join('\n\n');
    } else if (key === 'example' && item === apiCopy.streamExample.zh) {
      next = apiCopy.streamExample.en;
    } else if (!originalFields.has(key)) {
      next = localizeProse(item, seen);
    }
    if (item !== next) {
      copy ??= { ...value };
      copy[key] = next;
    }
  }
  const result = copy ?? value;
  seen.set(value, result);
  return result;
}

// Swagger caches the source document. Keep a separate immutable view per source
// so one request cannot change the language of a different app or request.
const englishCache = new WeakMap<ApiSpec, ApiSpec>();
export function localizedSpec(spec: object, language: Locale): ApiSpec {
  if (!record(spec)) throw new TypeError('Expected an OpenAPI document');
  if (language !== 'en') return spec;
  const cached = englishCache.get(spec);
  if (cached) return cached;
  const localized = localizeProse(spec, new WeakMap());
  if (!record(localized) || !record(localized.paths) || !record(localized.info))
    throw new TypeError('Incomplete OpenAPI document');
  const paths = { ...localized.paths };
  for (const [path, operations] of Object.entries(paths)) {
    if (!record(operations)) continue;
    const section = path.split('/')[2] ?? '';
    const translated = { ...operations };
    for (const [method, op] of Object.entries(operations)) {
      if (!record(op) || !op.operationId) continue;
      const key = method.toUpperCase() + ' ' + path;
      translated[method] = {
        ...op,
        tags: [englishGroups[section] ?? section],
        summary: englishOperations[key] ?? key,
      };
    }
    paths[path] = translated;
  }
  const output = { ...localized, info: { ...localized.info, title: apiCopy.apiTitle.en }, paths };
  englishCache.set(spec, output);
  return output;
}
