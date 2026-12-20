import { locale, tr } from '../../shared/i18n/locale';
import { useEffect, useMemo, useRef, useState, lazy, Suspense, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, RotateCcw, Shuffle, X } from 'lucide-react';
import type { Question, Paper, PaperDetail, PaperPreview, PaperFilters, QuestionPage, QuestionType, ScoringInput } from '../../../shared/models/types';
import { typeLabels } from '../../shared/i18n/labels';
import { ApiError, href, idPath, questionApiPath, navigate, request, send, useDebounced, useResource } from '../../shared/lib/api';
import { Empty, ErrorNotice, Field, Loading, Modal, PageHeader, Pagination, SaveButton, useApp } from '../../shared/ui/components';
import { emptyFilters, FiltersPanel, questionQuery, type Filters } from '../questions/question-filters';
import { QuestionRow } from '../questions/question-row';
import { QuestionPreview } from '../questions/question-preview';
import { RandomFilters } from './random-filters';
import { paperScoring, pointNumber, pointText, ScoringBreakdown, validPoints } from '../../shared/lib/scoring';
import { usePaperDraft } from './use-paper-draft';
import type { PaperDraftState } from '../../../shared/practice/paper-drafts';
import { DEFAULT_SETTINGS } from '../../../shared/models/settings';
import { normalizePaperFilters, normalizeQuestionFilters } from '../../shared/lib/learning-filters';
import { usePagination } from '../../shared/lib/pagination';
import './paper-editor.css';
import { PaperMobileToolbar, usePaperMobileViewport } from './paper-mobile-toolbar';
import { PaperGradingRequirementsField } from './grading-requirements';
import { PaperPreviewDialog } from './paper-preview';
import { selectedRubrics } from './rubric-overrides';
import { PaperCreationModes, type PaperCreationMode } from './paper-creation-modes';
const AiPaperCreatePage = lazy(() => import('./ai-paper-create').then(module => ({default:module.AiPaperCreatePage})));

export function PaperEditor({mode = 'manual', id}: {mode?:PaperCreationMode;id?:string}) {
  if (mode === 'ai' && !id) return <Suspense fallback={<Loading />}><AiPaperCreatePage /></Suspense>;
  return <StandardPaperEditor mode={mode === 'ai' ? 'manual' : mode} id={id} />;
}


function TypePointFields({ values, onChange }: { values: Record<QuestionType, number>; onChange: (values: Record<QuestionType, number>) => void }) {
  return <div className="type-point-grid">{(Object.keys(typeLabels) as QuestionType[]).map(type => <Field key={type} label={tr('{0}默认分值', typeLabels[type])}><input type="number" inputMode="decimal" step="0.01" min="0.01" max="1000" value={Number.isFinite(values[type]) ? values[type] : ''} onChange={event => onChange({ ...values, [type]: event.target.value === '' ? NaN : Number(event.target.value) })} /></Field>)}</div>;
}

