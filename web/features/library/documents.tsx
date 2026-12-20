import { documentKindLabel, documentKindValue } from '../../shared/i18n/document-kind';
import { tr } from '../../shared/i18n/locale';
import { PdfIndexPanel, PdfTextSearch } from './pdf-index-panel';
import { replaceCurrentHashLocation } from '../../shared/lib/route-location';
import {DocumentRelatedQuestions} from './document-related-questions';
import { FormSaveBar } from '../../shared/ui/form-save-bar';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, BookOpen, Download, Edit3, FileText, FolderTree, Plus, Save, Trash2, Upload } from 'lucide-react';
import type { DocumentRecord } from '../../../shared/models/types';
import type { DocumentListItem } from '../../../shared/models/library';
import { DEFAULT_SETTINGS, MAX_DOCUMENT_UPLOAD_MIB } from '../../../shared/models/settings';
import { TagPicker } from '../../shared/ui/tag-picker';
import { idPath, localDate, qs, send, useDebounced, useResource } from '../../shared/lib/api';
import { Empty, ErrorNotice, Field, Loading, Markdown, MultiSelect, PageHeader, Pagination, Tags, useApp } from '../../shared/ui/components';
import { PdfAttachment } from '../../shared/media/asset-render';
import { decodeAsset, fetchAsset, uploadFile } from '../../shared/media/asset-files';
import { isNativeApp, saveGeneratedFile } from '@platform';
import { portableExportMarkdown } from '../../shared/export/export-download';
import { categoryPath, documentDetailPath, documentDomainIds, documentKinds } from '../../../shared/models/library';
import './documents.css';
import { MarkdownEditor } from '../../shared/ui/markdown-editor';
import type { ListPage } from '../../shared/lib/pagination';
import type { DocumentDraftState } from '../../../shared/models/document-drafts';
import { useDocumentDraft } from './use-document-draft';
import {documentHref,newDocumentHref,documentListLocation,documentReturnFromHash,readDocumentListLocation} from './document-navigation';
import { DocumentFilters } from './document-filters';

