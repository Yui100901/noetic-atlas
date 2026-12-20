import { tr } from '../../shared/i18n/locale';
import type { LearningPlanAnalytics } from '../../../shared/models/learning-plan';
import './learning-plan.css';
export function LearningPlanMetrics({ value }: { value?: LearningPlanAnalytics }) {
  if (!value?.days) return null;
  return (
    <section className="card learning-plan-metrics">
      <h2>{tr('学习目标完成情况')}</h2>
      <p className="muted">
        {tr(
          '本范围安排 {0} 个学习日，另有 {1} 个休息日；已完成 {2} 天的全部任务；已完成 {3}/{4} 分，目标量 {5} 分。按计划日期汇总。',
          value.scheduledDays,
          value.restDays,
          value.completedDays,
          value.completedPoints,
          value.plannedPoints,
          value.targetPoints,
        )}
      </p>
      <div className="learning-plan-task-list">
        {value.goals.map((g) => (
          <div className="learning-plan-task" key={g.id}>
            <strong>{g.name}</strong>
            <span>
              {tr(
                '{0}/{1} 项 · {2}/{3} 分',
                g.completed,
                g.total,
                g.completedPoints,
                g.plannedPoints,
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
