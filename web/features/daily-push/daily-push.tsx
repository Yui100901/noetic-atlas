import { planReason } from '../../shared/i18n/study-labels';
import { locale, tr } from '../../shared/i18n/locale';
import { LearningPlanCard,planHref } from './learning-plan-card';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, RefreshCw, Settings2 } from 'lucide-react';
import type { DailyPushCheckResponse, DailyPushOverview, DailyPushRecord, DailyPushView } from '../../../shared/models/daily-push';
import { href, idPath, request, send } from '../../shared/lib/api';
import { useApp } from '../../shared/ui/components';
import './daily-push.css';

interface DailyContext {
  overview: DailyPushOverview | null; loading: boolean; error: string;
  refresh: (check?: boolean) => Promise<void>; markRead: (record: DailyPushRecord) => Promise<void>;
}
const DailyPushContext = createContext<DailyContext | null>(null);
export function useDailyPush() { const context = useContext(DailyPushContext); if (!context) throw new Error(tr('每日推题尚未就绪')); return context; }
const points = (value: number) => Number(value.toFixed(2)).toLocaleString(locale());
const examActive = () => document.body.classList.contains('exam-active');

/** Only ask for a mutation when this local calendar day is due and missing.
 * The service remains authoritative and protects against duplicate requests. */
function due(overview: DailyPushOverview): boolean {
  if (!overview.config.enabled || overview.today || overview.plan || examActive()) return false;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: overview.config.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const hour = parts.find(part => part.type === 'hour')?.value || '00', minute = parts.find(part => part.type === 'minute')?.value || '00';
    return `${hour}:${minute}` >= overview.config.scheduleTime;
  } catch { return false; }
}

export function DailyPushProvider({ children }: { children: ReactNode }) {
  const { bootstrap, reload } = useApp();
  const [overview, setOverview] = useState<DailyPushOverview | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const mounted = useRef(true), pending = useRef(false), queued = useRef<boolean | null>(null);
  const refresh: DailyContext['refresh'] = useCallback(async (check = true) => {
    if (examActive()) return;
    if (pending.current) { queued.current = queued.current === true || check; return; }
    pending.current = true;
    try {
      let value = await request<DailyPushOverview>('/api/daily-push');
      if (check && due(value) && !examActive()) {
        const result = await send<DailyPushCheckResponse>('/api/daily-push/check', 'POST');
        value = result.overview; if (result.generated) reload();
      }
      if (mounted.current) { setOverview(value); setError(''); }
    } catch (reason) { if (mounted.current) setError((reason as Error).message); }
    finally {
      pending.current = false;
      if (mounted.current) {
        setLoading(false);
        if (queued.current !== null) { const next = queued.current; queued.current = null; queueMicrotask(() => void refresh(next)); }
      }
    }
  }, [reload]);
  useEffect(() => {
    mounted.current = true;
    const trigger = () => { if (document.visibilityState === 'visible') void refresh(true); };
    // The settings effect below performs the initial refresh as well.
    const timer = setInterval(trigger, 30_000);
    const exam = (event: Event) => { if (!(event as CustomEvent).detail) trigger(); };
    window.addEventListener('hashchange',trigger);window.addEventListener('focus', trigger); document.addEventListener('visibilitychange', trigger); window.addEventListener('noetic-atlas-exam-state', exam);
    return () => { mounted.current = false; clearInterval(timer); window.removeEventListener('hashchange',trigger);window.removeEventListener('focus', trigger); document.removeEventListener('visibilitychange', trigger); window.removeEventListener('noetic-atlas-exam-state', exam); };
  }, [refresh]);
  useEffect(() => {
    // StrictMode disposes its probe effect before the next microtask. Settings
    // updates still refresh immediately, without a second initial request.
    let disposed = false;
    queueMicrotask(() => { if (!disposed) void refresh(true); });
    return () => { disposed = true; };
  }, [bootstrap.settings?.updatedAt, refresh]);
  const markRead = useCallback(async (record: DailyPushRecord) => {
    if (record.readAt || examActive()) return;
    await send(`/api/daily-push/${idPath(record.id)}/read`, 'POST');
    await refresh(false);
  }, [refresh]);
  return <DailyPushContext.Provider value={{ overview, loading, error, refresh, markRead }}>{children}</DailyPushContext.Provider>;
}

