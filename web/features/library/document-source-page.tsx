import { tr } from '../../shared/i18n/locale';
import { documentHref } from './document-navigation';
import { searchReturnTarget } from '../search/search-navigation';
import { useCallback, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { DocumentSourceView } from '../../../shared/models/document-citations';
import { idPath, useResource } from '../../shared/lib/api';
import { ErrorNotice, Loading, PageHeader } from '../../shared/ui/components';
import MarkdownRenderer from '../../shared/ui/markdown-renderer';
import { PdfSourceReader } from '../../shared/media/pdf-source-reader';
import { contentReturn } from '../../shared/lib/content-navigation';
import { sourceLocation } from './source-navigation';
import { DocumentRelatedQuestions } from './document-related-questions';
import { PdfIndexPanel, PdfTextSearch } from './pdf-index-panel';
import './document-sources.css';

export function DocumentSourcePage({ id }: { id: string }) {
  const params = new URLSearchParams(window.location.hash.split('?')[1] || ''),
    version = params.get('version') || '',
    [location] = useState(() => sourceLocation(params));
  const resource = useResource<DocumentSourceView>(
    /^[a-f0-9]{64}$/.test(version) ? `/api/documents/${idPath(id)}/versions/${version}` : null,
  );
  const [page, setPage] = useState(location.page),
    back = searchReturnTarget(window.location.hash) || contentReturn(params.get('returnTo'));
  const [query, setQuery] = useState(params.get('q') || ''),
    [targetPage, setTargetPage] = useState(location.page);
  const changePage = useCallback((value: number) => {
    setPage(value);
    const hash = window.location.hash,
      [path, query] = hash.split('?');
    const next = new URLSearchParams(query || '');
    next.set('page', String(value));
    history.replaceState(history.state, '', path + '?' + next);
  }, []);
  if (resource.loading) return <Loading />;
  if (!resource.data || resource.error)
    return (
      <>
        <a className="back-link" href={back}>
          <ArrowLeft size={15} />
          {tr('返回来源页面')}
        </a>
        <ErrorNotice
          message={resource.error || tr('原文版本链接无效，请从题目的原文出处重新打开')}
          retry={resource.refresh}
        />
      </>
    );
  const source = resource.data,
    changed = source.currentVersionId !== source.versionId;
  return (
    <div className="source-reader">
      <a className="back-link" href={back}>
        <ArrowLeft size={15} />
        {tr('返回来源页面')}
      </a>
      <PageHeader
        eyebrow={tr('SOURCE READER · 原文核对')}
        title={source.title}
        description={tr(
          '{0} · 引用版本 {1}',
          source.format === 'pdf' ? tr('PDF文件页码') : tr('Markdown原文段落'),
          source.versionId.slice(0, 8),
        )}
      />
      {(changed || source.archived) && (
        <div className="notice info source-version-note">
          {source.archived
            ? tr('原资料已归档或移除，正在显示保存的引用版本。')
            : tr('教材正文已有更新，正在显示题目引用时的版本，未替换为新版。')}
        </div>
      )}
      <div className="source-reader-actions">
        {!source.archived && (
          <a className="button" href={documentHref(id)}>
            {tr('查看当前资料与全部关联题')}
          </a>
        )}
      </div>
      <article className="card reading-card">
        {source.format === 'pdf' && source.assetId && (
          <>
            <PdfIndexPanel assetId={source.assetId} />
            <PdfTextSearch
              assetId={source.assetId}
              initialQuery={query}
              onHit={(number, search) => {
                setTargetPage(number);
                setQuery(search);
                changePage(number);
                const [path, raw] = window.location.hash.split('?');
                const params = new URLSearchParams(raw);
                params.set('q', search);
                history.replaceState(history.state, '', path + '?' + params);
              }}
            />
          </>
        )}
        {source.format === 'pdf' && source.assetId ? (
          <PdfSourceReader
            assetId={source.assetId}
            initialPage={location.page}
            onPage={changePage}
            targetPage={targetPage}
            searchQuery={query}
          />
        ) : (
          <MarkdownRenderer mathEnabled={source.mathEnabled} sourceRange={location.range}>
            {source.bodyMarkdown}
          </MarkdownRenderer>
        )}
      </article>
      <DocumentRelatedQuestions
        key={`${id}:${version}`}
        documentId={id}
        versionId={version}
        pageNumber={source.format === 'pdf' ? page : undefined}
      />
    </div>
  );
}
