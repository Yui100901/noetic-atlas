import { tr } from '../../shared/i18n/locale';
import { aiImportLimits, materialLimitMessage } from '../../../shared/ai/import-limits';
import type { SelectedDocument } from '../library/document-picker';
import { decodeAsset, fetchAsset } from '../../shared/media/asset-files';
import { interruptedPdfRequest, pdfDiagnostic } from '../../shared/media/pdf-diagnostics';
import {
  extractDocumentFiles,
  splitDocumentText,
  type DocumentFileOptions,
  type DocumentFilesResult,
} from './ai-document-files';

/** Locators originate in local extraction, never in model-generated prose. */
export async function extractLibrarySource(
  document: SelectedDocument,
  options: DocumentFileOptions = {},
): Promise<DocumentFilesResult> {
  if (document.format === 'pdf' && document.assetId) {
    const asset = await fetchAsset(document.assetId, options.signal).catch((error) => {
      if (interruptedPdfRequest(error)) throw new Error(pdfDiagnostic(error));
      throw error;
    });
    if (options.signal?.aborted) throw new DOMException(tr('已取消'), 'AbortError');
    const result = await extractDocumentFiles(
      [
        new File(
          [new Uint8Array(decodeAsset(asset)).buffer],
          document.fileName || `${document.title}.pdf`,
          { type: 'application/pdf' },
        ),
      ],
      options,
    );
    result.sourceName = document.title;
    result.sections = result.sections.map((section) => ({
      ...section,
      sourceName: document.title,
      sourceCitation: {
        documentId: document.id,
        versionId: document.contentVersion,
        title: document.title,
        relation: 'summarized',
        label: section.label || '',
        pageStart: section.pageStart,
        pageEnd: section.pageEnd,
        excerpt: section.text.slice(0, 500),
      },
    }));
    return result;
  }
  const limits = aiImportLimits(options.limits);
  const text = document.bodyMarkdown,
    bytes = new TextEncoder().encode(text).byteLength;
  if (!text.trim()) throw new Error(tr('资料没有可用于出题的正文。'));
  if (text.length > limits.sourceCharacters || bytes > limits.sourceMiB * 1024 * 1024)
    throw new Error(
      tr('资料正文超过当前配置的{0}，请缩小范围或调整AI材料限额。', materialLimitMessage(limits)),
    );
  let offset = 0;
  const sections = splitDocumentText(text).map((part, index) => {
    const start = offset;
    offset += part.length;
    return {
      text: part,
      sourceName: document.title,
      label: tr('{0} · 段落块{1}', document.title, index + 1),
      sourceCitation: {
        documentId: document.id,
        versionId: document.contentVersion,
        title: document.title,
        relation: 'summarized' as const,
        label: tr('段落块{0}', index + 1),
        startOffset: start,
        endOffset: offset,
        excerpt: part.slice(0, 500),
      },
    };
  });
  if (sections.length > limits.blocks)
    throw new Error(tr('资料超过当前配置的{0}块，请缩小范围。', limits.blocks));
  return {
    sections,
    sourceName: document.title,
    characters: text.length,
    bytes,
    files: 1,
    pages: 0,
    warnings: [],
  };
}
