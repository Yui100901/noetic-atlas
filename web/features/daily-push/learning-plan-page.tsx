import { planReason, planTitle } from '../../shared/i18n/study-labels';
import { systemText, tr } from '../../shared/i18n/locale';
import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Play, RefreshCw, Settings2 } from 'lucide-react';
import type { LearningDayView } from '../../../shared/models/learning-plan';
import { idPath, send, useResource } from '../../shared/lib/api';
import {
  Empty,
  ErrorNotice,
  Field,
  Loading,
  PageHeader,
  Pagination,
  useApp,
} from '../../shared/ui/components';
import { launchPlan, PlanProgress } from './learning-plan-card';
import { LearningPlanHistory } from './learning-plan-history';
import './learning-plan.css';
import { LearningWeekCard } from './learning-week';

export function LearningPlanPage({ id }: { id: string }) {
  const resource = useResource<LearningDayView>(`/api/learning-plans/${idPath(id)}`),
    { bootstrap } = useApp(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [goalId, setGoalId] = useState(
      () => new URLSearchParams(window.location.hash.split('?')[1]).get('goalId') || '',
    ),
    [status, setStatus] = useState('all'),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(20);
  const day = resource.data;
  useEffect(() => {
    if (day && !day.readAt)
      void send(`/api/learning-plans/${idPath(day.id)}/read`, 'POST', {}).catch(() => {});
  }, [day?.id]);
  useEffect(() => setPage(1), [goalId, status]);
  const start = async (options: { goalId?: string; mode?: 'focus' | 'practice' }) => {
    setBusy(true);
    setError('');
    try {
      await launchPlan(id, options);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (resource.loading) return <Loading />;
  if (resource.error || !day)
    return (
      <ErrorNotice message={resource.error || tr('学习计划不存在')} retry={resource.refresh} />
    );
  const tasks = day.tasks.filter(
    (t) =>
      (!goalId || t.goalId === goalId) &&
      (status === 'all' ||
        (status === 'completed'
          ? !!day.taskProgress[t.id]?.completedAt
          : !day.taskProgress[t.id]?.completedAt)),
  );
  const visible = tasks.slice((page - 1) * pageSize, page * pageSize),
    finished =
      day.progress.total === day.progress.completed &&
      !day.focusDrafts.length &&
      !day.practiceDrafts.length;
  return (
    <article className="learning-plan-page">
      <a className="back-link" href="#/papers">
        <ArrowLeft size={15} />
        {tr('返回题集列表')}
      </a>
      <PageHeader
        eyebrow="DAILY LEARNING PLAN"
        title={planTitle(day)}
        description={tr(
          '{0} · 已安排 {1} 分 · 目标 {2} 分',
          day.timeZone,
          day.totalPoints,
          day.targetReviewPoints + day.targetNewPoints,
        )}
        actions={
          <>
            <button className="button" type="button" disabled={busy} onClick={resource.refresh}>
              <RefreshCw size={15} />
              {tr('刷新进度')}
            </button>
            <a className="button" href="#/settings?tab=review&sub=daily">
              <Settings2 size={15} />
              {tr('调整计划')}
            </a>
          </>
        }
      />
      {error && <ErrorNotice message={error} />}
      <LearningWeekCard />
      {day.timeBudget && (
        <section className="card">
          <h2>{tr('今日时间安排')}</h2>
          <p>
            {tr(
              '预算 {0} 分钟，预计 {1} 分钟；{2} 项按已计时单题样本，{3} 项使用题型默认估时。',
              Math.round(day.timeBudget.targetSeconds / 60),
              Math.ceil(day.timeBudget.estimatedSeconds / 60),
              day.timeBudget.measuredTasks,
              day.timeBudget.defaultTasks,
            )}
          </p>
          <p className="muted">
            {tr(
              '估时不代表实际耗时。{0}',
              day.timeBudget.limited
                ? tr('已按时间或容量限制控制任务量；剩余到期任务可到实时复习队列处理。')
                : tr('当前可用任务已全部安排。'),
            )}
          </p>
        </section>
      )}
      <section className="card">
        <PlanProgress value={day.progress} />
        <p className="muted">
          {tr(
            '实际作答 {0} 项 · 已评级 {1} 项。完成一次学习与掌握知识分别记录；跳过和浏览解析不计完成。',
            day.progress.answered,
            day.progress.reviewed,
          )}
        </p>
        {day.shortfall > 0 && (
          <p className="notice warning">
            {tr('可用任务不足，本日比目标少 {0} 分；未重复抽题凑数。', day.shortfall)}
          </p>
        )}
        <div className="learning-plan-actions">
          <button
            type="button"
            className="button primary"
            disabled={busy || finished || !day.tasks.length}
            onClick={() => void start({})}
          >
            <Play size={16} />
            {tr('继续今日学习')}
          </button>
          <button
            type="button"
            className="button"
            disabled={busy || finished || !day.tasks.length}
            onClick={() => void start({ mode: 'focus' })}
          >
            <BookOpen size={16} />
            {tr('连续专注复习')}
          </button>
          <a className="button" href="#/learning/due">
            {tr('查看实时待复习')}
          </a>
        </div>
      </section>
      {!!(day.focusDrafts.length + day.practiceDrafts.length) && (
        <details className="card learning-plan-drafts">
          <summary>
            {tr('继续未完成学习（{0}）', day.focusDrafts.length + day.practiceDrafts.length)}
          </summary>
          <div className="learning-plan-actions">
            {day.focusDrafts.map((d) => (
              <a className="button" key={d.id} href={`#/focus-review/${idPath(d.id)}`}>
                {tr('专注复习 {0}/{1} 项', d.rated, d.total)}
              </a>
            ))}
            {day.practiceDrafts.map((d) => (
              <a className="button" key={d.id} href={`#/attempts/${idPath(d.id)}`}>
                {tr('继续普通练习')}
              </a>
            ))}
          </div>
        </details>
      )}
      {!day.goals.length ? (
        <Empty
          title={tr('今天没有安排学习目标')}
          description={tr('可在计划中设置参与学习的星期和启用状态。')}
        />
      ) : (
        <div className="learning-plan-goals">
          {day.goals.map((g) => {
            const p = day.goalProgress[g.goal.id]!,
              done = p.completed === p.total;
            return (
              <section className="card learning-plan-goal" key={g.goal.id}>
                <div>
                  <span className="section-label">
                    {bootstrap.domains.find((d) => d.id === g.goal.domainId)?.name ||
                      tr('原领域已删除')}
                  </span>
                  <h2>{g.goal.name}</h2>
                </div>
                <PlanProgress label={tr('{0}进度', g.goal.name)} value={p} />
                <p className="muted">
                  {tr(
                    '复习 {0}/{1} 分 · 新题 {2}/{3} 分',
                    g.reviewPoints,
                    g.targetReviewPoints,
                    g.newPoints,
                    g.targetNewPoints,
                  )}
                </p>
                {g.reason && <p className="learning-plan-reason">{planReason(g.reason)}</p>}
                <div className="learning-plan-actions">
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy || done || !p.total}
                    onClick={() => void start({ goalId: g.goal.id })}
                  >
                    {g.goal.mode === 'focus' ? tr('专注复习') : tr('普通练习')}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      setGoalId(g.goal.id);
                      document
                        .getElementById('daily-plan-tasks')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    {tr('查看任务')}
                  </button>
                  {g.paperId && day.paperAvailability[g.paperId] && (
                    <a className="button" href={`#/papers/${idPath(g.paperId)}`}>
                      {tr('来源题集')}
                    </a>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <section className="card learning-plan-task-section" id="daily-plan-tasks">
        <h2>{tr('任务清单')}</h2>
        <div className="learning-plan-grid">
          <Field label={tr('学习目标筛选')}>
            <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">{tr('全部目标')}</option>
              {day.goals.map((g) => (
                <option key={g.goal.id} value={g.goal.id}>
                  {g.goal.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tr('完成状态')}>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">{tr('全部任务')}</option>
              <option value="pending">{tr('未完成')}</option>
              <option value="completed">{tr('已完成')}</option>
            </select>
          </Field>
        </div>
        <div className="learning-plan-task-list">
          {visible.map((t) => {
            const r = day.taskProgress[t.id],
              goal = day.goals.find((g) => g.goal.id === t.goalId)!;
            return (
              <div className={`learning-plan-task ${r?.completedAt ? 'completed' : ''}`} key={t.id}>
                <div>
                  <strong>
                    {t.direction === 'meaning_to_word' || t.partId ? systemText(t.title) : t.title}
                  </strong>
                  <p>
                    {tr(
                      '{0} · {1} · {2} · {3}分',
                      goal.goal.name,
                      t.kind === 'review' ? tr('复习') : tr('新题'),
                      t.direction === 'meaning_to_word'
                        ? tr('逆向')
                        : t.direction === 'word_to_meaning'
                          ? tr('顺向')
                          : tr('通用题'),
                      t.points,
                    )}
                  </p>
                </div>
                <span className="badge">
                  {r?.completedAt
                    ? tr('已完成')
                    : r?.answeredAt
                      ? tr('已作答，待评级')
                      : tr('待学习')}
                </span>
              </div>
            );
          })}
          {!visible.length && <p className="muted">{tr('当前筛选没有任务。')}</p>}
        </div>
        <Pagination
          page={page}
          pageSize={pageSize}
          total={tasks.length}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
          label={tr('计划任务')}
        />
      </section>
      <LearningPlanHistory />
    </article>
  );
}