type DailyProgress = DailyPushView['progress'];
const progressLabels: Record<DailyProgress['status'], string> = { get not_started() { return tr('未开始'); }, get in_progress() { return tr('作答中'); }, get submitted() { return tr('已提交'); }, get completed() { return tr('已完成'); }, get unavailable() { return tr('进度不可用'); } };
function progressText(progress: DailyProgress): string {
  if (progress.status === 'unavailable') return tr('进度暂不可用');
  if (!progress.detailsAvailable) return tr('{0} · 作答明细不可用', progressLabels[progress.status]);
  return tr('{0} · 已答 {1}/{2} 题', progressLabels[progress.status], progress.answeredQuestions, progress.totalQuestions);
}
function coverageText(progress: DailyProgress): string {
  return tr('已覆盖 {0}/{1} 分', points(progress.answeredPoints), points(progress.totalPoints));
}
function progressAction(today: DailyPushView) {
  const progress = today.progress;
  if (progress?.resultAttemptId) return { target: href('attempts', progress.resultAttemptId), label: tr('查看今日结果') };
  if (progress?.resumeAttemptId) return { target: href('attempts', progress.resumeAttemptId), label: tr('继续今日推荐') };
  if (today.paperId && today.paperAvailable) return { target: href('papers', today.paperId), label: progress?.status === 'not_started' ? tr('开始今日推荐') : tr('查看今日题集') };
  return null;
}
function DailyProgressDisplay({ progress }: { progress: DailyProgress }) {
  const available = progress.status !== 'unavailable' && progress.detailsAvailable;
  const description = progressText(progress);
  const submitted = ['submitted', 'completed'].includes(progress.status);
  const notes = !progress.detailsAvailable && progress.status !== 'unavailable'
    ? [tr('作答明细已清理或重置，无法确认已答题数。')]
    : [
      progress.pendingGradingCount > 0 ? tr('主观题待判 {0} 题', progress.pendingGradingCount) : '',
      progress.omittedQuestions > 0 && submitted ? tr('漏答 {0} 题', progress.omittedQuestions) : '',
      !progress.historyAvailable && submitted ? tr('历史卷面已清理，进度仍保留') : '',
    ].filter(Boolean);
  return <div className={`daily-push-progress is-${progress.status}`} aria-label={tr('每日推荐作答进度')}>
    <div className="daily-push-progress-summary"><span>{description}</span>{available && <span title={tr('已覆盖分值是已填写题目的满分合计，并非实际得分。')}>{coverageText(progress)}</span>}</div>
    {available && <progress className="daily-push-progress-meter" max={100} value={Math.max(0, Math.min(100, progress.percent))} aria-label={tr('每日推荐完成比例')} aria-valuetext={tr('{0}，{1}', description, coverageText(progress))} />}
    {notes.length > 0 && <p className="daily-push-progress-note">{notes.join(' · ')}</p>}
  </div>;
}

/** Dashboard and other learning suggestions reuse the current day's state. */
export function DailyPushQuickLink() {
  const { overview, refresh, markRead } = useDailyPush();
  useEffect(() => { void refresh(false); }, [refresh]);
  const today = overview?.today;
  const action = today ? progressAction(today) : null;
  if(overview?.plan)return <a className="button feature-entry daily-push-quick-link" href={planHref(overview.plan.id)}><CalendarDays size={16}/>{tr('今日学习计划 · {0}/{1}项', overview.plan.progress.completed, overview.plan.progress.total)}<ArrowRight size={15}/></a>;
  const disabled = !!overview && !overview.config.enabled;
  const target = action?.target || (disabled ? '#/settings?tab=review&sub=daily' : '#/papers');
  const label = action?.label || (disabled ? tr('开启每日推荐') : tr('查看每日推荐'));
  return <a className="button feature-entry daily-push-quick-link" href={target} aria-label={label} onClick={() => { if (action && today) void markRead(today).catch(() => {}); }}><CalendarDays size={16} /><span className="daily-push-quick-copy"><span>{label}</span>{today?.progress && <span className="daily-push-quick-progress" aria-label={tr('每日推荐作答进度')}><span>{progressText(today.progress)}</span>{today.progress.status !== 'unavailable' && (today.progress.detailsAvailable ? <span title={tr('已覆盖分值是已填写题目的满分合计，并非实际得分。')}>{coverageText(today.progress)}{today.progress.pendingGradingCount > 0 ? tr(' · 待判 {0} 题', today.progress.pendingGradingCount) : ''}</span> : <span>{tr('作答明细已清理或重置')}</span>)}</span>}</span></a>;
}

