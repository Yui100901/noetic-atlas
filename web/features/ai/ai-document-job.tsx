import { tr } from '../../shared/i18n/locale';
import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import type { AiDocumentBlock, AiDocumentImportResult, AiDocumentJob } from '../../../shared/ai/ai-document';
import type { QuestionInput } from '../../../shared/models/types';
import { ApiError, idPath, request, send } from '../../shared/lib/api';
import { PAGE_SIZES } from '../../shared/lib/pagination';
import { Empty, ErrorNotice, Pagination, SearchBox, useApp } from '../../shared/ui/components';
import { AiProgressPanel, aiFailureMessage, useAiProgress } from './ai-progress';
import { AiDocumentBlockCard, type AiDocumentPreviewEdit } from './ai-document-preview';
import { useAiWorkspaceDraft } from './use-ai-workspace-draft';
import { useAiDraftSession } from './ai-workspace-draft-context';
import { documentPreviewDraft, draftNumber, draftString, draftStrings, previewDraftEdit, previewDraftMatches, type DocumentPreviewDraftEdit } from './ai-document-draft-state';
import { useImportDedup } from '../../shared/lib/use-import-dedup';
import { ImportDedupReview } from '../../shared/ui/import-dedup-review';
import { ImportDedupToggle } from '../../shared/ui/import-dedup-toggle';
import { useTaskDetachable } from '../tasks/use-task-detachable';

