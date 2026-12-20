import { systemText, locale, tr } from '../../shared/i18n/locale';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, Pause, Play, RotateCcw } from 'lucide-react';
import type { AttemptReviewItem, AttemptReviewOverview, ReviewCardView, ReviewDirection, ReviewRating } from '../../../shared/models/adaptive-review';
import { REVIEW_RATING_LABELS } from '../../shared/i18n/labels';
import { DEFAULT_REVIEW_SCHEDULING } from '../../../shared/models/settings';
import type { Attempt } from '../../../shared/models/types';
import { answerState } from '../../../shared/practice/attempt-timing';
import { idPath, localDate, qs, send, useResource } from '../../shared/lib/api';
import { ErrorNotice, Field, Loading, useApp } from '../../shared/ui/components';
import './review-scheduling.css';

const directionLabels: Record<ReviewDirection, string> = { get standard() { return tr('普通练习'); }, get word_to_meaning() { return tr('顺向 · 看词想释义'); }, get meaning_to_word() { return tr('逆向 · 看释义想词'); } };
const stateLabels: Record<ReviewCardView['state'], string> = { get new() { return tr('尚未建立回忆记录'); }, get learning() { return tr('初学中'); }, get review() { return tr('间隔复习'); }, get relearning() { return tr('重新学习中'); } };
const ratingHints: Record<ReviewRating, string> = { get again() { return tr('想不起来、答错或关键遗漏'); }, get hard() { return tr('独立答对，但回忆吃力'); }, get good() { return tr('能正常独立回答'); }, get easy() { return tr('完整回答且几乎不费力'); } };
const localInput = (value: string | null) => { if (!value) return ''; const date = new Date(value); if (!Number.isFinite(date.getTime())) return ''; return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const shortDue = (value: string) => new Intl.DateTimeFormat(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));