function StandardPaperEditor({ mode: initialMode = 'manual', id }: { mode?: 'manual' | 'random'; id?: string }) {
  const { toast, reload, bootstrap } = useApp(); const settings = bootstrap.settings || DEFAULT_SETTINGS;
  const existing = useResource<PaperDetail>(id ? `/api/papers/${idPath(id)}?summary=true` : null);
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [gradingRequirements, setGradingRequirements] = useState(''); const [questionGradingRequirements,setQuestionGradingRequirements]=useState<Record<string,string>>({}); const [previewQuestionIds,setPreviewQuestionIds]=useState<string[]>([]); const [expectedQuestionVersions,setExpectedQuestionVersions]=useState<Record<string,string>>({}); const [mode, setMode] = useState(initialMode);
  const [practiceKind, setPracticeKind] = useState<'standard' | 'vocabulary' | 'concept'>('standard');
  const [organization, setOrganization] = useState<'domain' | 'other'>('other'); const [organizationDomainId, setOrganizationDomainId] = useState('');
  const [ids, setIds] = useState<string[]>([]); const [titles, setTitles] = useState<Record<string, string>>({}); const [types, setTypes] = useState<Record<string, QuestionType>>({});
  const [statuses,setStatuses]=useState<Record<string,Question['status']|'missing'>>({});
  const [filters, setFilters] = useState<Filters>({ ...emptyFilters }); const [page, setPage] = useState(1); const [pageSize,setPageSize]=useState(20); const debounced = useDebounced(filters);
  const questions = useResource<QuestionPage>(mode === 'manual' ? questionQuery(debounced, page, pageSize) : null);
  const [random, setRandom] = useState<PaperFilters>({ tagIds: [], tagMode: 'all', types: [], collection: 'all', difficultyMin: 1, difficultyMax: 4, frequencyMin: 0 });
  const [count, setCount] = useState(settings.randomQuestionCount); const [enabled, setEnabled] = useState(settings.scoringEnabledByDefault); const [total, setTotal] = useState(settings.randomTotalPoints); const [objectivePercent, setObjectivePercent] = useState(settings.objectivePercent);
  const [pointsByType, setPointsByType] = useState<Record<QuestionType, number>>({ ...settings.pointsByType }); const [overrides, setOverrides] = useState<Record<string, number>>({}); const [autoTotal, setAutoTotal] = useState(true);
  const { mobile, keyboardOpen } = usePaperMobileViewport();
  const [basketOpen, setBasketOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null), errorRef = useRef<HTMLDivElement>(null), submitting = useRef(false);
  useEffect(() => { if (!mobile || mode !== 'manual') setBasketOpen(false); }, [mobile, mode]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [preview, setPreview] = useState<PaperPreview | null>(null); const [previewOpen,setPreviewOpen]=useState(false); const [previewNotice,setPreviewNotice]=useState(''); const [previewBusy, setPreviewBusy] = useState(false); const [previewError, setPreviewError] = useState('');
  useEffect(() => {
    if (!existing.data) return;
    const paper = existing.data; const scoring = paperScoring(paper);
    const parentTitles: Record<string, string> = {}, parentTypes: Record<string, QuestionType> = {}, parentPoints: Record<string, number> = {};
    for (const question of paper.questions) {
      const parent = question.groupId || question.id;
      parentTitles[parent] = question.groupTitle || question.title;
      parentTypes[parent] = question.groupId ? 'group' : question.type;
      parentPoints[parent] = pointNumber((parentPoints[parent] || 0) + (scoring.questionPoints[question.id] ?? question.points ?? 0));
    }
    setTitle(paper.title); setDescription(paper.description); setGradingRequirements(paper.gradingRequirements || ''); setQuestionGradingRequirements(paper.questionGradingRequirements||{}); setPracticeKind(paper.practiceKind || 'standard'); setIds(paper.questionIds); setTitles(parentTitles); setTypes(parentTypes); setMode('manual'); setOrganization(paper.organization || 'other'); setOrganizationDomainId(paper.domainId || '');
    setEnabled(scoring.enabled); setTotal(scoring.totalPoints || settings.randomTotalPoints); setObjectivePercent(scoring.objectivePercent); setPointsByType(scoring.enabled ? scoring.pointsByType : { ...settings.pointsByType }); setOverrides(scoring.enabled ? parentPoints : {}); setAutoTotal(false);
  }, [existing.data]);
  useEffect(() => {
    if (!questions.data) return;
    setTitles(old => ({ ...old, ...Object.fromEntries(questions.data!.items.map(question => [question.id, question.title])) }));
    setTypes(old => ({ ...old, ...Object.fromEntries(questions.data!.items.map(question => [question.id, question.type])) }));setStatuses(old=>({...old,...Object.fromEntries(questions.data!.items.map(question=>[question.id,question.status]))}));
  }, [questions.data]);
  const draftState:PaperDraftState={title,description,gradingRequirements,questionGradingRequirements,previewQuestionIds,expectedQuestionVersions,mode,practiceKind,organization,domainId:organizationDomainId,questionIds:ids,filters:{...normalizeQuestionFilters(filters)},random:normalizePaperFilters(random),count:Number.isFinite(count)?count:0,enabled,total:Number.isFinite(total)?total:0,objectivePercent:Number.isFinite(objectivePercent)?objectivePercent:0,pointsByType:Object.fromEntries(Object.entries(pointsByType).map(([key,value])=>[key,Number.isFinite(value)?value:0])) as Record<QuestionType,number>,overrides:Object.fromEntries(Object.entries(overrides).map(([key,value])=>[key,Number.isFinite(value)?value:0])),autoTotal};
  const restoreDraft=(state:PaperDraftState)=>{previousRandomConfig.current=JSON.stringify({mode:state.mode,practiceKind:state.practiceKind||'standard',random:normalizePaperFilters(state.random),count:state.count,enabled:state.enabled,total:state.total,objectivePercent:state.objectivePercent,pointsByType:state.pointsByType});setTitle(state.title);setDescription(state.description);setGradingRequirements(state.gradingRequirements || '');setQuestionGradingRequirements(state.questionGradingRequirements||{});setPreviewQuestionIds(state.previewQuestionIds||[]);setExpectedQuestionVersions(state.expectedQuestionVersions||{});setPracticeKind(state.practiceKind || 'standard');setMode(state.mode);setOrganization(state.organization);setOrganizationDomainId(state.domainId);setIds(state.questionIds);setFilters(normalizeQuestionFilters(state.filters));setRandom(normalizePaperFilters(state.random));setCount(state.count);setEnabled(state.enabled);setTotal(state.total);setObjectivePercent(state.objectivePercent);setPointsByType(state.pointsByType);setOverrides(state.overrides);setAutoTotal(state.autoTotal);setPage(1);};
  const authoring=usePaperDraft({context:id||'new',state:draftState,restore:restoreDraft,delay:settings.autosaveDebounceMs,maximum:settings.maxPaperDrafts,ready:!id||Boolean(existing.data)});
  const [metadataBusy, setMetadataBusy] = useState(false);
  const [metadataError, setMetadataError] = useState('');
  const [metadataRevision, setMetadataRevision] = useState(0);
  // Membership, not presentation order, determines which live statuses need
  // checking. Reordering a 10,000-word set must not cause 10,000 more requests.
  const metadataKey = useMemo(() => JSON.stringify([...ids].sort()), [ids]);
  const [validatedMetadataKey, setValidatedMetadataKey] = useState('[]');
  const metadataReady = mode !== 'manual' || !ids.length || (!metadataBusy && !metadataError && validatedMetadataKey === metadataKey);
  useEffect(() => {
    let cancelled = false; const controller = new AbortController();
    const selectedIds: string[] = JSON.parse(metadataKey);
    setMetadataError('');
    if (!selectedIds.length) { setMetadataBusy(false); setValidatedMetadataKey(metadataKey); return; }
    setMetadataBusy(true);
    void request<{ items: Array<Pick<Question, 'id' | 'title' | 'type' | 'status'>>; missingIds: string[] }>('/api/questions/metadata', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: selectedIds }), signal: controller.signal }).then(result => {
      if (cancelled) return;
      const nextTitles: Record<string, string> = {}, nextTypes: Record<string, QuestionType> = {}, nextStatuses: Record<string, Question['status'] | 'missing'> = {};
      for (const item of result.items) { nextTitles[item.id] = item.title; nextTypes[item.id] = item.type; nextStatuses[item.id] = item.status; }
      for (const missing of result.missingIds) nextStatuses[missing] = 'missing';
      setTitles(previous => ({ ...previous, ...nextTitles })); setTypes(previous => ({ ...previous, ...nextTypes })); setStatuses(previous => ({ ...previous, ...nextStatuses }));
      setValidatedMetadataKey(metadataKey);
    }).catch(reason => { if (!cancelled && reason.name !== 'AbortError') setMetadataError(tr('无法核对已选题目：{0}。表单与排序已保留，请重试。', reason.message)); }).finally(() => { if (!cancelled) setMetadataBusy(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [metadataKey, metadataRevision]);
  const basketPaging = usePagination(ids, id || 'new');
  const selectedIds = useMemo(() => new Set(ids), [ids]);
  const questionPoints = useMemo(() => Object.fromEntries(ids.map(questionId => [questionId, overrides[questionId] ?? pointsByType[types[questionId] || 'short_answer']])), [ids, overrides, pointsByType, types]);
  const sum = useMemo(() => pointNumber(ids.reduce((result, questionId) => result + questionPoints[questionId], 0)), [ids, questionPoints]);
  const target = mode === 'manual' && autoTotal ? sum : total;
  const difference = pointNumber(target - sum);
  const configKey = JSON.stringify({ mode, practiceKind, random, count, enabled, total, objectivePercent, pointsByType });
  const previousRandomConfig=useRef(configKey);
  useEffect(()=>{const changed=previousRandomConfig.current!==configKey;previousRandomConfig.current=configKey;if(changed&&mode==='random'){setPreview(null);setPreviewOpen(false);setPreviewQuestionIds([]);setExpectedQuestionVersions({});setQuestionGradingRequirements({});setPreviewError('');setPreviewNotice(tr('抽题条件或分值已更改，之前的随机预览已失效；再次预览将抽取新一批题。'));}},[configKey,mode]);
  const randomSet = <K extends keyof PaperFilters>(key: K, value: PaperFilters[K]) => setRandom(old => ({ ...old, [key]: value, ...(key === 'domainId' ? { categoryId: '' } : {}) }));
  const toggle = (questionId: string) => setIds(old => old.includes(questionId) ? old.filter(value => value !== questionId) : [...old, questionId]);
  const move = (index: number, direction: number) => setIds(old => { const next = [...old]; const targetIndex = index + direction; if (targetIndex < 0 || targetIndex >= next.length) return old; [next[index], next[targetIndex]] = [next[targetIndex], next[index]]; return next; });
  const validate = () => {
    if (organization === 'domain' && !organizationDomainId) return tr('请为领域专项选择所属领域。');
    if (mode === 'manual' && !ids.length) return tr('请至少选择一道题目。');
    if(mode==='manual'&&ids.some(questionId=>statuses[questionId]&&statuses[questionId]!=='published'))return tr('已选题目中有题目不再处于已发布状态，请移除或更换后再创建题集。组题草稿仍可继续保存。');
    if (mode === 'random' && !enabled && (count < 1 || count > 500 || !Number.isInteger(count))) return tr('随机题量需为 1–500 的整数。');
    if ((random.difficultyMin || 1) > (random.difficultyMax || 4)) return tr('最低难度不能高于最高难度。');
    if (!enabled) return '';
    if (!validPoints(target, 10000)) return tr('总分需为 0.01–10000 之间的数值，最多保留两位小数。');
    if (Object.values(pointsByType).some(value => !validPoints(value))) return tr('各题型默认分值需为 0.01–1000，最多保留两位小数。');
    if (mode === 'manual' && ids.some(questionId => !validPoints(questionPoints[questionId]))) return tr('每题分值需为 0.01–1000，最多保留两位小数。');
    if (mode === 'manual' && Math.round(target * 100) !== Math.round(sum * 100)) return tr('逐题分值合计 {0} 分，与题集总分 {1} 分不一致。', pointText(sum), pointText(target));
    if (mode === 'random' && (!Number.isFinite(objectivePercent) || objectivePercent < 0 || objectivePercent > 100)) return tr('客观题目标占比需为 0–100%。');
    return '';
  };
  const payload = (forPreview = false) => {
    const scoring: ScoringInput = !enabled ? { enabled: false } : mode === 'manual' ? { enabled: true, totalPoints: target, questionPoints, pointsByType } : { enabled: true, totalPoints: total, objectivePercent, pointsByType };
    const activeIds=mode==='manual'?ids:previewQuestionIds; const active=new Set(activeIds); const criteria=selectedRubrics(questionGradingRequirements,activeIds); const versions=Object.fromEntries(Object.entries(expectedQuestionVersions).filter(([key])=>active.has(key)));
    return { title: title.trim() || (forPreview ? tr('全卷预览') : ''), description, gradingRequirements, questionGradingRequirements:criteria, ...(Object.keys(versions).length?{expectedQuestionVersions:versions}:{}), ...(mode==='random'&&previewQuestionIds.length?{previewQuestionIds}:{}), mode, practiceKind, organization, domainId: organization === 'domain' ? organizationDomainId : null, scoring, ...(mode === 'manual' ? { questionIds: ids } : { filters: normalizePaperFilters(random), ...(!enabled ? { count } : {}) }) };
  };
  const errorMessage = (err: unknown) => { let message = (err as Error).message; if (err instanceof ApiError && err.details && typeof err.details === 'object' && 'available' in err.details) message += tr('（当前满足条件：{0} 道）', String((err.details as { available: unknown }).available)); return message; };
  const previewInputKey=JSON.stringify(payload(true)),latestPreviewInput=useRef(previewInputKey);latestPreviewInput.current=previewInputKey;
  const previewOperation=useRef(0);
  const showPreview = async (requestedPage=1,requestedSize=5,freshSources=false) => {
    const issue=validate();if(issue){setPreviewError(issue);return;}setPreviewBusy(true);setPreviewError('');const requested=latestPreviewInput.current,operation=++previewOperation.current;
    try{const body=payload(true);if(freshSources)delete body.expectedQuestionVersions;const paper=await send<PaperPreview>('/api/papers/preview','POST',{...body,previewPage:requestedPage,previewPageSize:requestedSize});
      if(latestPreviewInput.current!==requested||operation!==previewOperation.current)return;
      setPreview(paper);setExpectedQuestionVersions(paper.questionVersions);if(mode==='random')setPreviewQuestionIds(paper.questionIds);setPreviewOpen(true);setPreviewNotice('');
    }catch(err){if(operation===previewOperation.current)setPreviewError(errorMessage(err));}finally{if(operation===previewOperation.current)setPreviewBusy(false);}
  };
  const previewLoader=useRef(showPreview);previewLoader.current=showPreview;
  const reloadPreview=(page=preview?.previewPage||1,size=preview?.previewPageSize||5)=>requestAnimationFrame(()=>void previewLoader.current(page,size));
  const adoptRandom=()=>{if(mode!=='random'||!preview)return;const selected=previewQuestionIds.length?previewQuestionIds:preview.questionIds;const parentPoints:Record<string,number>={};for(const question of preview.questions){const root=question.groupId||question.id;parentPoints[root]=pointNumber((parentPoints[root]||0)+(preview.scoring?.questionPoints[question.id]??question.points??0));}setIds(selected);setOverrides(parentPoints);setTypes(old=>({...old,...Object.fromEntries(preview.questions.map(question=>[question.groupId||question.id,question.groupId?'group':question.type]))}));setTitles(old=>({...old,...Object.fromEntries(preview.questions.map(question=>[question.groupId||question.id,question.groupTitle||question.title]))}));setMode('manual');setAutoTotal(true);toast(tr('已将本次随机结果转为手动组题，选题保持不变'));};
  const previewIds=mode==='manual'?ids:previewQuestionIds;
  const previewPoints=mode==='manual'?questionPoints:preview?.scoring?Object.fromEntries(preview.questionIds.map(id=>[id,pointNumber(preview.questions.filter(q=>(q.groupId||q.id)===id).reduce((sum,q)=>sum+(preview.scoring?.questionPoints[q.id]??q.points??0),0))])):{};
  const previewRequirement=(key:string,value:string|undefined)=>setQuestionGradingRequirements(old=>{const next={...old};if(value===undefined)delete next[key];else next[key]=value;return next;});
  const movePreview=(questionId:string,delta:-1|1)=>{const next=[...previewIds],index=next.indexOf(questionId),to=index+delta;if(index<0||to<0||to>=next.length)return;[next[index],next[to]]=[next[to],next[index]];if(mode==='manual')setIds(next);else setPreviewQuestionIds(next);reloadPreview();};
  const removePreview=(questionId:string)=>{const next=previewIds.filter(id=>id!==questionId);adoptRandom();setIds(next);setQuestionGradingRequirements(old=>selectedRubrics(old,next));if(!next.length){setPreviewOpen(false);setPreview(null);return;}reloadPreview(Math.min(preview?.previewPage||1,Math.ceil(next.length/(preview?.previewPageSize||5))));};
  const changePreviewPoints=(questionId:string,value:number)=>{adoptRandom();setOverrides(old=>({...old,[questionId]:value}));setAutoTotal(true);};

  const showError = (message: string) => { setError(message); requestAnimationFrame(() => errorRef.current?.focus()); };
  const submit = async (event: FormEvent) => { event.preventDefault(); if(submitting.current)return; setError(''); if (!title.trim()) { showError(tr('请为题集取一个名称。')); return; } const issue = validate(); if (issue) { showError(issue); return; } if(!metadataReady){showError(metadataError || tr('正在核对已选题目，请稍候。'));return;} submitting.current=true; setBusy(true); try { const result = await authoring.publish(draft => send<Paper>(id ? `/api/papers/${idPath(id)}` : '/api/papers', id ? 'PUT' : 'POST', { ...payload(), draft })); toast(id ? tr('题集已更新；历史作答快照保持不变') : tr('题集已创建')); reload(); navigate('papers', result.id); } catch (err) { showError(errorMessage(err)); } finally { submitting.current=false; setBusy(false); } };
  const completeFromToolbar = () => {
    if (!authoring.initialized || busy || !metadataReady) return;
    setBasketOpen(false);
    // Dismiss the modal before browser constraint validation focuses the name
    // field. This is the same form and handler as the desktop header action.
    requestAnimationFrame(() => formRef.current?.requestSubmit());
  };
  const basket = <>{metadataError && <ErrorNotice message={metadataError} retry={() => setMetadataRevision(value => value + 1)} />}{metadataBusy && <p className="muted" role="status">{tr('正在批量核对 {0} 道已选题目…', ids.length.toLocaleString(locale()))}</p>}<div className="basket-title">{mobile ? <strong>{tr('共 {0} 个选题单位', ids.length.toLocaleString(locale()))}</strong> : <h2>{tr('已选题目')} <span>{ids.length}</span></h2>}<button className="text-button" type="button" onClick={() => setIds([])} disabled={!ids.length}>{tr('清空')}</button></div><p className="muted">{tr('用箭头调整题目顺序。')}{' '}{enabled && tr('逐题分值实时合计。')}</p>{enabled && <div className={`basket-score-total ${difference !== 0 ? 'score-mismatch' : ''}`} aria-live="polite"><span>{tr('合计 / 总分')}</span><strong>{pointText(sum)} / {pointText(target)}</strong><small>{tr('分')}</small></div>}
          <ol className="selected-questions" start={(basketPaging.page - 1) * basketPaging.pageSize + 1}>{basketPaging.items.map((questionId, pageIndex) => { const index = (basketPaging.page - 1) * basketPaging.pageSize + pageIndex; return <li key={questionId}><div><span>{index + 1}. <code>{questionId}</code></span><SelectedQuestionPreview id={questionId} title={titles[questionId] || questionId}/>{statuses[questionId]&&statuses[questionId]!=='published'&&<span className="danger-text">{tr('题目已不可用于组题，请移除或更换。')}</span>}{enabled && <label className="question-point-input"><span>{tr('本题分值')}</span><input aria-label={tr('{0} 分值', questionId)} type="number" inputMode="decimal" min="0.01" max="1000" step="0.01" value={Number.isFinite(questionPoints[questionId]) ? questionPoints[questionId] : ''} onChange={event => setOverrides(old => ({ ...old, [questionId]: event.target.value === '' ? NaN : Number(event.target.value) }))} /></label>}</div><div className="tiny-actions"><button type="button" aria-label={tr('上移')} disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={13} /></button><button type="button" aria-label={tr('下移')} disabled={index === ids.length - 1} onClick={() => move(index, 1)}><ArrowDown size={13} /></button><button type="button" aria-label={tr('移除题目')} onClick={() => toggle(questionId)}><X size={13} /></button></div></li>; })}</ol><Pagination {...basketPaging} label={tr('已选题目')} />{!ids.length && <p className="muted basket-empty">{tr('从候选题目中勾选，逐步构建练习。')}</p>}
</>;
  if (id && existing.loading) return <Loading />;
  if (existing.error) return <ErrorNotice message={existing.error} retry={existing.refresh} />;
  return <div className="paper-editor-page"><a className="back-link" href={id ? href('papers', id) : '#/papers'}><ArrowLeft size={15} />{id ? tr('返回题集') : tr('返回题集列表')}</a><PageHeader eyebrow="BUILD YOUR PRACTICE" title={id ? tr('调整这份题集。') : mode === 'manual' ? tr('为重要的知识，建立一份题集。') : tr('用标签，组合一次新的挑战。')} description={id ? existing.data?.archived ? tr('保存后将恢复这套练习，并创建新版本；已开始的练习保留原题快照。') : tr('修改会创建新版本，已经开始的练习保留原题、分值与判题要求快照。') : tr('题集可用于浏览、练习、考试和导出；默认题量与分值可在这里调整。')} actions={<><button type="button" className="button" disabled={!authoring.initialized||busy||previewBusy} onClick={()=>void showPreview()}><Eye size={16}/>{tr('全卷预览与调整')}</button><button type="button" className="button" disabled={!authoring.initialized||busy} onClick={()=>void authoring.saveNow().catch(()=>{})}>{tr('保存组题草稿')}</button><button type="submit" form="paper-editor-form" className="button primary" disabled={!authoring.initialized||busy||!metadataReady}>{busy?tr('正在保存…'):id?tr('保存题集'):tr('创建题集')}</button></>} />
    {authoring.status}{authoring.picker}{previewNotice&&<p className="notice info" role="status">{previewNotice}</p>}{previewError&&<ErrorNotice message={previewError} retry={()=>void showPreview(1,5,true)}/>}{!id && <PaperCreationModes mode={mode} onModeChange={setMode} disabled={!authoring.initialized||busy||previewBusy} />}<form id="paper-editor-form" ref={formRef} onSubmit={submit}><fieldset className="authoring-form-fieldset" disabled={!authoring.initialized||busy}>
      <section className="card form-stack paper-meta-form">{error && <div ref={errorRef} tabIndex={-1}><ErrorNotice message={error} /></div>}<div className="form-grid"><Field label={tr('题集名称 *')}><input required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder={tr('例如：基础概念 · 第一轮复习')} /></Field><Field label={tr('练习目标')}><textarea rows={2} value={description} onChange={event => setDescription(event.target.value)} placeholder={tr('这次我想检验哪些知识？')} /></Field></div>
        <div className="form-grid"><Field label={tr('题集类型')}><select aria-label={tr('题集类型')} value={practiceKind} onChange={event => setPracticeKind(event.target.value as 'standard' | 'vocabulary' | 'concept')}><option value="standard">{tr('通用题集')}</option><option value="vocabulary">{tr('词汇题集')}</option><option value="concept">{tr('概念题集')}</option></select></Field><Field label={tr('题集组织')}><select aria-label={tr('题集组织')} value={organization} onChange={event => setOrganization(event.target.value as 'domain' | 'other')}><option value="other">{tr('其他题集')}</option><option value="domain">{tr('领域专项')}</option></select></Field>{organization === 'domain' && <Field label={tr('专项所属领域 *')} hint={tr('用于组织题集，不会自动改变选题筛选范围。')}><select required aria-label={tr('专项所属领域')} value={organizationDomainId} onChange={event => setOrganizationDomainId(event.target.value)}><option value="">{tr('选择领域')}</option>{bootstrap.domains.map(domain => <option key={domain.id} value={domain.id}>{domain.name}</option>)}</select></Field>}</div>{practiceKind === 'vocabulary' && <p className="notice info">{tr('词汇题集只收录带读音和独立释义的英语／日语词卡。开始练习或考试时可选择顺向或逆向；语法题和普通知识题请使用通用题集。')}</p>}{practiceKind === 'concept' && <p className="notice info">{tr('概念题集只收录带主词、独立定义及可接受别称的概念简答卡。开始练习可选择“看概念想含义”或“看描述想概念”。')}</p>}
        <PaperGradingRequirementsField value={gradingRequirements} onChange={setGradingRequirements} />
        <div className="scoring-switch-row"><label className="scoring-switch"><input type="checkbox" aria-label={tr('启用计分')} checked={enabled} onChange={event => setEnabled(event.target.checked)} /><span><strong>{tr('启用计分')}</strong><small>{enabled ? tr('客观题自动判分，主观题交卷后人工阅卷。') : tr('不设置总分，专注正误核对与掌握程度。')}</small></span></label><span className="badge">{enabled ? tr('计分练习') : tr('无分练习')}</span></div>
        {enabled && <div className="scoring-settings"><div className="form-grid"><Field label={tr('题集总分')} hint={mode === 'manual' ? autoTotal ? tr('当前随逐题分值合计，可手动设定总分。') : tr('总分必须与逐题分值合计一致。') : tr('系统默认 {0} 分，题量由每题分值与筛选条件计算。', pointText(settings.randomTotalPoints))}><input type="number" inputMode="decimal" step="0.01" min="0.01" max="10000" value={Number.isFinite(target) ? target : ''} onChange={event => { setAutoTotal(false); setTotal(event.target.value === '' ? NaN : Number(event.target.value)); }} /></Field>{mode === 'random' ? <Field label={tr('客观题目标占比（%）')} hint={tr('主观题目标占比 {0}%；系统默认客观 {1}% / 主观 {2}%。', Number.isFinite(objectivePercent) ? pointText(100 - objectivePercent) : '—', pointText(settings.objectivePercent), pointText(100 - settings.objectivePercent))}><input type="number" inputMode="decimal" min="0" max="100" step="0.01" value={Number.isFinite(objectivePercent) ? objectivePercent : ''} onChange={event => setObjectivePercent(event.target.value === '' ? NaN : Number(event.target.value))} /></Field> : <div className={`manual-score-check ${difference !== 0 || !Number.isFinite(target) ? 'score-mismatch' : ''}`} aria-live="polite"><span>{tr('逐题合计')} <strong>{tr('{0} 分', pointText(sum))}</strong></span><span>{!Number.isFinite(target) ? tr('请输入总分') : difference === 0 ? tr('与总分一致') : difference > 0 ? tr('还差 {0} 分', pointText(difference)) : tr('超出 {0} 分', pointText(-difference))}</span><button className="text-button" type="button" onClick={() => setAutoTotal(true)}>{tr('以逐题合计为总分')}</button></div>}</div><div className="score-default-heading"><span className="field-label">{tr('题型默认分值 · 选用即可，无需逐次填写')}</span><button className="text-button" type="button" onClick={() => { setPointsByType({ ...settings.pointsByType }); if (mode === 'manual') { setOverrides({}); setAutoTotal(true); } }}><RotateCcw size={12} />{tr('恢复默认')}</button></div><TypePointFields values={pointsByType} onChange={setPointsByType} />{mode === 'manual' && <p className="scoring-help">{tr('每道已选题目可单独调整分值。已单独修改的题目不受题型默认值变化影响。')}</p>}{mode === 'random' && <p className="scoring-help">{tr('系统先满足总分，再寻找最接近目标占比的题目组合。实际题量与占比请预览；无法组合时会明确提示。')}</p>}</div>}
      </section>
      {mode === 'manual' ? <div className="picker-layout"><section><FiltersPanel compact filters={filters} onChange={value => { setFilters(value); setPage(1); }} /><div className="result-heading"><span>{tr('候选题目 {0} 道', questions.data?.total ?? '—')}</span><span className="muted">{tr('选中状态跨页保留')}</span></div>{questions.loading ? <Loading /> : questions.error ? <ErrorNotice message={questions.error} retry={questions.refresh} /> : questions.data?.items.length ? <><div className="question-list">{questions.data.items.map(question => <QuestionRow key={question.id} question={question} selectable checked={selectedIds.has(question.id)} onCheck={() => toggle(question.id)} />)}</div><Pagination page={page} pageSize={pageSize} onPageSize={size=>{setPageSize(size);setPage(1);}} total={questions.data.total} onPage={setPage} /></> : <Empty title={tr('没有符合条件的题目')} />}</section>
        {!mobile && <aside className="card selection-basket">{basket}</aside>}
        {mobile && basketOpen && <Modal title={tr('已选题目')} onClose={() => { if(!busy)setBasketOpen(false); }}><div className="paper-mobile-basket">{basket}<div className="paper-mobile-basket-actions"><button className="button" type="button" disabled={busy} onClick={() => setBasketOpen(false)}>{tr('继续选题')}</button><button className="button primary" type="button" disabled={!authoring.initialized||busy||!metadataReady} onClick={completeFromToolbar}>{busy?tr('正在保存…'):id?tr('保存题集'):tr('完成组题')}</button></div></div></Modal>}
        </div> : <div className="random-layout"><section className="card form-stack"><RandomFilters random={random} set={randomSet} />{!enabled && <Field label={tr('题目数量')} hint={tr('无分练习按题量抽取，题量不足会提示，不会自动放宽条件。')}><input type="number" inputMode="numeric" required min={1} max={500} value={count} onChange={event => setCount(Number(event.target.value))} /></Field>}
          <div className="random-submit-actions"><button type="button" className="button" onClick={() => void showPreview()} disabled={previewBusy || busy}><Eye size={16} />{previewBusy ? tr('正在计算…') : tr('预览组题构成')}</button><SaveButton busy={busy}>{enabled ? tr('按分值随机生成题集') : tr('随机生成题集')}</SaveButton></div>{previewError && <ErrorNotice message={previewError} />}
          {preview && <section className="random-preview" aria-live="polite"><h3>{tr('可生成的练习构成')}</h3><ScoringBreakdown scoring={paperScoring(preview)} questionCount={preview.questionCount} compact /><p className="muted">{tr('{0} 个选题单位 · {1} 个独立作答项；组合题按整组抽取。', preview.questionCount, preview.answerCount ?? preview.questions.length)}</p><div className="preview-type-counts">{Object.entries(typeLabels).map(([type, label]) => { const items = preview.questions.filter(question => question.type === type); return <div key={type}><span>{label}</span><strong>{tr('{0} 题', items.length)}</strong>{enabled && <small>{tr('{0} 分', pointText(items.reduce((value, question) => value + (question.points || 0), 0)))}</small>}</div>; })}</div>{enabled && <p className="scoring-help">{tr('目标占比：客观 {0}% / 主观 {1}%。实际组成如上。正式生成会保存本次已预览的题目，不会重新抽选。', pointText(objectivePercent), pointText(100 - objectivePercent))}</p>}</section>}
        </section><aside className="quiet-note"><Shuffle size={24} /><div><h3>{tr('每一题，只出现一次。')}</h3><p>{enabled ? tr('计分模式按总分与题型分值自动决定题量，支持调整客观与主观目标占比。') : tr('无分模式按指定题量随机抽取，提交后仍可核对正误与参考答案。')}</p><p>{tr('筛选条件不会被静默放宽。常见度为经验估计，请结合课程、考试或学习目标判断。')}</p></div></aside></div>}
    </fieldset></form>
    {previewOpen&&preview&&<PaperPreviewDialog paper={preview} ids={previewIds} title={title} commonRequirements={gradingRequirements} error={previewError} onRetry={()=>void showPreview(preview.previewPage,preview.previewPageSize,true)} busy={previewBusy||busy} random={mode==='random'} onClose={()=>setPreviewOpen(false)} onPage={value=>void showPreview(value,preview.previewPageSize)} onPageSize={value=>void showPreview(1,value)} controls={{questionGradingRequirements,onRequirement:previewRequirement,onMove:movePreview,onRemove:removePreview,onPoints:changePreviewPoints,points:previewPoints}}/>}
    {mobile && <PaperMobileToolbar manual={mode==='manual'} selected={ids.length} detail={mode==='manual' ? enabled ? tr('合计 {0} / {1} 分', pointText(sum), pointText(target)) : tr('无分练习 · 跨页保留') : enabled ? tr('目标 {0} 分', pointText(target)) : tr('目标 {0} 题', count)} disabled={!authoring.initialized||busy||!metadataReady} saving={busy} editing={!!id} ready={authoring.initialized} onOpen={() => setBasketOpen(true)} onComplete={completeFromToolbar} keyboardOpen={keyboardOpen}/>}
  </div>;
}

function SelectedQuestionPreview({id,title}:{id:string;title:string}){const[open,setOpen]=useState(false);const resource=useResource<Question>(open?questionApiPath(id):null);return <details className="selected-question-preview" onToggle={event=>setOpen(event.currentTarget.open)}><summary>{title}</summary>{open&&(resource.loading?<Loading/>:resource.error?<ErrorNotice message={resource.error} retry={resource.refresh}/>:resource.data?<QuestionPreview question={resource.data}/>:null)}</details>;}
