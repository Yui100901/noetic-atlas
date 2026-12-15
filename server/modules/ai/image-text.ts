import remarkParse from 'remark-parse';
import { unified } from 'unified';

export const markdownParser = unified().use(remarkParse);

/** The provider's text stream is never an image transport. Remove data URLs
 * even in plain text, code, or reference definitions that are not selected as
 * image attachments. Preserve alt text and do not mutate local Markdown. */
export function withoutInlineImages(value: string): string {
  // CommonMark also permits escaped punctuation and HTML entities in a
  // destination. Use decoded URLs and original offsets for those cases.
  if (value.includes('[') && /[\\&]/.test(value)) {
    const tree = markdownParser.parse(value);
    const chunks: string[] = [];
    let offset = 0;
    const visit = (node: typeof tree | (typeof tree.children)[number]) => {
      if ('url' in node && /^data:image\//i.test(node.url)) {
        const start = node.position?.start.offset;
        const end = node.position?.end.offset;
        if (start !== undefined && end !== undefined) {
          chunks.push(value.slice(offset, start), ('alt' in node && node.alt) || '[内嵌图片]');
          offset = end;
        }
      } else if ('children' in node) {
        for (const child of node.children) visit(child);
      }
    };
    visit(tree);
    if (offset) value = chunks.join('') + value.slice(offset);
  }
  return value.replace(/data:image\/[^\s,"'()<>\]]+,[^\s"'()<>\]]*/gi, '[内嵌图片]');
}
