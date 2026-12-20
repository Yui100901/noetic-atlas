import { systemText, tr } from '../../shared/i18n/locale';
import {qualityContext} from '../../shared/i18n/quality';
import type {QualityRule} from '../../../shared/models/content-quality';
import { QUESTION_FEEDBACK_KIND_LABELS, QUESTION_FEEDBACK_STATUS_LABELS, QUESTION_FEEDBACK_VERDICT_LABELS } from '../../shared/i18n/labels';
import {QualitySource} from '../content-quality/quality-source';
import { useEffect, useState } from 'react';
import { AlertCircle, Check, Search, Sparkles, X } from 'lucide-react';
import { type FeedbackCandidates, type QuestionFeedbackStatus, type QuestionFeedbackView } from '../../../shared/models/question-feedback';
import type { Question } from '../../../shared/models/types';
import { idPath, questionApiPath, localDate, send, useResource } from '../../shared/lib/api';
import { ErrorNotice, Field, Loading, Markdown } from '../../shared/ui/components';
import { notifyFeedbackChanged } from './feedback-state';

const relationLabels: Record<string, string> = { get similar() { return tr('相似内容'); }, get conflict() { return tr('可能冲突'); }, get supports() { return tr('支持反馈'); }, get unrelated() { return tr('关联不足'); } };
export function FeedbackDetail({ feedback, rule, busy, onReview, onUpdated, onClose, embedded = false }: { feedback: QuestionFeedbackView; rule: QualityRule; busy: boolean; onReview: () => void; onUpdated: (feedback: QuestionFeedbackView) => void; onClose: () => void; embedded?: boolean }) {
  const source = useResource<Question>(!embedded && feedback.sourceAvailable ? questionApiPath(feedback.questionId) : null);
  const [compare, setCompare] = useState(false), [note, setNote] = useState(feedback.note || ''), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const candidates = useResource<FeedbackCandidates>(compare ? `/api/question-feedback/${idPath(feedback.id)}/candidates` : null);
  useEffect(() => { setCompare(false); setNote(feedback.note || ''); setError(''); }, [feedback.id]);
  async function resolve(status: QuestionFeedbackStatus) {
    setSaving(true); setError('');
    try { const value = await send<QuestionFeedbackView>(`/api/question-feedback/${idPath(feedback.id)}/resolve`, 'POST', { status, note, expectedUpdatedAt: feedback.updatedAt }); onUpdated(value); notifyFeedbackChanged(); }
    catch (reason) { setError((reason as Error).message); } finally { setSaving(false); }
  }
  return <section className={`${embedded?'quality-feedback-evidence':'card'} form-stack feedback-detail`} aria-label={embedded?tr('反馈复核证据'):tr('反馈核查详情')}>
    <div className="list-toolbar"><div><h2>{feedback.questionTitle}</h2><p className="muted">{QUESTION_FEEDBACK_KIND_LABELS[feedback.kind]} · {QUESTION_FEEDBACK_STATUS_LABELS[feedback.status]} · {localDate(feedback.createdAt)}{feedback.partId ? tr(' · 小题 {0}', feedback.partId) : ''}</p></div><div className="feedback-actions">{!embedded&&<button type="button" className="button" disabled={busy || saving || !feedback.sourceAvailable} onClick={onReview}><Sparkles size={15} />{tr('AI复核本条')}</button>}<button type="button" className="button" disabled={busy || saving} onClick={() => setCompare(value => !value)}><Search size={15} />{compare ? tr('收起站内比对') : tr('站内查找相似与冲突')}</button>{!embedded&&<button type="button" className="button" disabled={saving} onClick={onClose}><X size={15} />{tr('收起详情')}</button>}</div></div>
    <div className="feedback-description"><strong>{feedback.origin==='quality'?tr('系统复核上下文'):tr('用户反馈')}</strong><p>{feedback.origin === 'quality' ? qualityContext(rule,feedback.description) : feedback.description}</p></div>
    {feedback.sourceChanged && <p className="notice">{tr('原题在反馈提交后发生变化，请核对反馈是否仍适用于当前版本。')}</p>}
    {!feedback.sourceAvailable && <p className="notice">{tr('原题或对应小题已不可用，仍保留反馈与已有核查记录。')}</p>}
    {!embedded&&(source.loading && feedback.sourceAvailable ? <Loading /> : source.error ? <ErrorNotice message={source.error} retry={source.refresh} /> : source.data && <details open><summary>{tr('当前原题与参考答案')}</summary><QualitySource question={source.data} partId={feedback.partId}/></details>)}
    {feedback.review && <div className="feedback-ai-review form-stack"><div><span className={`badge feedback-verdict-${feedback.review.verdict}`}>{QUESTION_FEEDBACK_VERDICT_LABELS[feedback.review.verdict]}</span><small className="muted"> {tr('AI复核建议 · {0} · 比较{1}条站内候选', localDate(feedback.review.reviewedAt), feedback.review.candidateCount)}</small></div><Markdown>{feedback.review.reason.startsWith('本轮原题内容被截取或图片未发送，需核对完整材料后判断。') ? systemText(feedback.review.reason) : feedback.review.reason}</Markdown>{feedback.review.suggestion && <><h3>{tr('建议处理')}</h3><Markdown>{feedback.review.suggestion}</Markdown></>}{feedback.review.comparisons.length > 0 && <ul>{feedback.review.comparisons.map((item, index) => <li key={index}><strong>{relationLabels[item.relation] || item.relation}</strong> {tr('· {0}{1}：{2}', item.questionId, item.partId ? ` / ${item.partId}` : '', item.reason)}</li>)}</ul>}<a className="button" href={`#/analytics?tab=ai&run=${idPath(feedback.review.runId)}`}>{tr('查看本次AI处理记录')}</a><p className="muted">{tr('AI结果不会自动修改反馈状态、标准答案或题目发布状态。')}</p></div>}
    {feedback.lastFailure && <div className="notice error"><AlertCircle size={18} /><div><strong>{tr('上次AI复核失败：{0}', systemText(feedback.lastFailure.failure.message))}</strong><p>{feedback.lastFailure.failure.code} · {systemText(feedback.lastFailure.failure.recommendation)}</p>{feedback.lastFailure.auditId && <a className="button" href={`#/analytics?tab=ai&run=${idPath(feedback.lastFailure.auditId)}`}>{tr('查看失败诊断')}</a>}</div></div>}
    {compare && <div className="feedback-candidates form-stack"><h3>{tr('站内相似与冲突候选')}</h3>{candidates.loading ? <Loading /> : candidates.error ? <ErrorNotice message={candidates.error} retry={candidates.refresh} /> : candidates.data && <><p className="muted">{tr('{0} · 最多{1}条。相似不代表重复或有误，请比较前提、选项和答案。', systemText(candidates.data.scope), candidates.data.limit)}</p>{candidates.data.items.length ? candidates.data.items.map(candidate => <details open key={candidate.id}><summary>{candidate.title} · {systemText(candidate.reason)}</summary><div className="feedback-candidate-content"><QualitySource question={{...candidate,id:candidate.questionId}} partId={candidate.partId}/></div></details>) : <p className="muted">{tr('当前未检索到合适候选；这不代表反馈已被否定。')}</p>}</>}</div>}
    {!embedded&&<>
    <Field label={tr('核查结论／处理备注')} hint={tr('标为已解决或忽略时必须填写依据、修订位置或忽略原因。')}><textarea rows={3} maxLength={5000} value={note} disabled={busy || saving} onChange={event => setNote(event.target.value)} /></Field>
    {error && <ErrorNotice message={error} />}
    <div className="feedback-actions"><button type="button" className="button primary" disabled={busy || saving || feedback.status === 'confirmed'} onClick={() => void resolve('confirmed')}><Check size={15} />{tr('确认存在问题')}</button><button type="button" className="button" disabled={busy || saving || feedback.status === 'resolved' || !note.trim()} onClick={() => void resolve('resolved')}>{tr('标为已解决')}</button><button type="button" className="button" disabled={busy || saving || feedback.status === 'dismissed' || !note.trim()} onClick={() => void resolve('dismissed')}>{tr('忽略反馈')}</button><button type="button" className="button" disabled={busy || saving || feedback.status === 'pending'} onClick={() => void resolve('pending')}>{tr('重新待核查')}</button></div>
    </>}
  </section>;
}