/** Daily recommendations live alongside the ordinary sets they create. */
export function DailyPushCard() {
  const { overview, loading, error, refresh, markRead } = useDailyPush();
  useEffect(() => { void refresh(false); }, [refresh]);
  const [checking, setChecking] = useState(false);
  const today = overview?.today;
  const action = today ? progressAction(today) : null;
  const attemptAction = !!(today?.progress?.resultAttemptId || today?.progress?.resumeAttemptId);
  const read = () => { if (today) void markRead(today).catch(() => {}); };
  const check = async () => { setChecking(true); try { await refresh(true); } finally { setChecking(false); } };
  let description = tr('正在检查今日推荐…');
  if (overview) description = today
    ? tr('复习 {0} 分 · 新题 {1} 分 · 合计 {2} 分{3}', points(today.reviewPoints), points(today.newPoints), points(today.totalPoints), today.shortfall ? tr(' · 距目标还差 {0} 分', points(today.shortfall)) : '')
    : overview.config.enabled
      ? tr('每天 {0} 生成 · 复习 {1} 分，新题 {2} 分', overview.config.scheduleTime, points(overview.config.reviewPoints), points(overview.config.newPoints))
      : tr('尚未开启 · 默认每天复习30分、新题20分');
  const unavailable = today && !today.paperAvailable
    ? today.paperId ? tr('今日题集已归档或删除，往期推荐可在题集库查找。') : planReason(today.reason || '') || tr('所选范围暂无可练习题目，请调整领域或分类。')
    : null;
  if(overview?.plan)return <LearningPlanCard plan={overview.plan} onRefresh={()=>void refresh(false)}/>;
  return <section className={`card daily-push-card ${today && !today.readAt ? 'unread' : ''} ${today?.shortfall ? 'has-shortfall' : ''}`} role="status" aria-label={tr('每日推荐')}>
    <span className="daily-push-card-icon"><CalendarDays size={21} /></span>
    <div className="daily-push-card-copy"><div><strong>{tr('每日推荐')}</strong>{today && <span className="daily-push-card-date">{today.dateKey}</span>}{today && !today.readAt && <span className="badge">{tr('新推送')}</span>}</div><p>{description}</p>{today?.progress && <DailyProgressDisplay progress={today.progress} />}{overview?.config.goals?.length&&today?<p className="daily-push-card-hint">{tr('今天沿用已生成的推荐，多目标安排从后续日期生效。')}</p>:null}{unavailable && <p className="daily-push-card-hint">{unavailable}</p>}{error && <p className="daily-push-card-error" role="alert">{error}</p>}</div>
    <div className="daily-push-card-actions">{action && attemptAction && <a className="button primary" href={action.target} onClick={read}>{action.label}<ArrowRight size={15} /></a>}{today?.progress?.resumeAttemptId && action?.target !== href('attempts', today.progress.resumeAttemptId) && <a className="button" href={href('attempts', today.progress.resumeAttemptId)} onClick={read}>{tr('继续今日推荐')}</a>}{today?.paperId && today.paperAvailable
      ? <a className={`button ${!attemptAction ? 'primary' : ''}`} href={href('papers', today.paperId)} onClick={read}>{tr('打开今日题集')}<ArrowRight size={15} /></a>
      : !action && overview && !overview.config.enabled && <a className="button primary" href="#/settings?tab=review&sub=daily">{tr('开启每日推荐')}<ArrowRight size={15} /></a>}
      <button className="icon-button" type="button" disabled={checking || loading && !overview} aria-label={tr('检查今日推荐')} title={tr('检查今日推荐')} onClick={() => { void check(); }}><RefreshCw size={17} className={checking ? 'daily-push-checking' : ''} /></button>
      <a className="icon-button" href="#/settings?tab=review&sub=daily" aria-label={tr('设置每日推荐')} title={tr('设置每日推荐')}><Settings2 size={17} /></a>
    </div>
  </section>;
}