export function DocumentsPage() {
  const { bootstrap } = useApp();
  const [initial]=useState(()=>readDocumentListLocation(window.location.hash));
  const [search, setSearch] = useState(initial.search); const [collection, setCollection] = useState(initial.collection); const [kind, setKind] = useState(initial.kind); const [domainId,setDomainId]=useState(initial.domainId); const[categoryId,setCategoryId]=useState(initial.categoryId); const[tagId,setTagId]=useState(initial.tagId);const[format,setFormat]=useState(initial.format);
  const [page,setPage]=useState(initial.page),[pageSize,setPageSize]=useState(initial.pageSize);
  const [archived,setArchived]=useState(initial.status==='archived');
  const status=archived?'archived':undefined;
  const listLocation=documentListLocation({search,collection,kind,domainId,categoryId,tagId,format,page,pageSize,status});
  useEffect(()=>{replaceCurrentHashLocation(listLocation);},[listLocation]);
  const debouncedSearch = useDebounced(search), waiting = debouncedSearch !== search;
  const listUrl = `/api/documents/page?${qs({ search: debouncedSearch, collection, kind, domainId, categoryId, tagIds:tagId, format, page, pageSize, status })}`;
  const resource = useResource<ListPage<DocumentListItem>>(waiting ? null : listUrl);
  const current = !waiting && resource.dataUrl === listUrl, data = current ? resource.data : null;
  const error = waiting ? '' : resource.error;
  const safePage = data ? Math.min(data.page, Math.max(1, Math.ceil(data.total / pageSize))) : page;
  const loading = waiting || resource.loading || !current && !error || !!data && safePage !== page;
  useEffect(() => { if (data && !resource.loading && safePage !== page) setPage(safePage); }, [data, resource.loading, safePage, page]);
  const allKinds = useResource<string[]>(archived ? '/api/documents/kinds?status=archived' : '/api/documents/kinds'); const kinds=allKinds.data||[];
  return <><PageHeader eyebrow="READ, CONNECT, REMEMBER" title={tr('让书籍、笔记和思路各归其位。')} description={tr('按领域与细分类组织资料，书籍、笔记等内容类型独立于MD、PDF文件格式。分类和标签与题库共用，可持续扩展。')} actions={<><a className="button" href="#/taxonomy">{tr('管理领域与分类')}</a><a className="button primary" href={newDocumentHref(listLocation)}><Plus size={16} />{tr('新建 / 上传资料')}</a></>} />
    <PdfIndexPanel/>
    <DocumentFilters value={{search,collection,kind,domainId,categoryId,tagId,format}} kinds={kinds} bootstrap={bootstrap} onChange={patch=>{
      if(patch.search!==undefined)setSearch(patch.search);if(patch.collection!==undefined)setCollection(patch.collection);if(patch.kind!==undefined)setKind(patch.kind);if(patch.domainId!==undefined)setDomainId(patch.domainId);if(patch.categoryId!==undefined)setCategoryId(patch.categoryId);if(patch.tagId!==undefined)setTagId(patch.tagId);if(patch.format!==undefined)setFormat(patch.format);setPage(1);
    }}/>
    <div className="result-heading"><span>{loading ? tr('正在筛选…') : tr('共 {0} 份资料', data?.total ?? 0)}</span><button className="text-button" type="button" onClick={()=>{setArchived(!archived);setPage(1);setKind('');}}>{archived?tr('返回正常资料'):tr('已归档资料')}</button></div>
    {archived && <p className="muted">{tr('已归档资料仍保留原文和分类、标签关联。打开资料并恢复后可编辑或解除关联。')}</p>}
    {loading ? <Loading /> : error ? <ErrorNotice message={error} retry={resource.refresh} /> : data && <>{data.items.length ? <div className="document-grid">{data.items.map(document => <a key={document.id} href={documentHref(document.id,listLocation)} className="card document-card"><div className="document-icon">{(document.kind==='书籍'||document.kind==='Book')?<BookOpen size={20}/>:<FileText size={20} />}</div><div className="document-card-body"><div className="question-meta"><span>{documentKindLabel(document.kind)}</span><span className="badge">{document.format === 'pdf' ? 'PDF' : 'Markdown'}</span>{document.collection === 'personal' && <span className="badge personal">{tr('个人资料')}</span>}</div><h3>{document.title}</h3>{document.author&&<p className="library-author">{document.author}{document.publisher?` · ${document.publisher}`:''}{document.publishedYear?` · ${document.publishedYear}`:''}</p>}<div className="library-subjects">{documentDomainIds(document,bootstrap.categories).map(did=><span className="badge" key={did}>{bootstrap.domains.find(domain=>domain.id===did)?.name}</span>)}{document.categoryIds.slice(0,2).map(cid=><span key={cid}>{bootstrap.categories.find(category=>category.id===cid)?.name}</span>)}</div><p>{document.description || (document.format === 'pdf' ? document.fileName || tr('本地PDF资料') : document.excerpt)}</p><Tags ids={document.tagIds} max={3} /></div></a>)}</div> : <Empty title={tr('没有匹配的资料')} description={archived ? tr('没有符合条件的已归档资料，可调整筛选或返回正常资料。') : tr('调整搜索条件，或写下、上传一份新资料。')} />}<Pagination page={page} pageSize={pageSize} total={data.total} onPage={setPage} onPageSize={size=>{setPageSize(size);setPage(1);}} label={tr('资料库')}/></>}
  </>;
}
export function DocumentDetailPage({ id }: { id: string }) {
  const resource = useResource<DocumentRecord & { _archived?: boolean; contentVersion: string }>(`/api${documentDetailPath(id)}?includeArchived=true`); const { toast, reload,bootstrap } = useApp(); const [busy, setBusy] = useState(false);const returnTo=documentReturnFromHash(window.location.hash);
  const changeArchive = async () => {
    const current = resource.data;
    if (!current || busy) return;
    const restoring = !!current._archived;
    if (!confirm(restoring ? tr('恢复「{0}」到资料库？原文、分类与标签关联会保留。', current.title) : tr('归档「{0}」？可在资料库的“已归档资料”中恢复。', current.title))) return;
    setBusy(true);
    try {
      if (restoring) {
        await send(`/api/documents/${idPath(id)}/restore`, 'POST', { expectedUpdatedAt: current.updatedAt ?? null });
        toast(tr('资料已恢复，可编辑分类和标签'));
        resource.refresh();
      } else {
        await send(`/api/documents/${idPath(id)}?${qs({expectedUpdatedAt:current.updatedAt})}`, 'DELETE');
        toast(tr('资料已归档，可在资料库的“已归档资料”中恢复'));
        window.location.hash=returnTo;
      }
      reload();
    } catch (err) { toast((err as Error).message, true); }
    finally { setBusy(false); }
  };
  const download = async () => { if (!resource.data) return; setBusy(true); try { const doc = resource.data; if (doc.format === 'pdf' && doc.assetId) { const file = await fetchAsset(doc.assetId); await saveGeneratedFile(file.filename, decodeAsset(file), 'application/pdf'); } else await saveGeneratedFile(doc.fileName || `${doc.title}.md`, new Blob([await portableExportMarkdown(doc.bodyMarkdown)], { type: 'text/markdown' }), 'text/markdown'); } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); } };
  if (resource.loading) return <Loading />; if (resource.error || !resource.data) return <ErrorNotice message={resource.error || tr('资料不存在')} retry={resource.refresh} />; const document = resource.data;
  return <><a className="back-link" href={returnTo}><ArrowLeft size={15} />{tr('返回资料库')}</a><PageHeader eyebrow={`${documentKindLabel(document.kind)} · ${document.collection === 'personal' ? tr('个人资料') : tr('通用知识')}`} title={document.title} description={[document.author,document.publisher,document.publishedYear,tr('最近更新 {0}', localDate(document.updatedAt))].filter(Boolean).join(' · ')} actions={<><button className="button" disabled={busy} onClick={() => void download()}><Download size={15} />{isNativeApp() ? tr('保存 / 分享文件') : tr('下载文件')}</button>
    {document._archived ? <button className="button primary" disabled={busy} onClick={() => void changeArchive()}>{tr('恢复资料')}</button> : <>
    <a className="button" href={`#/sharing?tab=documents&document=${idPath(id)}`}>{tr('从本资料出题')}</a><a className="button" href={`#/questions/new?sourceDocument=${idPath(id)}&returnTo=${encodeURIComponent(window.location.hash)}`}>{tr('新增关联题目')}</a><a className="button" href={documentHref(id,returnTo,true)}><Edit3 size={15} />{tr('编辑资料')}</a><button className="button danger-text" disabled={busy} onClick={() => void changeArchive()}><Trash2 size={16} />{tr('归档资料')}</button></>}</>} />
    {document._archived && <p className="muted">{tr('这份资料已归档，仍保留原文和分类、标签关联。恢复后可编辑并解除关联。')}</p>}
    <div className="library-classification"><div className="library-subjects">{documentDomainIds(document,bootstrap.categories).map(did=><span key={did} className="badge">{bootstrap.domains.find(domain=>domain.id===did)?.name}</span>)}{document.categoryIds.map(cid=><span key={cid}>{categoryPath(bootstrap.categories.find(category=>category.id===cid)!,bootstrap.categories)}</span>)}</div>{document.description&&<p>{document.description}</p>}</div><article className="card reading-card"><Tags ids={document.tagIds} max={50} />{document.format === 'pdf' && document.assetId ? <><PdfIndexPanel assetId={document.assetId}/><PdfTextSearch assetId={document.assetId} hitHref={(page,q)=>`#/documents/${idPath(id)}/source?${new URLSearchParams({version:document.contentVersion,page:String(page),q,returnTo:window.location.hash})}`}/><PdfAttachment assetId={document.assetId} title={document.title} showDownload={false} /></> : <Markdown mathEnabled={document.mathEnabled}>{document.bodyMarkdown}</Markdown>}</article><DocumentRelatedQuestions documentId={id}/></>;
}
const blankDocument: DocumentDraftState = { mathEnabled:false, title: '', kind: '学习笔记', bodyMarkdown: '', collection: 'general', categoryIds: [], tagIds: [], domainIds:[],author:'',publisher:'',publishedYear:'',description:'',sourcePath: null, format: 'markdown', assetId: null, fileName: null };
const editableDocument = (document: DocumentRecord | DocumentDraftState): DocumentDraftState => ({
  mathEnabled:!!document.mathEnabled, title: document.title, kind: document.kind, bodyMarkdown: document.bodyMarkdown, collection: document.collection,
  categoryIds: document.categoryIds, tagIds: document.tagIds, domainIds: document.domainIds || [],
  author: document.author || '', publisher: document.publisher || '', publishedYear: document.publishedYear || '', description: document.description || '',
  sourcePath: document.sourcePath || null, format: document.format || 'markdown', assetId: document.assetId || null, fileName: document.fileName || null,
});
export function DocumentEditor({ id }: { id?: string }) {
  const resource = useResource<DocumentRecord>(id ? `/api${documentDetailPath(id)}` : null); const { bootstrap, toast, reload } = useApp();
  const [form, setForm] = useState<DocumentDraftState>(structuredClone(blankDocument)); const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState(false); const [error, setError] = useState('');
  const [loadedSource, setLoadedSource] = useState(!id);const returnTo=documentReturnFromHash(window.location.hash);
  useEffect(() => { if (id && !resource.loading) { if (resource.data) setForm(editableDocument(resource.data)); setLoadedSource(true); } }, [id, resource.loading, resource.data]);
  const settings = bootstrap.settings || DEFAULT_SETTINGS;
  const originalContent = useMemo(() => editableDocument(resource.data || blankDocument), [resource.data]);
  const formallyDirty = (Object.keys(originalContent) as (keyof DocumentDraftState)[]).some(key => {
    const original = originalContent[key], current = form[key];
    return Array.isArray(original) && Array.isArray(current) ? original.length !== current.length || original.some((value, index) => value !== current[index]) : original !== current;
  });
  const drafts = useDocumentDraft({ documentId: id, sourceUpdatedAt: resource.data?.updatedAt, state: form, restore: setForm, ready: loadedSource, delay: settings.autosaveDebounceMs, maximum: settings.maxDocumentDrafts });
  const unavailableSource = !!id && (!!resource.error || !!(resource.data as DocumentRecord & { _archived?: boolean } | null)?._archived);
  const blocked = !drafts.initialized || busy || uploading || drafts.publishing || drafts.leaving;
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; setError('');
    if (file.size > settings.maxDocumentMiB * 1024 * 1024) {
      setError(
        file.size > MAX_DOCUMENT_UPLOAD_MIB * 1024 * 1024
          ? tr('文件超过单份资料允许的 {0} MiB 上限。请拆分或压缩后再上传。', MAX_DOCUMENT_UPLOAD_MIB)
          : tr('文件超过当前 {0} MiB 上限。请拆分或压缩后再上传，或在「系统配置 → 文件资源 → 上传限制」调整上限。', settings.maxDocumentMiB),
      );
      return;
    }
    setUploading(true);
    try {
      const extension = file.name.split('.').pop()?.toLowerCase(); const title = file.name.replace(/\.[^.]+$/, '');
      if (extension === 'pdf') { const asset = await uploadFile(file); setForm(old => ({ ...old, title: old.title || title, format: 'pdf', assetId: asset.id, fileName: asset.filename, bodyMarkdown: '' })); }
      else if (extension === 'md' || extension === 'markdown') { const bodyMarkdown = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); if (bodyMarkdown.includes('\0')) throw new Error(tr('Markdown文件包含无效的二进制内容，请使用UTF-8文本文件。')); setForm(old => ({ ...old, title: old.title || title, format: 'markdown', assetId: null, fileName: file.name, bodyMarkdown })); }
      else throw new Error(tr('请选择.md、.markdown或.pdf文件。'));
      toast(tr('文件已读取，请检查内容后保存资料'));
    } catch (err) { setError((err as Error).message); } finally { setUploading(false); }
  };
  const saveDocument = async (asNew = false) => { if (!form.title.trim() || !form.kind.trim() || blocked) return; if (asNew && !confirm(tr('把当前内容另存为一份新资料？原资料保持不变。'))) return; setBusy(true); setError(''); try { const document = await drafts.publish(asNew); toast(asNew ? tr('已另存为新资料') : tr('资料已保存')); reload(); window.location.hash=documentHref(document.id,returnTo); } catch (err) { setError((err as Error).message); } finally { setBusy(false); } };
  const submit = async (event: FormEvent) => { event.preventDefault(); await saveDocument(); };
  if (id && !loadedSource) return <Loading />;
  if (resource.error && drafts.initialized && !drafts.hasDraft) return <ErrorNotice message={resource.error} retry={resource.refresh} />;
  return <><a className="back-link" href={id ? documentHref(id,returnTo) : returnTo}><ArrowLeft size={15} />{id?tr('返回资料详情'):tr('返回资料库')}</a><PageHeader eyebrow="DOCUMENT EDITOR" title={id ? tr('整理你的思路。') : tr('写下或上传一份知识。')} description={tr('支持Markdown文件、PDF与本地插图。编辑过程自动保存草稿，正式保存后进入资料库。')} />
    {drafts.picker}{drafts.status}
    {drafts.draftConflict && <div className="document-source-conflict" role="alert"><p>{tr('这份草稿已在其他页面修改或删除。当前输入仍保留，请另存为新草稿；不会覆盖其他页面内容。')}</p><div className="action-row"><button type="button" className="button" disabled={blocked || drafts.saving} onClick={() => void drafts.saveAsNewDraft().catch(() => undefined)}>{tr('另存为新草稿')}</button></div></div>}
    {(drafts.sourceConflict || unavailableSource) && <div className="document-source-conflict" role="alert">{tr('原资料已更新、归档或暂不可用，当前草稿仍保留。请核对后另存为新资料，避免覆盖原内容。')}{resource.error && <span>{tr('（{0}）', resource.error)}</span>}</div>}
    <fieldset className="document-editor-fieldset document-editor-content" disabled={blocked} aria-disabled={blocked}>
    <section className="card document-file-import"><div className="attachment-toolbar"><label className="button image-file-picker"><Upload size={15} />{uploading ? tr('正在读取…') : tr('上传 Markdown / PDF')}<input type="file" aria-label={tr('上传资料文件')} accept=".md,.markdown,.pdf,text/markdown,application/pdf" disabled={blocked} onChange={e => void readFile(e)} /></label><span className="muted">{tr('每份最多 {0} MiB；Markdown图片可通过下方插图上传。', settings.maxDocumentMiB)}</span>{form.format === 'pdf' && <button className="button" onClick={() => { if (confirm(tr('切换为Markdown编辑？当前PDF附件将不再关联本资料。'))) setForm(old => ({ ...old, format: 'markdown', assetId: null, fileName: null })); }}>{tr('改为Markdown')}</button>}</div></section>
    <form id="document-editor-form" className="editor-layout" onSubmit={submit}><section className="card form-stack editor-main">{error && <ErrorNotice message={error} />}<Field label={tr('资料标题 *')}><input required maxLength={300} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></Field>
      {form.format === 'pdf' && form.assetId ? <PdfAttachment assetId={form.assetId} title={form.title} /> : <MarkdownEditor mathEnabled={!!form.mathEnabled} onMathEnabledChange={mathEnabled=>setForm(old=>({...old,mathEnabled}))} value={form.bodyMarkdown} onChange={bodyMarkdown => setForm(old => ({ ...old, bodyMarkdown }))} maxImageMiB={settings.maxImageMiB} disabled={blocked} />}
      </section><aside className="card form-stack editor-aside"><h2 className="card-title">{tr('资料设置')}</h2><Field label={tr('资料类型')} hint={tr('类型表示内容用途，文件格式由上传文件决定。可输入自定义类型。')}><input required list="document-kind-options" value={documentKindLabel(form.kind)} onChange={event => setForm({ ...form, kind: documentKindValue(event.target.value) })} placeholder={tr('书籍 / 学习笔记 / 参考资料…')} /><datalist id="document-kind-options">{documentKinds.map(kind=><option key={kind} value={tr(kind)}/>)}</datalist></Field><Field label={tr('内容属性')}><select value={form.collection} onChange={event => setForm({ ...form, collection: event.target.value as DocumentRecord['collection'] })}><option value="general">{tr('通用知识')}</option><option value="personal">{tr('个人资料')}</option></select></Field><MultiSelect label={tr('所属领域')} options={bootstrap.domains} values={form.domainIds||[]} onChange={value=>{const categoryIds=form.categoryIds.filter(cid=>value.includes(bootstrap.categories.find(category=>category.id===cid)?.domainId||'')); const tagIds=form.tagIds.filter(tid=>{const tag=bootstrap.tags.find(item=>item.id===tid);return !tag?.domainId||value.includes(tag.domainId);});setForm({...form,domainIds:value,categoryIds,tagIds});}}/><MultiSelect label={tr('细分类')} options={bootstrap.categories.filter(category=>(form.domainIds||[]).includes(category.domainId)).map(category=>({id:category.id,name:`${bootstrap.domains.find(domain=>domain.id===category.domainId)?.name} / ${categoryPath(category,bootstrap.categories)}`}))} values={form.categoryIds} onChange={value => setForm({ ...form, categoryIds: value })} /><TagPicker label={tr('标签')} tags={bootstrap.tags} domains={bootstrap.domains} domainIds={form.domainIds||[]} values={form.tagIds} onChange={value => setForm({ ...form, tagIds: value })} /><Field label={tr('作者 / 编者')}><input maxLength={300} value={form.author||''} onChange={event=>setForm({...form,author:event.target.value})}/></Field><Field label={tr('出版社 / 来源机构')}><input maxLength={300} value={form.publisher||''} onChange={event=>setForm({...form,publisher:event.target.value})}/></Field><Field label={tr('出版年份 / 版本')}><input maxLength={40} value={form.publishedYear||''} onChange={event=>setForm({...form,publishedYear:event.target.value})} placeholder={tr('如2025、第3版')}/></Field><Field label={tr('资料简介')}><textarea rows={3} maxLength={5000} value={form.description||''} onChange={event=>setForm({...form,description:event.target.value})}/></Field><a className="button feature-entry" href="#/taxonomy"><FolderTree size={16} />{tr('管理领域、分类与标签')}</a></aside></form>
  </fieldset><FormSaveBar form="document-editor-form" label={tr('资料保存操作')} dirty={formallyDirty} busy={busy || drafts.publishing} disabled={blocked || unavailableSource || drafts.sourceConflict} status={error ? tr('保存未完成，请检查表单提示') : drafts.draftConflict || drafts.sourceConflict || unavailableSource ? tr('当前内容已保留，请先处理冲突') : formallyDirty ? tr('资料有未正式保存的修改，草稿会自动保存') : id ? tr('资料内容已保存') : tr('新资料尚未正式保存')} saveLabel={tr('保存资料')}><button className="button" type="button" disabled={blocked || drafts.saving} onClick={() => void drafts.saveNow().catch(() => undefined)}><Save size={15}/>{tr('保存草稿')}</button>{(drafts.sourceConflict || unavailableSource || drafts.draftConflict) && <button className="button" type="button" disabled={blocked} onClick={() => void saveDocument(true)}>{tr('另存为新资料')}</button>}</FormSaveBar></>;
}
