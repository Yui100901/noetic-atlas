import { tr } from '../../shared/i18n/locale';
import { customFrequencyBasis } from '../../../shared/i18n/study';
import {QuestionReading} from './question-reading';
import {AiQuestionTools} from '../ai/ai-components';
import {QuestionCitations} from '../library/question-citations';
import { forwardRef, useEffect, useLayoutEffect, useImperativeHandle, useRef, useState } from 'react';
import { Bookmark, Star } from 'lucide-react';
import type { Question, StudyState } from '../../../shared/models/types';
import { idPath, questionApiPath, localDate, send, useResource } from '../../shared/lib/api';
import { ErrorNotice, Field, Loading, useApp } from '../../shared/ui/components';
import { QuestionContent } from '../../shared/ui/content-notices';
import { QuestionHistory, QuestionStatistics } from './question-history';
import { matchesQuestionSnapshot, snapshotVocabulary, snapshotConcept } from './question-viewer-state';
import './question-viewer.css';
import { emptyStudy } from '../../../shared/questions/study-state';
import type { Paged } from '../../../shared/utils/pagination';
import { DEFAULT_REVIEW_SCHEDULING } from '../../../shared/models/settings';
import { ReportQuestionAction } from '../quality-feedback/report-question';
import { ReviewSchedulingPanel } from '../review-scheduler/review-scheduling';
import type { ReviewDirection } from '../../../shared/models/adaptive-review';
import { SimilarQuestionsLauncher, SimilarQuestionsPanel, type SimilarQuestionsMode } from './similar-questions';
import { MarkdownEditor } from '../../shared/ui/markdown-editor';

export interface QuestionSnapshot extends Question {
  sourceQuestionId?: string;
  groupTitle?: string;
  groupStemMarkdown?: string;
  groupMathEnabled?:boolean;
  partId?: string;
}
export interface QuestionViewerHandle { confirmLeave: () => boolean; savePendingNotes: () => Promise<void>; refreshStudy: () => void; hasUnsavedChanges: () => boolean; isSaving: () => boolean }

/** Read immutable content from the set, and bind only learning state to the
 * original question. An edited/deleted original never replaces this snapshot. */
