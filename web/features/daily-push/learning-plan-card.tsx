import { planTitle } from '../../shared/i18n/study-labels';
import { tr } from '../../shared/i18n/locale';
import { useState } from 'react';
import { ArrowRight, CalendarDays, Play, Settings2 } from 'lucide-react';
import type {
  LearningDayOverview,
  LearningPlanProgress,
} from '../../../shared/models/learning-plan';
import { idPath, send } from '../../shared/lib/api';
import { ErrorNotice } from '../../shared/ui/components';
import './learning-plan.css';
import { LearningWeekCard } from './learning-week';

export const planHref = (id: string) => `#/daily-plan/${idPath(id)}`;
export async function launchPlan(
  id: string,
  options: { goalId?: string; mode?: 'focus' | 'practice'; resume?: boolean } = {},
) {
  const result = await send<{ id: string; kind: 'focus' | 'practice' }>(
    `/api/learning-plans/${idPath(id)}/start`,
    'POST',
    options,
  );
  window.location.hash = `#/${result.kind === 'focus' ? 'focus-review' : 'attempts'}/${idPath(result.id)}`;
}
export function PlanProgress({
  value,
  label = tr('学习计划进度'),
}: {
  value: LearningPlanProgress;
  label?: string;
}) {
  return (
    <div className="learning-plan-progress">
      <progress max={100} value={value.percent} aria-label={label} />
      <span>
        {tr(
          '已完成 {0}/{1} 项 \u00B7 {2}/{3} 分 \u00B7 {4}%',
          value.completed,
          value.total,
          value.completedPoints,
          value.totalPoints,
          value.percent,
        )}
      </span>
    </div>
  );
}
export function LearningPlanCard({
  plan,
  onRefresh,
}: {
  plan: LearningDayOverview;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const hasDrafts = !!(plan.focusDrafts.length + plan.practiceDrafts.length);
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      await launchPlan(plan.id);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const read = () => {
    if (!plan.readAt)
      void send(`/api/learning-plans/${idPath(plan.id)}/read`, 'POST', {})
        .then(onRefresh)
        .catch(() => {});
  };
  return (
    <section className="card learning-plan-card" aria-label={tr('每日学习计划')}>
      <div className="learning-plan-card-heading">
        <CalendarDays size={22} />
        <div>
          <strong>{planTitle(plan)}</strong>{' '}
          {!plan.readAt && <span className="badge">{tr('新安排')}</span>}
          <p className="muted">
            {tr(
              '{0} 个目标 · 实际安排 {1} 分{2}',
              plan.goals.length,
              plan.totalPoints,
              plan.shortfall > 0 ? tr(' · 缺少 {0} 分', plan.shortfall) : '',
            )}
          </p>
        </div>
      </div>
      <PlanProgress value={plan.progress} />
      {plan.timeBudget && (
        <p className="learning-plan-reason">
          {tr(
            '今日时间预算 {0} 分钟 \u00B7 预计 {1} 分钟（{2} 项按已计时样本，{3} 项默认估时）',
            Math.round(plan.timeBudget.targetSeconds / 60),
            Math.ceil(plan.timeBudget.estimatedSeconds / 60),
            plan.timeBudget.measuredTasks,
            plan.timeBudget.defaultTasks,
          )}
        </p>
      )}
      <LearningWeekCard compact />
      <div className="learning-plan-goal-links">
        {plan.goals.slice(0, 4).map((g) => (
          <a
            key={g.goal.id}
            href={`${planHref(plan.id)}?goalId=${idPath(g.goal.id)}`}
            onClick={read}
          >
            <strong>{g.goal.name}</strong>
            <span>
              {tr(
                '{0}/{1} 项',
                plan.goalProgress[g.goal.id]?.completed || 0,
                plan.goalProgress[g.goal.id]?.total || 0,
              )}
            </span>
          </a>
        ))}
      </div>
      {!plan.goals.length && <p className="muted">{tr('今天是休息日，未安排学习目标。')}</p>}
      {error && <ErrorNotice message={error} />}
      <div className="learning-plan-actions">
        <button
          type="button"
          className="button primary"
          disabled={
            busy ||
            (!hasDrafts &&
              (!plan.progress.total || plan.progress.completed === plan.progress.total))
          }
          onClick={() => void start()}
        >
          <Play size={16} />
          {busy
            ? tr('正在准备…')
            : hasDrafts
              ? tr('继续未完成学习')
              : plan.progress.total && plan.progress.completed === plan.progress.total
                ? tr('今日已完成')
                : tr('继续今日学习')}
        </button>
        <a className="button" href={planHref(plan.id)} onClick={read}>
          {tr('查看计划')}
          <ArrowRight size={15} />
        </a>
        <a className="button" href="#/settings?tab=review&sub=daily">
          <Settings2 size={15} />
          {tr('调整计划')}
        </a>
      </div>
    </section>
  );
}