export function ReviewSchedulingPanel({ questionId, partId, vocabulary = false, concept = false, allowReverse = true, direction: initialDirection, attemptId, leafId, onChanged, available = true, onlyAgain = false }: {
  questionId: string; partId?: string; vocabulary?: boolean; concept?: boolean; allowReverse?: boolean; direction?: ReviewDirection; attemptId?: string; leafId?: string; onChanged?: () => void; available?: boolean; onlyAgain?: boolean;
}) {
  const { bootstrap, reload, toast } = useApp();
  const strategy = (bootstrap.settings?.reviewScheduling || DEFAULT_REVIEW_SCHEDULING).strategy;
  const [requestedDirection, setDirection] = useState<ReviewDirection>(initialDirection || (vocabulary ? 'word_to_meaning' : 'standard'));
  // New reviews follow the current source policy. Existing attempt corrections
  // retain their frozen direction and never rewrite historical memory events.
  const readOnlyDirection = !attemptId && !allowReverse && initialDirection === 'meaning_to_word';
  const direction = !attemptId && !allowReverse && !initialDirection && requestedDirection === 'meaning_to_word' ? 'word_to_meaning' : requestedDirection;
  useEffect(() => { setDirection(initialDirection || (vocabulary ? 'word_to_meaning' : 'standard')); }, [questionId, partId, initialDirection, vocabulary, allowReverse, attemptId]);
  const resource = useResource<ReviewCardView>(strategy === 'fsrs' && available ? `/api/review-scheduler/card?${qs({ questionId, partId, direction, attemptId, leafId })}` : null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [dueAt, setDueAt] = useState('');
  const manualRequest = useRef<{ identity: string; rating: ReviewRating; id: string } | null>(null);
  useEffect(() => { setDueAt(localInput(resource.data?.dueAt || null)); }, [resource.data?.dueAt, direction]);
  if (strategy !== 'fsrs') return null;
  if (!available) return <p className="review-scheduling-help">{tr('题目发布后可记录自适应复习，现有笔记和掌握程度继续保留。')}</p>;
  const changed = () => { resource.refresh(); reload(); onChanged?.(); };
  const rate = async (rating: ReviewRating | null) => {
    if (readOnlyDirection) return;
    setBusy(true); setError('');
    try {
      if (attemptId && leafId) await send(`/api/review-scheduler/attempts/${idPath(attemptId)}/rating`, 'POST', { leafId, rating });
      else if (rating) {
        const identity = JSON.stringify([questionId, partId || null, direction]);
        if (manualRequest.current?.identity !== identity || manualRequest.current.rating !== rating) manualRequest.current = { identity, rating, id: crypto.randomUUID() };
        await send('/api/review-scheduler/review', 'POST', { questionId, ...(partId ? { partId } : {}), direction, rating, requestId: manualRequest.current.id });
        manualRequest.current = null;
      }
      changed(); toast(rating ? tr('{0}回忆评级：{1}', attemptId ? tr('已更正本次') : tr('已记录'), REVIEW_RATING_LABELS[rating]) : tr('已恢复本次自动评级'));
    } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  };
  const configure = async (values: { suspended?: boolean; dueAt?: string | null }) => {
    if (readOnlyDirection) return;
    setBusy(true); setError('');
    try { await send('/api/review-scheduler/card', 'PATCH', { questionId, ...(partId ? { partId } : {}), direction, ...values }); changed(); toast(values.suspended === undefined ? tr('复习日期已更新') : values.suspended ? tr('已暂停此项复习') : tr('已恢复此项复习')); }
    catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  };
  const value = resource.data;
  return <div className="review-scheduling" aria-label={attemptId ? tr('本次回忆评级') : tr('自适应复习')}>
    <div className="review-scheduling-heading"><h3><CalendarClock size={16} />{attemptId ? tr('本次回忆评级') : tr('自适应复习')}</h3><span className="badge">FSRS</span></div>
    {vocabulary && !attemptId && !initialDirection && <div className="review-scheduling-direction"><Field label={tr('复习方向')}><select disabled={busy} value={direction} onChange={event => setDirection(event.target.value as ReviewDirection)}><option value="word_to_meaning">{concept ? tr('顺向 · 看概念想含义') : directionLabels.word_to_meaning}</option><option value="meaning_to_word" disabled={!allowReverse}>{!allowReverse ? tr('逆向（此词卡已关闭）') : concept ? tr('逆向 · 看描述想概念') : directionLabels.meaning_to_word}</option></select></Field></div>}
    {vocabulary && !attemptId && !allowReverse && <p className="review-scheduling-help">{readOnlyDirection ? tr('原题已关闭逆向练习，此处只读查看该方向的既有记录。') : tr('原题已关闭逆向练习，当前仅安排顺向复习；既有逆向作答与记录仍保留。')}</p>}
    {resource.loading ? <Loading text={tr('正在计算复习安排…')} /> : resource.error ? <ErrorNotice message={resource.error} retry={resource.refresh} /> : value && <>
      <p className="review-scheduling-summary">{value.suspended ? tr('已暂停自动复习') : stateLabels[value.state]}{value.latestRating ? tr(' · 最近{0}', REVIEW_RATING_LABELS[value.latestRating]) : ''}{attemptId ? tr(' · 更正只作用于原作答事件') : ''}</p>
      <dl className="review-scheduling-facts"><div><dt>{tr('下次复习')}</dt><dd>{value.suspended ? tr('暂停中') : localDate(value.dueAt)}</dd></div><div><dt>{tr('有效回忆记录')}</dt><dd>{locale() === 'en' ? value.eventCount.toLocaleString(locale()) : tr('{0} 次', value.eventCount)}</dd></div>{value.card && <><div><dt>{tr('复习次数／遗忘次数')}</dt><dd>{tr('{0}／{1}', value.card.memory.reps, value.card.memory.lapses)}</dd></div><div><dt>{tr('最近复习')}</dt><dd>{localDate(value.lastReviewedAt)}</dd></div></>}</dl>
      {value.canReview && !readOnlyDirection ? <><div className="review-rating-buttons" role="group" aria-label={tr('选择回忆评级')}>{value.preview.map(preview => <button type="button" key={preview.rating} className={`rating-${preview.rating} ${value.latestRating === preview.rating ? 'selected' : ''}`} disabled={busy || onlyAgain && preview.rating !== 'again'} title={onlyAgain && preview.rating !== 'again' ? tr('本次回答错误、有关键遗漏或提前查看参考，需选择重学') : tr('{0}；下次{1}', ratingHints[preview.rating], localDate(preview.dueAt))} onClick={() => void rate(preview.rating)}><strong>{REVIEW_RATING_LABELS[preview.rating]}</strong><small>{tr('下次 {0}', shortDue(preview.dueAt))}</small></button>)}</div><p className="review-scheduling-help">{onlyAgain ? tr('本次回答错误、有关键遗漏或提前查看参考，仅能记录“重学”；完成一次独立正确回忆后可选择其他评级。') : tr('先独立回忆并核对答案，再选择。“困难”表示完整答对但吃力；关键遗漏请选择“重学”。')}</p></> : <p className="review-scheduling-help">{systemText(value.reason) || tr('当前不能记录回忆评级。')}</p>}
      {attemptId && value.canReview && <button type="button" className="text-button" disabled={busy} onClick={() => void rate(null)}><RotateCcw size={12} />{tr('恢复本次自动评级')}</button>}
      {!attemptId && !readOnlyDirection && <details className="review-scheduling-controls"><summary>{tr('暂停或调整复习日期')}</summary><div className="review-scheduling-actions"><button type="button" className="button" disabled={busy} onClick={() => void configure({ suspended: !value.suspended })}>{value.suspended ? <Play size={13} /> : <Pause size={13} />}{value.suspended ? tr('恢复复习') : tr('暂停复习')}</button></div><Field label={tr('下次复习时间')} hint={tr('按设备本地时间设置，不增加复习次数。')}><input type="datetime-local" value={dueAt} disabled={busy} onChange={event => setDueAt(event.target.value)} /></Field><div className="review-scheduling-actions"><button type="button" className="button" disabled={busy || !dueAt} onClick={() => { const timestamp = new Date(dueAt); if (!Number.isFinite(timestamp.getTime())) { setError(tr('请选择有效日期和时间')); return; } void configure({ dueAt: timestamp.toISOString() }); }}>{tr('保存复习时间')}</button><button type="button" className="button" disabled={busy} onClick={() => void configure({ dueAt: null })}>{tr('恢复算法排期')}</button></div></details>}
    </>}{error && <ErrorNotice message={error} />}
  </div>;
}

interface AttemptReviewContextValue { attempt: Attempt; data: AttemptReviewOverview | null; loading: boolean; error: string; refresh: () => void }
const AttemptReviewContext = createContext<AttemptReviewContextValue | null>(null);
export function AttemptReviewProvider({ attempt, children }: { attempt: Attempt; children: ReactNode }) {
  const { bootstrap } = useApp();
  const enabled = !attempt.focusSessionId && (bootstrap.settings?.reviewScheduling || DEFAULT_REVIEW_SCHEDULING).strategy === 'fsrs' && attempt.status === 'submitted';
  const resource = useResource<AttemptReviewOverview>(enabled ? `/api/review-scheduler/attempts/${idPath(attempt.id)}` : null);
  const token = `${attempt.id}:${attempt.updatedAt || attempt.submittedAt || ''}:${attempt.status}`, seen = useRef(token);
  useEffect(() => { if (seen.current !== token) { seen.current = token; resource.refresh(); } }, [token, resource.refresh]);
  return <AttemptReviewContext.Provider value={{ attempt, data: resource.data, loading: resource.loading, error: resource.error, refresh: resource.refresh }}>{children}</AttemptReviewContext.Provider>;
}
export function AttemptReviewSummary() {
  const context = useContext(AttemptReviewContext), { bootstrap } = useApp();
  if(context?.attempt.focusSessionId)return <div className="notice info"><CalendarClock size={17}/><span>{tr('此处保留实际作答结果；回忆评级在专注复习会话中记录。')}</span></div>;
  if (!context || context.attempt.status !== 'submitted' || (bootstrap.settings?.reviewScheduling || DEFAULT_REVIEW_SCHEDULING).strategy !== 'fsrs') return null;
  if (context.error) return <ErrorNotice message={tr('自适应复习记录读取失败：{0}', context.error)} retry={context.refresh} />;
  if (context.loading) return <p className="review-scheduling-help">{tr('正在读取本次复习安排…')}</p>;
  return <div className="notice info"><CalendarClock size={17} /><span>{tr('FSRS已记录 {0} 项回忆。可在各题下方更正本次评级；掌握程度、分数与回忆评级分别记录，漏答和未判不更新记忆。', context.data?.items.filter(item => item.eventId).length || 0)}</span></div>;
}
export function AttemptReviewControls({ leafId, onChanged }: { leafId: string; onChanged?: () => void }) {
  const context = useContext(AttemptReviewContext); const [open, setOpen] = useState(false);
  const item: AttemptReviewItem | undefined = context?.data?.items.find(value => value.leafId === leafId);
  if (!context || context.attempt.focusSessionId || !item) return null;
  const question = context.attempt.questions.find(value => value.id === leafId);
  const state = context.attempt.answerStates?.[leafId] || (question ? answerState(question, context.attempt.answers[leafId], true, question.points ?? context.attempt.scoring?.questionPoints[leafId]) : 'ungraded');
  const onlyAgain = state !== 'correct' || !!context.attempt.referenceViewedAt;
  return <details className="attempt-review-scheduling" onToggle={event => setOpen(event.currentTarget.open)}><summary><CalendarClock size={15} />{tr('自适应复习')}<small>{item.rating ? tr('{0} · {1}', item.ratingSource === 'automatic' ? tr('已自动记录') : tr('已确认'), REVIEW_RATING_LABELS[item.rating]) : item.eligible ? tr('确认本次回忆质量') : tr('暂不更新记忆')}</small></summary>{open && (item.eligible ? <ReviewSchedulingPanel questionId={item.questionId} partId={item.partId} direction={item.direction} attemptId={context.attempt.id} leafId={leafId} onlyAgain={onlyAgain} onChanged={() => { context.refresh(); onChanged?.(); }} /> : <p className="review-scheduling-summary">{systemText(item.reason) || tr('本题未满足记录回忆的条件。')}</p>)}</details>;
}