export const QuestionViewer = forwardRef<QuestionViewerHandle, { question: QuestionSnapshot; onStudyChange?: () => void; contentSource?: 'snapshot' | 'current'; studyOnly?: boolean; reviewDirection?: ReviewDirection; presentation?: 'embedded' | 'page'; gradingRequirements?:string; paperSource?:{paperId:string;paperVersion:number} }>(function QuestionViewer({ question, onStudyChange, contentSource = 'snapshot', studyOnly = false, reviewDirection, presentation = 'embedded',paperSource,gradingRequirements }, ref) {
  const sourceId = question.sourceQuestionId || question.id;
  const partId = question.partId;
  const source = useResource<Question>(questionApiPath(sourceId));
  const { toast, reload, bootstrap } = useApp();
  const adaptive = (bootstrap.settings?.reviewScheduling || DEFAULT_REVIEW_SCHEDULING).strategy === 'fsrs';
  const [answerOpen, setAnswerOpen] = useState(false);
  const [notesMathEnabled,setNotesMathEnabled]=useState(false); const [notes, setNotes] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [similarMode, setSimilarMode] = useState<SimilarQuestionsMode | null>(null);
  useEffect(() => { setSimilarMode(null); }, [sourceId, partId]);
  const study = partId === undefined ? source.data?.study : source.data?.partStudies?.find(state => state.partId === partId) || emptyStudy(sourceId, partId);
  const favorite = source.data?.study?.favorite || false;
  const dirty = notes !== (study?.notes || '')||notesMathEnabled!==!!study?.notesMathEnabled;
  useImperativeHandle(ref, () => ({
    confirmLeave: () => !busy && (!dirty || confirm(tr('学习笔记尚未保存，确定离开这道题？'))),
    hasUnsavedChanges: () => dirty,
    isSaving: () => busy,
    savePendingNotes: async () => { if (busy) throw new Error(tr('学习记录正在保存，请稍后再追加 AI 说明')); if (dirty && !await updateStudy({ notes, notesMathEnabled })) throw new Error(tr('小题笔记未保存，暂未追加 AI 说明')); },
    refreshStudy: source.refresh,
  }), [busy, dirty, notes, notesMathEnabled, sourceId, partId, source.data]);
  // Initialize the editable value before the new question accepts input.
  useLayoutEffect(() => { setNotes(study?.notes || '');setNotesMathEnabled(!!study?.notesMathEnabled); }, [sourceId, partId, study?.notes,study?.notesMathEnabled]);
  useEffect(() => { setReviewDate(study?.nextReviewAt?.slice(0, 10) || ''); }, [sourceId, partId, study?.nextReviewAt]);
  const updateStudy = async (value: Partial<StudyState>, review = false) => {
    if (!source.data || source.error) return false;
    setBusy(true);
    try {
      const whole = value.favorite !== undefined;
      const state = await send<StudyState>(`/api/study/${idPath(sourceId)}${review ? '/review' : ''}`, review ? 'POST' : 'PUT', { ...value, ...(!whole && partId !== undefined ? { partId } : {}) });
      source.setData(partId === undefined || whole ? { ...source.data, study: state } : { ...source.data, partStudies: [...(source.data.partStudies || []).filter(item => item.partId !== partId), state] });
      toast(review ? tr('已记录复习，并安排下次复习') : tr('学习记录已保存')); reload(); onStudyChange?.();
      return true;
    } catch (reason) { toast((reason as Error).message, true); return false; } finally { setBusy(false); }
  };
  const live = !!source.data && !source.error && (partId === undefined || source.data.type === 'group' && source.data.parts?.some(part => part.id === partId && part.type === question.type));
  const sameContent = live && matchesQuestionSnapshot(question, source.data!);
  const readingVocabulary = snapshotVocabulary(question, source.error ? undefined : source.data || undefined);
  const readingConcept = snapshotConcept(question, source.error ? undefined : source.data || undefined);
  const reverse = reviewDirection === 'meaning_to_word' && !!(readingVocabulary || readingConcept);
  return <div className={`question-viewer${presentation === 'page' ? ' question-viewer-page' : ''}`} onClickCapture={event => {
    if (presentation === 'page') return;
    const link = (event.target as HTMLElement).closest('a');
    if (link?.getAttribute('href')?.startsWith('#/') && link.getAttribute('target') !== '_blank' && !link.hasAttribute('data-question-history-review')) { event.preventDefault(); toast(tr('请先关闭看题窗口，再打开其他页面')); }
  }}>
    <div className="question-viewer-layout">
      <div className="question-viewer-main">
        {live && (!reverse || answerOpen) && <div className="question-viewer-feedback"><ReportQuestionAction questionId={sourceId} partId={partId} disabled={busy} snapshotDifferent={contentSource === 'snapshot' && !sameContent} /><SimilarQuestionsLauncher disabled={busy} archived={source.data?.status === 'archived'} onOpen={setSimilarMode} /></div>}
        {live && (!reverse || answerOpen) && similarMode && <SimilarQuestionsPanel key={`${sourceId}:${partId || ''}:${similarMode}`} questionId={sourceId} partId={partId} initialMode={similarMode} snapshotDifferent={contentSource === 'snapshot' && !sameContent} onClose={() => setSimilarMode(null)} />}
        {!studyOnly&&<QuestionReading question={question} answerOpen={answerOpen} onToggle={()=>setAnswerOpen(v=>!v)} title={presentation!=='page'} className={`question-viewer-reading question-body${presentation==='page'?' card':''}`} reverse={reverse} vocabulary={readingVocabulary} concept={readingConcept}/>}
        {!studyOnly&&live&&(contentSource==='current'||!!paperSource||sameContent)&&(!reverse||answerOpen)&&<AiQuestionTools question={question} sourceQuestionId={sourceId} partId={partId} paperSource={paperSource} gradingRequirements={gradingRequirements} sourceVersion={source.data?.updatedAt||source.data?.createdAt||''} onUpdated={()=>{source.refresh();onStudyChange?.();}} beforeAppendNote={async()=>{if(busy)throw new Error(tr('学习记录正在保存，请稍后再追加'));if(dirty&&!await updateStudy({notes,notesMathEnabled}))throw new Error(tr('笔记保存失败，尚未追加AI说明'));}}/>}
        {(!reverse || answerOpen) && <QuestionHistory questionId={sourceId} partId={partId} aggregate={question.type === 'group'} beforeOpenReview={() => presentation === 'page' || !busy && (!dirty || confirm(tr('学习笔记尚未保存，确定离开这道题并打开整卷复盘？')))} />}
        {source.loading ? <Loading text={tr('正在读取学习记录…')} /> : !live ? <div className="notice info">{tr('{0}当前无法保存原题学习记录。', contentSource === 'current' ? tr('当前原题已删除或暂时无法读取，仍展示打开窗口时读取的内容；关闭窗口刷新后重新确认。') : tr('原题已删除或暂时无法读取，仍可查看题集保存的完整题目与解析。'))}{source.error && <button type="button" className="button" onClick={source.refresh}>{tr('重试学习记录')}</button>}</div> : <>
          {(!reverse || answerOpen) && <section className="card question-viewer-notes">
            <h3><Bookmark size={17} />{partId !== undefined ? tr('本小题的学习笔记') : tr('我的学习笔记')}</h3>
            <MarkdownEditor label={tr('我的学习笔记')} heading={tr('学习笔记 Markdown')} rows={5} compact maxLength={500000} allowImages={false} disabled={busy} mathEnabled={notesMathEnabled} onMathEnabledChange={setNotesMathEnabled} value={notes} onChange={setNotes} placeholder={tr('记录理解、错误原因和下一次要验证的问题…')} />
            <div className="form-actions"><span className="muted">{dirty ? tr('有未保存的笔记') : tr('笔记已同步')}</span><button type="button" className="button primary" disabled={busy || !dirty} onClick={() => void updateStudy({ notes, notesMathEnabled })}>{tr('保存笔记')}</button></div>
          </section>}
          {partId !== undefined && source.data && <LegacyGroupStudy question={source.data} />}
          {contentSource === 'snapshot' && !sameContent && !question.groupStemMarkdown && <p className="muted">{tr('原题内容已修改，此处继续展示题集保存时的内容。学习记录仍与原题共用。')}</p>}
        </>}
    {!studyOnly && (!reverse || answerOpen) && <><p className="muted">{contentSource === 'current' ? tr('当前展示原题内容；学习记录同步到对应原题或小题。') : tr('题集保留保存时的内容；AI分析也使用本次阅读的题集版本。')}</p>
    <QuestionCitations question={question.documentLinks===undefined&&sameContent&&source.data?.documentLinks?{...question,documentLinks:source.data.documentLinks}:question}/><section className="card sources-card"><details><summary>{tr('资料来源与常见度依据')}</summary><p>{question.frequency ? tr('F{0} 常见度：', question.frequency) : tr('常见度未标注：')}{customFrequencyBasis(question.frequencyBasis) || tr('经验估计，非统计频率')}{question.frequencyScope && <><br />{tr('适用范围：{0}', question.frequencyScope)}</>}</p>{question.sourceRefs.length ? <ul>{question.sourceRefs.map((sourceRef, index) => <li key={index}>{/^https?:\/\//i.test(sourceRef.url) ? <a href={sourceRef.url} target="_blank" rel="noopener noreferrer">{sourceRef.label || sourceRef.url}</a> : <span>{sourceRef.label || sourceRef.url}</span>}</li>)}</ul> : <p className="muted">{tr('尚未添加参考资料。')}</p>}</details></section></>}
      </div>
      <aside className="question-viewer-aside">
        <section className="card question-viewer-study">
          <div className="section-label">{partId !== undefined ? tr('本小题的学习情况') : tr('学习情况')}</div>
          {(!reverse || answerOpen) && <QuestionStatistics questionId={sourceId} partId={partId} aggregate={question.type === 'group'} />}
          {live && (!reverse || answerOpen) && <>
            <div className="list-toolbar"><h3>{tr('掌握与复习')}</h3><button type="button" className={'button ' + (favorite ? 'favorited' : '')} disabled={busy} onClick={() => void updateStudy({ favorite: !favorite })}><Star size={16} fill={favorite ? 'currentColor' : 'none'} />{favorite ? tr('已收藏') : partId !== undefined ? tr('收藏整组') : tr('加入收藏')}</button></div>
            <p className="muted">{partId !== undefined ? tr('本小题独立记录掌握、复习与笔记；收藏属于整组。') : (adaptive ? tr('掌握程度记录理解深度，FSRS单独记录回忆质量。') : tr('掌握程度与复习日期同步到原题。'))}</p>
            <div className="mastery-buttons">{[0, 1, 2, 3].map(value => <button type="button" key={value} className={study?.mastery === value ? 'selected' : ''} disabled={busy} onClick={() => void updateStudy({ mastery: value }, !adaptive)}><span>{value}</span>{[tr('不会'), tr('需提示'), tr('能独立'), tr('能深入')][value]}</button>)}</div>
            {adaptive ? <ReviewSchedulingPanel questionId={sourceId} partId={partId} vocabulary={!!(readingVocabulary || readingConcept)} concept={!!readingConcept} allowReverse={source.data?.vocabulary?.reverseEnabled !== false} direction={reviewDirection} available={source.data?.status === 'published'} onChanged={() => { source.refresh(); onStudyChange?.(); }} /> : <>
            <dl className="facts"><div><dt>{tr('最近复习')}</dt><dd>{localDate(study?.lastReviewedAt)}</dd></div><div><dt>{tr('下次复习')}</dt><dd>{localDate(study?.nextReviewAt)}</dd></div></dl>
            <div className="study-review-date"><Field label={tr('调整复习日期')}><input type="date" value={reviewDate} onChange={event => setReviewDate(event.target.value)} /></Field><button type="button" className="button full-width" disabled={busy} onClick={() => void updateStudy({ nextReviewAt: reviewDate ? new Date(reviewDate + 'T09:00:00').toISOString() : null })}>{tr('更新日期')}</button></div>
          </>}
          {reverse && !answerOpen && <p className="muted">{tr('先根据独立释义回忆，再展开答案，核对后记录本次回忆质量。')}</p>}
          </>}
        </section>
      </aside>
    </div>
  </div>;
});

function LegacyGroupStudy({ question }: { question: Question }) {
  const [open, setOpen] = useState(false);
  const history = useResource<Paged<{ id: string; mastery: number; reviewedAt: string }>>(open ? `/api/reviews?questionId=${idPath(question.id)}&whole=true&page=1&pageSize=20` : null);
  return <details className="card" onToggle={event => setOpen(event.currentTarget.open)}><summary>{tr('整组历史与公共笔记')}</summary><p className="muted">{tr('原有整组记录保留在这里。它们不会作为每道小题的复习完成记录。')}</p><p>{tr('整组掌握：{0} · 最近复习：{1}', question.study?.mastery == null ? tr('未记录') : `${question.study.mastery}/3`, localDate(question.study?.lastReviewedAt))}</p>{question.study?.notes && <QuestionContent mathEnabled={question.study.notesMathEnabled}>{question.study.notes}</QuestionContent>}{history.loading ? <Loading /> : history.error ? <ErrorNotice message={history.error} retry={history.refresh} /> : history.data?.items.map(item => <p key={item.id}>{tr('{0} · 掌握 {1}/3', localDate(item.reviewedAt), item.mastery)}</p>)}{history.data && history.data.total > 20 && <p className="muted">{tr('最近20次，共{0}次整组复习记录。', history.data.total)}</p>}</details>;
}

/** The library study tools use the exact same per-part editor as
 * snapshot readers, while retaining the material on the surrounding page. */
export const GroupStudyTools = forwardRef<QuestionViewerHandle, { question: Question; onStudyChange?: () => void }>(function GroupStudyTools({ question, onStudyChange }, ref) {
  const [partId, setPartId] = useState(() => new URLSearchParams(location.hash.split('?')[1]).get('part') || question.parts?.[0]?.id || '');
  const viewer = useRef<QuestionViewerHandle>(null);
  useImperativeHandle(ref, () => ({ confirmLeave: () => viewer.current?.confirmLeave() !== false, savePendingNotes: async () => { await viewer.current?.savePendingNotes(); }, refreshStudy: () => viewer.current?.refreshStudy(), hasUnsavedChanges: () => viewer.current?.hasUnsavedChanges() || false, isSaving: () => viewer.current?.isSaving() || false }), []);
  const part = question.parts?.find(item => item.id === partId) || question.parts?.[0];
  if (!part) return null;
  const leaf: QuestionSnapshot = { ...question, ...part, id: `${question.id}::${part.id}`, parts: undefined, sourceQuestionId: question.id, partId: part.id, groupTitle: question.title, groupStemMarkdown: question.stemMarkdown,groupMathEnabled:question.mathEnabled };
  return <section className="group-study-tools"><Field label={tr('选择小题学习记录')}><select value={part.id} onChange={event => { if (viewer.current?.confirmLeave() !== false) setPartId(event.target.value); }}>{question.parts!.map((item, index) => <option key={item.id} value={item.id}>{tr('小题 {0} · {1}', index + 1, item.title)}</option>)}</select></Field><QuestionViewer key={part.id} ref={viewer} question={leaf} contentSource="current" studyOnly presentation="page" onStudyChange={onStudyChange} /></section>;
});

export const QuestionSetQuestionViewer = forwardRef<QuestionViewerHandle, { paperId: string; questionId: string; paperVersion:number; gradingRequirements?:string; presentation?: 'embedded' | 'page' }>(function QuestionSetQuestionViewer({ paperId, questionId, paperVersion,gradingRequirements,presentation }, ref) {
  const { data, loading, error, refresh } = useResource<QuestionSnapshot>(`/api/papers/${idPath(paperId)}/questions/${idPath(questionId)}`);
  if (loading) return <Loading text={tr('正在读取题集中的题目…')} />;
  if (error || !data) return <ErrorNotice message={error || tr('题集中的题目不存在')} retry={refresh} />;
  return <QuestionViewer ref={ref} question={data} paperSource={{paperId,paperVersion}} gradingRequirements={gradingRequirements} presentation={presentation} />;
});