const phaseLabels: Record<string, string> = { get pending() { return tr('待处理'); }, get running() { return tr('处理中'); }, get completed() { return tr('已完成'); }, get failed() { return tr('失败'); }, get cancelled() { return tr('已取消'); } };
export function AiDocumentJobPanel({ job, onChange, onClose, onSettled }: { job: AiDocumentJob; onChange: (job: AiDocumentJob) => void; onClose: () => void; onSettled?: () => void }) {
  const { toast, reload } = useApp(), progress = useAiProgress(), session = useAiDraftSession();
  const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [selected, setSelected] = useState<string[]>(job.blocks.map(block => block.id));
  const [search, setSearch] = useState(''), [onlyFailed, setOnlyFailed] = useState(false), [expanded, setExpanded] = useState('');
  const [edits, setEdits] = useState<Record<string, DocumentPreviewDraftEdit>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState<string | { added: number; reused: number; updated: number }>('');
  const [round, setRound] = useState<{ current: number; total: number; label: string } | null>(null);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(20);
  const dedup = useImportDedup(JSON.stringify([job.id, job.updatedAt, selected, edits]));
  const accepted=useTaskDetachable(operation=>operation===`/api/ai/document-jobs/${idPath(job.id)}/import-preview`||operation===`/api/ai/document-jobs/${idPath(job.id)}/import`,busy);
  const draft = useAiWorkspaceDraft({ kind: 'document-job', contextId: job.id, state: { selected, search, onlyFailed, expanded, edits, page, pageSize }, busy, detachable:progress.detachable||accepted,
    hasContent: Object.keys(edits).length > 0 || !!search || onlyFailed || !!expanded || selected.length !== job.blocks.length || page !== 1 || pageSize !== 20,
    restore: value => { setSelected(draftStrings(value.selected).filter(id => job.blocks.some(block => block.id === id))); setSearch(draftString(value.search)); setOnlyFailed(value.onlyFailed === true); setExpanded(draftString(value.expanded)); setEdits(documentPreviewDraft(value.edits)); setPage(Math.max(1, draftNumber(value.page, 1))); const size = draftNumber(value.pageSize, 20); setPageSize((PAGE_SIZES as readonly number[]).includes(size) ? size : 20); setError(''); setNotice(''); }
  });
  const filtered = job.blocks.filter(block => (!onlyFailed || block.planStatus === 'failed' || block.planStatus === 'cancelled' || block.generationStatus === 'failed' || block.generationStatus === 'cancelled') && `${block.label} ${block.title} ${block.summary} ${block.topics.join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)), safePage = Math.min(page, pages);
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const paging = { page: safePage, pageSize, total: filtered.length, items: filtered.slice((safePage - 1) * pageSize, safePage * pageSize), onPage: setPage, onPageSize: (size: number) => { setPageSize(size); setPage(1); } };
  const stale = Object.entries(edits).filter(([id, edit]) => !previewDraftMatches(edit, job.blocks.find(block => block.id === id)));
  const staleIds = new Set(stale.map(([id]) => id));
  const chosen = job.blocks.filter(block => selected.includes(block.id));
  const fresh = chosen.filter(block => block.planStatus === 'completed' && ['pending', 'cancelled', 'running'].includes(block.generationStatus) && !block.importedQuestionIds.length);
  const retry = chosen.filter(block => block.planStatus === 'completed' && block.generationStatus === 'failed' && !block.importedQuestionIds.length);
  const importable = chosen.filter(block => block.generationStatus === 'completed' && !block.importedQuestionIds.length && block.questions.length > 0 && !staleIds.has(block.id));
  const refresh = async () => { const value = await request<AiDocumentJob>(`/api/ai/document-jobs/${idPath(job.id)}`); onChange(value); return value; };
  async function process(stage: 'plan' | 'generate', retryFailed = false) {
    const status = (block: AiDocumentBlock) => stage === 'plan' ? block.planStatus : block.generationStatus;
    const targets = chosen.filter(block => !block.importedQuestionIds.length && (stage !== 'generate' || block.planStatus === 'completed') && (retryFailed ? status(block) === 'failed' : ['pending', 'cancelled', 'running'].includes(status(block))));
    if (!targets.length) { setError(tr('请选择符合当前操作的知识块。已成功的批次不会重复提交。')); return; }
    const remaining = job.maxQuestions - job.questionCount;
    const requested = (block: AiDocumentBlock) => block.generationQuestionLimit || job.questionsPerBlock;
    const requiresAllocation = stage === 'generate' && targets.reduce((sum, block) => sum + requested(block), 0) > remaining;
    const allocated = stage === 'generate' ? Math.min(job.questionsPerBlock, Math.floor(remaining / targets.length)) : undefined;
    if (stage === 'generate' && (allocated || 0) < 1) { setError(tr('选中{0}块至少需要{1}题预算，任务仅剩{2}题。请减少选中知识块后继续。', targets.length, targets.length, remaining)); return; }
    setBusy(true); setError(''); setNotice(''); let latest = job, completedRounds = 0;
    try {
      await draft.runBusy(async () => {
        setRound({current:1,total:targets.length,label:targets[0].title||targets[0].label});
        const bodies=targets.map(block=>({ blockIds: [block.id], ...(retryFailed || status(block) === 'cancelled' ? { retryFailed: true } : {}), ...(stage === 'generate' ? { questionsPerBlock: requiresAllocation ? Math.min(requested(block), allocated!) : requested(block) } : {}) }));
        latest=await progress.runSteps<AiDocumentJob>(`/api/ai/document-jobs/${idPath(job.id)}/${stage}`,bodies,(value,index)=>{
          onChange(value);completedRounds=index+1;
          const next=targets[index+1];if(next)setRound({current:index+2,total:targets.length,label:next.title||next.label});
        });
        completedRounds=targets.length;onChange(latest);
      });
      const failed = latest.blocks.filter(block => targets.some(target => target.id === block.id) && (stage === 'plan' ? block.planStatus !== 'completed' : block.generationStatus !== 'completed')).length;
      setNotice(tr('本轮已处理{0}块，{1}块成功{2}。{3}', completedRounds, completedRounds - failed, failed ? tr('、{0}块未完成。下方保留具体原因，可单独重试', failed) : '', stage === 'plan' ? tr('请根据章节摘要选择需要出题的知识块。') : tr('预览尚未进入题库，请核对后确认导入。')));
    } catch (reason) {
      if(!mounted.current)return;
      setError(aiFailureMessage(reason));
      setNotice(tr('本轮已停止，成功批次保留，可重新打开任务继续。{0}', completedRounds ? tr('本轮已完成{0}次分块请求。', completedRounds) : ''));
      try { await refresh(); } catch { /* Keep the original operation error. */ }
    } finally { if(mounted.current){setBusy(false); setRound(null); onSettled?.();} }
  }
  async function importSelected() {
    setError('');
    try {
      const entries = importable.map(block => {
        const edit = edits[block.id];
        const parsed: unknown = edit ? JSON.parse(edit.json) : block.questions;
        if (!Array.isArray(parsed) || parsed.some(question => !question || typeof question !== 'object' || typeof question.title !== 'string' || typeof question.type !== 'string')) throw new Error(tr('{0}的预览应为题目JSON数组，请先修正。', block.title || block.label));
        const questions = edit ? parsed.filter((_, index) => edit.selected.includes(index)) : parsed;
        return { blockId: block.id, questions: questions as QuestionInput[] };
      }).filter(entry => entry.questions.length > 0);
      const count = entries.reduce((sum, entry) => sum + entry.questions.length, 0);
      if (!count) throw new Error(tr('请在已生成知识块中至少选择一道题。'));
      setBusy(true); setNotice('');
      await draft.runBusy(async () => {
        const body = { confirmed: true, blockIds: entries.map(entry => entry.blockId), questions: entries };
        if (dedup.enabled && !dedup.preview) { await dedup.prepare(`/api/ai/document-jobs/${idPath(job.id)}/import-preview`, body, entries.flatMap(entry => entry.questions)); return; }
        if (dedup.enabled && dedup.unresolved) throw new Error(tr('请先核对相似题并选择处理方式。'));
        const result = await send<AiDocumentImportResult>(`/api/ai/document-jobs/${idPath(job.id)}/import`, 'POST', { ...body, dedup: dedup.options });
        dedup.clear(); onChange(result.job); setEdits(values => Object.fromEntries(Object.entries(values).filter(([id]) => !entries.some(entry => entry.blockId === id)))); setNotice({ added: result.added, reused: result.reused || 0, updated: result.updated || 0 }); toast(tr('已完成题目导入')); reload(); onSettled?.();
      });
    } catch (reason) { setError(aiFailureMessage(reason)); dedup.clear(); } finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm(tr('删除此教材任务及保存的提取正文、未导入预览？已经导入的题目和AI处理记录保留。'))) return;
    setBusy(true); setError('');
    try { await draft.runBusy(async () => { await send(`/api/ai/document-jobs/${idPath(job.id)}`, 'DELETE'); try { await draft.clear(); } catch (reason) { if (!(reason instanceof ApiError) || reason.status !== 404) throw reason; } onClose(); toast(tr('教材任务已删除')); }); }
    catch (reason) { setError(aiFailureMessage(reason)); setBusy(false); }
  }
  const linkSources=async()=>{
    if(!confirm(tr('将尚未关联的任务正文保存为资料库教材摘录，并关联本任务已经导入且仍存在的题目？原PDF不会随文字摘录保存。')))return;
    setBusy(true);setError('');try{await draft.runBusy(async()=>{const result=await send<{job:AiDocumentJob;linked:number;skipped:number}>(`/api/ai/document-jobs/${idPath(job.id)}/link-sources`,'POST',{confirmed:true,expectedUpdatedAt:job.updatedAt});onChange(result.job);reload();setNotice(tr('已保存教材摘录并关联{0}道已有题目。{1}', result.linked, result.skipped?tr('跳过{0}道已修改或已删除题目，可在编辑中手动核对关联。', result.skipped):''));});}catch(reason){setError(aiFailureMessage(reason));}finally{setBusy(false);}
  };
  const close = () => { if (session) void session.transition(onClose); else void draft.saveNow().then(onClose).catch(reason => setError(aiFailureMessage(reason))); };
  if (!draft.ready) return draft.controls;
  return <section className="card ai-tools form-stack ai-document-current" aria-label={tr('教材分批任务')}>
    {draft.controls}
    <div className="list-toolbar"><div><h2>2. {job.sourceName}</h2><p className="muted">{tr('总结{0}/{1}块 · 生成{2}/{3}题 · 已导入{4}题{5}', job.plannedBlocks, job.blockCount, job.questionCount, job.maxQuestions, job.importedCount, job.failedBlocks ? tr(' · {0}块有失败', job.failedBlocks) : '')}</p></div><div className="ai-document-actions">{job.blocks.some(block=>!block.sourceCitation)&&<button className="button" disabled={busy} onClick={()=>void linkSources()}>{tr('保存原文并关联题目')}</button>}<button className="button" disabled={busy} onClick={() => { setError(''); void refresh().catch(reason => setError(aiFailureMessage(reason))); }}><RefreshCw size={15} />{tr('刷新')}</button><button className="button" disabled={busy&&!progress.detachable&&!accepted} onClick={close}><X size={15} />{tr('收起任务')}</button><button className="button danger" disabled={busy} onClick={() => void remove()}><Trash2 size={15} />{tr('删除任务')}</button></div></div>
    {job.taxonomyUnavailable && <p className="notice warning" role="status">{tr('原任务分类或标签已失效。新增题目和新保存的教材摘录将暂不归类，已有内容不变。导入后可在待审核列表或资料库中调整分类与标签。')}</p>}
    <p className="muted">{tr('每块最多{0}题，总预算{1}题。选择多块时按剩余预算均摊，材料不足可少于上限。处理一块保存一块，离开后从任务列表继续。', job.questionsPerBlock, job.maxQuestions)}</p>
    <div className="ai-document-toolbar"><SearchBox value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder={tr('查找章节、知识点或来源')} /><label className="check-row"><input type="checkbox" checked={onlyFailed} onChange={event => { setOnlyFailed(event.target.checked); setPage(1); }} />{tr('仅看失败／取消')}</label></div>
    <ImportDedupToggle enabled={dedup.enabled} onChange={dedup.setEnabled} disabled={busy}/><div className="ai-document-actions"><button className="button" disabled={busy} onClick={() => setSelected(job.blocks.map(block => block.id))}>{tr('选择全部{0}块', job.blockCount)}</button><button className="button" disabled={busy} onClick={() => setSelected(filtered.map(block => block.id))}>{tr('选择当前筛选结果')}</button><button className="button" disabled={busy} onClick={() => setSelected([])}>{tr('清空选择')}</button><span className="muted">{tr('已选{0}块 · 跨页保留', selected.length)}</span></div>
    <div className="ai-document-actions"><button className="button primary" disabled={busy || !chosen.some(block => ['pending', 'cancelled', 'running'].includes(block.planStatus))} onClick={() => void process('plan')}><Sparkles size={15} />{tr('AI总结选中知识块')}</button><button className="button" disabled={busy || !chosen.some(block => block.planStatus === 'failed')} onClick={() => void process('plan', true)}><RefreshCw size={15} />{tr('重试失败总结')}</button><button className="button primary" disabled={busy || !fresh.length} onClick={() => void process('generate')}><Sparkles size={15} />{tr('为选中知识块生成题目（{0}块）', fresh.length)}</button><button className="button" disabled={busy || !retry.length} onClick={() => void process('generate', true)}><RefreshCw size={15} />{tr('重试失败出题（{0}块）', retry.length)}</button><button className="button" disabled={busy || !importable.length || !!dedup.unresolved} onClick={() => void importSelected()}><Check size={15} />{tr('{0}（{1}块）', dedup.preview ? tr('确认导入已核对题目') : dedup.enabled?tr('查重并准备导入'):tr('确认导入（不查重）'), importable.length)}</button></div>
    {fresh.length * job.questionsPerBlock > job.maxQuestions - job.questionCount && <p className="notice">{tr('当前剩余预算{0}题，将在{1}个待出题块间均摊，每块最多{2}题；已成功批次不重复提交。', job.maxQuestions - job.questionCount, fresh.length, Math.min(job.questionsPerBlock, Math.floor((job.maxQuestions - job.questionCount) / Math.max(1, fresh.length))))}</p>}
    {round && !progress.progress.taskId && <div className="ai-document-round" role="status"><strong>{tr('正在{0}/{1}轮：{2}', round.current, round.total, round.label)}</strong><progress aria-label={tr('教材分批总进度')} max={round.total} value={round.current - 1} /></div>}
    <AiProgressPanel value={progress.progress} cancel={progress.cancel} />
    {error && <ErrorNotice message={error} />}{notice && <div className="notice info" role="status">{typeof notice === 'string' ? notice : <>{tr('已新增{0}道待审核题，复用{1}题，覆盖{2}题。', notice.added, notice.reused, notice.updated)} <a href="#/questions/review">{tr('前往待审核')}</a></>}</div>}
    {dedup.enabled && dedup.preview && <ImportDedupReview preview={dedup.preview} decisions={dedup.decisions} onChange={dedup.setDecisions} readIncoming={dedup.readIncoming} disabled={busy} />}
    {stale.map(([id, edit]) => <section className="notice warning form-stack" key={id} aria-label={tr('知识块 {0} 草稿冲突', id)}><strong>{tr('{0}：旧预览编辑与当前任务不一致', job.blocks.find(block => block.id === id)?.label || id)}</strong><p>{tr('该块可能已重新生成、已导入或不存在。旧JSON及勾选保留供核对，本块不参与导入，也不会覆盖当前结果。')}</p><details><summary>{tr('查看并复制保留的旧编辑')}</summary><p>{tr('原选中题号：{0}', edit.selected.map(index => index + 1).join(tr('、')) || tr('无'))}</p><textarea aria-label={tr('知识块 {0} 保留的旧JSON', id)} className="ai-preview-json" readOnly value={edit.json} /></details><button className="button" disabled={busy} onClick={() => { if (confirm(tr('放弃本块保留的旧编辑，改用当前生成结果？'))) setEdits(values => Object.fromEntries(Object.entries(values).filter(([key]) => key !== id))); }}>{tr('放弃旧编辑，使用当前结果')}</button></section>)}
    {paging.items.length ? <div className="ai-document-blocks">{paging.items.map(block => <AiDocumentBlockCard key={block.id} block={block} checked={selected.includes(block.id)} disabled={busy || staleIds.has(block.id)} expanded={expanded === block.id} onToggle={() => setExpanded(value => value === block.id ? '' : block.id)} onCheck={checked => setSelected(values => checked ? [...values, block.id] : values.filter(id => id !== block.id))} edit={staleIds.has(block.id) ? undefined : edits[block.id]} onEdit={(value: AiDocumentPreviewEdit) => setEdits(values => ({ ...values, [block.id]: previewDraftEdit(value, block) }))} phaseLabels={phaseLabels} />)}</div> : <Empty title={tr('没有符合条件的知识块')} />}
    <Pagination {...paging} label={tr('知识块')} />
  </section>;
}
