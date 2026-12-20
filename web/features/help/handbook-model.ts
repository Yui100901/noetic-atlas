import type { Locale } from '../../../shared/models/settings';
import { tr } from '../../shared/i18n/locale';

export const guides: Record<Locale, string> = {
  'zh-CN': 'docs/使用说明书.md',
  en: 'docs/User-guide.md',
};
/** App shortcuts follow the interface language. Links in a document point
 * to a specific edition, including technical references available only in Chinese. */
export function handbookLocation(
  params: URLSearchParams,
  language: Locale,
  available: ReadonlySet<string>,
) {
  const main = guides[language];
  const document = params.get('doc') || main;
  const anchor = params.get('anchor') || '';
  if (!available.has(document)) return { document: main, anchor: '' };
  if (params.get('edition') === 'original') return { document, anchor };
  if (language === 'en') {
    if (document === 'docs/发布与部署.md' && anchor === '新版发布升级与回滚')
      return { document: main, anchor: 'back-up-update-and-restore' };
    if (document === 'docs/数据包格式.md' && !anchor)
      return { document: main, anchor: 'package-format' };
  }
  if (Object.values(guides).includes(document)) return { document: main, anchor };
  if (document === 'README.md' || document === 'docs/README.en.md') {
    return { document: language === 'en' ? 'docs/README.en.md' : 'README.md', anchor };
  }
  return { document, anchor };
}

export const handbookSlug = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
export function handbookSections(source: string, fallbackTitle = tr('文档内容')) {
  const sections: Array<{ title: string; id: string; body: string }> = [];
  const intro: string[] = [];
  let title = '',
    fence = '';
  for (const line of source.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence && marker) fence = marker[1];
    else if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = '';
    if (!fence && !sections.length && !title && /^#\s+/.test(line)) {
      title = line.slice(1).trim();
      continue;
    }
    const heading = !fence && /^##\s+(.+)$/.exec(line);
    if (heading) {
      const name = heading[1].trim();
      sections.push({ title: name, id: handbookSlug(name), body: line });
    } else if (sections.length) sections[sections.length - 1].body += '\n' + line;
    else intro.push(line);
  }
  const readable = sections.filter((section) => section.title !== '目录');
  const body = intro.join('\n').trim();
  if (body || (title && !readable.length)) {
    let name = readable.length ? tr('引言') : title || fallbackTitle;
    while (readable.some((section) => section.id === handbookSlug(name))) name = tr('文档') + name;
    readable.unshift({ title: name, id: handbookSlug(name), body: '## ' + name + '\n\n' + body });
  }
  return readable;
}
export type HandbookLink =
  | { kind: 'anchor'; anchor: string }
  | { kind: 'document'; document: string; anchor: string }
  | { kind: 'external'; href: string }
  | { kind: 'disabled' };
export function handbookLink(
  current: string,
  href: string,
  available: ReadonlySet<string>,
): HandbookLink {
  if (/^https?:\/\//i.test(href)) {
    try {
      const url = new URL(href);
      if (!url.username && !url.password) return { kind: 'external', href: url.href };
    } catch {}
    return { kind: 'disabled' };
  }
  if (href.startsWith('#') && !href.startsWith('#/')) {
    try {
      return { kind: 'anchor', anchor: decodeURIComponent(href.slice(1)) };
    } catch {
      return { kind: 'disabled' };
    }
  }
  if (
    !href ||
    /^[a-z][a-z0-9+.-]*:/i.test(href) ||
    href.startsWith('/') ||
    href.startsWith('\\') ||
    href.includes('?')
  )
    return { kind: 'disabled' };
  try {
    const [path, fragment = ''] = href.split('#'),
      parts = current.split('/').slice(0, -1);
    for (const part of decodeURIComponent(path).split('/')) {
      if (part === '..') {
        if (!parts.length) return { kind: 'disabled' };
        parts.pop();
      } else if (part !== '.' && part) parts.push(part);
    }
    const document = parts.join('/');
    return available.has(document)
      ? { kind: 'document', document, anchor: decodeURIComponent(fragment) }
      : { kind: 'disabled' };
  } catch {
    return { kind: 'disabled' };
  }
}
