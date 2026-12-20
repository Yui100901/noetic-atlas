import { systemText, locale, tr } from '../../shared/i18n/locale';
import { documentKindLabel } from '../../shared/i18n/document-kind';
import { studySetTitle, studySetDescription } from '../../shared/i18n/study-labels';
import { useState } from 'react';
import { ArrowRight, BookOpen, ClipboardList, FileText, FolderTree, Globe2, LibraryBig, Search, StickyNote, Tag, X } from 'lucide-react';
import type { SearchItem, SearchResponse } from '../../../shared/models/search';
import { qs, useResource } from '../../shared/lib/api';
import { Empty, ErrorNotice, Field, Loading, PageHeader, Pagination, useApp } from '../../shared/ui/components';
import { readSearchState, searchHighlights, searchHref, searchInputError, searchResultHref, searchResultLabels, searchTypeLabels, searchTypes, type SearchState } from './search-navigation';
import './search.css';

const icons = { question: LibraryBig, paper: ClipboardList, document: FileText, note: StickyNote, domain: Globe2, category: FolderTree, tag: Tag };
const statusLabels: Record<string, string> = { get published() { return tr('已发布'); }, get pending() { return tr('待审核'); }, get draft() { return tr('草稿'); }, get archived() { return tr('已归档'); } };
function Highlight({ text, query }: { text: string; query: string }) {
  return <>{searchHighlights(text, query).map((part, index) => part.matched ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</>;
}

function SearchResult({ item, state }: { item: SearchItem; state: SearchState }) {
  const { bootstrap } = useApp(), Icon = icons[item.type], target = searchResultHref(item.href, state);
  const domains = item.domainIds.map(id => bootstrap.domains.find(domain => domain.id === id)?.name).filter(Boolean);
  const title = (item.type === 'paper' ? studySetTitle(item) : item.title) || item.id;
  const excerpt = item.type === 'paper' ? studySetDescription({ id: item.id, description: item.excerpt }) : item.excerpt;
  return <li className={`unified-result result-${item.type}`}>
    <span className="unified-result-icon"><Icon size={20} aria-hidden="true" /></span>
    <div className="unified-result-content"><div className="unified-result-meta"><span className="badge">{searchResultLabels[item.type]}</span>{item.documentKind && <span><Highlight text={documentKindLabel(item.documentKind)} query={state.q} /></span>}{item.status && item.status !== 'published' && <span className={`badge search-status-${item.status}`}>{statusLabels[item.status] || item.status}</span>}{domains.length > 0 && <span>{domains.join(' · ')}</span>}{item.updatedAt && <time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleDateString(locale())}</time>}</div>
      <h2>{target ? <a href={target}><Highlight text={title} query={state.q} /></a> : <Highlight text={title} query={state.q} />}</h2>
      {item.description && !['题集', '知识题目', '知识领域', '知识分类', '知识标签'].includes(item.description) && <p className="unified-result-description"><Highlight text={systemText(item.description)} query={state.q} /></p>}
      {item.pdfHits?.map(hit=><p className="unified-result-excerpt" key={hit.pageNumber}><a href={searchResultHref(hit.href,state)||undefined}>{tr('第{0}页 ·', hit.pageNumber)} <Highlight text={hit.excerpt} query={state.q}/></a></p>)}
      {excerpt && <p className="unified-result-excerpt"><Highlight text={excerpt} query={state.q} /></p>}
      <div className="unified-result-footer"><code title={item.id}><Highlight text={item.id} query={state.q} /></code>{item.matchIn === 'reference' && <span className="search-reference-note">{tr('匹配参考答案或解析，打开后查看')}</span>}{item.partId && <span>{tr('组合小题笔记')}</span>}{target && <a className="unified-result-open" href={target} aria-label={tr('打开{0}：{1}', searchResultLabels[item.type], title)}>{tr('打开')}<ArrowRight size={14} /></a>}</div>
    </div>
  </li>;
}

export function UnifiedSearchPage({ hash }: { hash: string }) {
  const state = readSearchState(hash), [draft, setDraft] = useState(state.q), [inputError, setInputError] = useState('');
  const validation = searchInputError(state.q), hasQuery = !!state.q.trim();
  const listUrl = hasQuery && !validation ? `/api/search?${qs({ ...state })}` : null;
  const result = useResource<SearchResponse>(listUrl);
  const current = !!listUrl && result.dataUrl === listUrl, data = current ? result.data : null;
  const loading = result.loading || !current && !result.error;
  const update = (change: Partial<SearchState>) => { window.location.hash = searchHref({ ...state, ...change }); };
  const submit = () => { const error = searchInputError(draft); setInputError(error); if (!error) update({ q: draft.trim(), page: 1 }); };
  const counts = data?.counts;
  return <div className="unified-search-page"><PageHeader eyebrow="SEARCH YOUR KNOWLEDGE" title={tr('让相关的知识，一起出现。')} description={tr('统一查找题目、题集、学习资料、笔记及知识归类。')} />
    <form className="card unified-search-form" role="search" aria-label={tr('搜索内容')} onSubmit={event => { event.preventDefault(); submit(); }}><label className="unified-search-input"><Search size={20} aria-hidden="true" /><span className="sr-only">{tr('搜索关键词')}</span><input type="search" maxLength={100} value={draft} onChange={event => { setDraft(event.target.value); setInputError(''); }} placeholder={tr('输入关键词或题号，空格分隔多个词')} autoComplete="off" />{draft && <button type="button" className="icon-button" aria-label={tr('清空搜索关键词')} onClick={() => { setDraft(''); setInputError(''); }}><X size={16} /></button>}</label><button className="button primary" type="submit"><Search size={16} />{tr('搜索')}</button></form>
    {(inputError || validation) && <ErrorNotice message={inputError || validation} />}
    <div className="unified-search-controls"><div className="unified-search-types" role="tablist" aria-label={tr('搜索结果类型')}>{(['all', ...searchTypes] as const).map(type => <button type="button" role="tab" key={type} aria-selected={state.type === type} onClick={() => update({ type, page: 1 })}>{type === 'all' ? tr('全部') : searchTypeLabels[type]}<span>{hasQuery && counts ? (type === 'all' ? data!.totalAll : counts[type]).toLocaleString(locale()) : '—'}</span></button>)}</div>
      <div className="unified-search-filters"><label className="unified-search-unpublished"><input type="checkbox" checked={state.includeUnpublished} onChange={event => update({ includeUnpublished: event.target.checked, page: 1 })} />{tr('包含未发布题目')}</label><Field label={tr('结果排序')}><select value={state.sort} onChange={event => update({ sort: event.target.value === 'updatedAt' ? 'updatedAt' : 'relevance', page: 1 })}><option value="relevance">{tr('按相关度')}</option><option value="updatedAt">{tr('按更新时间')}</option></select></Field></div>
    </div>
    {!hasQuery ? <section className="card unified-search-welcome"><BookOpen size={29} /><h2>{tr('从一个关键词开始')}</h2><p>{tr('可以搜索题号、知识术语、资料内容或自己的学习笔记。多个关键词使用空格分隔，结果需要同时匹配，最多8个词。')}</p><div>{searchTypes.map(type => { const Icon = icons[type]; return <span key={type}><Icon size={15} />{searchTypeLabels[type]}</span>; })}</div></section>
      : validation ? null : loading ? <Loading text={tr('正在查找相关内容…')} /> : result.error ? <ErrorNotice message={result.error} retry={result.refresh} /> : data && <>
        <div className="unified-search-summary" role="status" aria-label={tr('搜索结果统计')}><p>{state.type === 'all' ? tr('“{0}”共 {1} 条结果', data.query, data.total.toLocaleString(locale())) : tr('“{0}”在{1}中有 {2} 条结果', data.query, searchTypeLabels[state.type], data.total.toLocaleString(locale()))}{state.type !== 'all' && <span className="muted"> {tr('· 全部类型 {0} 条', data.totalAll.toLocaleString(locale()))}</span>}</p>{state.includeUnpublished && <span className="badge">{tr('含待审核及草稿题目')}</span>}</div>
        {data.items.length ? <ul className="card unified-search-results" aria-label={tr('统一搜索结果')}>{data.items.map(item => <SearchResult key={item.key} item={item} state={state} />)}</ul> : <Empty title={data.total ? tr('这一页没有结果') : tr('没有找到匹配的内容')} description={data.total ? tr('可以返回第一页继续查看。') : tr('尝试更短的关键词、减少同时匹配的词，或切换内容类型。')} actions={<div className="unified-empty-actions">{state.page > 1 && <button className="button" onClick={() => update({ page: 1 })}>{tr('返回第一页')}</button>}{state.type !== 'all' && <button className="button" onClick={() => update({ type: 'all', page: 1 })}>{tr('查看全部类型')}</button>}</div>} />}
        <Pagination page={state.page} pageSize={state.pageSize} total={data.total} onPage={page => update({ page })} onPageSize={pageSize => update({ pageSize, page: 1 })} label={tr('搜索结果')} />
      </>}
    <details className="unified-search-scope"><summary>{tr('搜索范围与使用说明')}</summary><ul><li>{tr('题目覆盖题干、组合小题、参考答案和解析。参考内容只用于匹配，不在搜索结果中直接展开。')}</li><li>{tr('题集检索名称与介绍；Markdown资料检索正文及资料信息，PDF检索资料信息及已建立索引的文本页面，可跳转到匹配原文。扫描件需要先进行OCR，未建立索引的资料仍只检索资料信息。')}</li><li>{tr('学习笔记包含整题及组合小题的笔记；点击结果可打开相应内容，并通过“返回搜索结果”恢复筛选和页码。')}</li><li>{tr('默认搜索已发布题目和有效内容。勾选后加入待审核、草稿题目；归档内容、作答回答、编辑草稿和AI配置不在搜索范围。')}</li><li>{tr('忽略英文大小写及全角／半角差异；空格分词按同时匹配处理，不支持正则或通配表达式。所有检索都在本机完成。')}</li></ul></details>
  </div>;
}
