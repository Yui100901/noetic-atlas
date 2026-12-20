import { tr } from '../../shared/i18n/locale';
import type { Dispatch, SetStateAction } from 'react';
import type { DailyPushSettings } from '../../../shared/models/daily-push';
import { Field, MultiSelect, useApp } from '../../shared/ui/components';
import { GoalEditor, newLearningGoal } from './goal-editor';
import './daily-push.css';
import { DEFAULT_LEARNING_TIME_BUDGET } from '../../../shared/models/learning-time';
import { LearningWeekCard } from './learning-week';

/** Controlled fields share the system settings draft and saved version. */
export function DailyPushSettingsFields({
  form,
  onChange,
}: {
  form: DailyPushSettings;
  onChange: (value: DailyPushSettings) => void;
}) {
  const { bootstrap } = useApp();
  const setForm: Dispatch<SetStateAction<DailyPushSettings>> = (next) =>
    onChange(typeof next === 'function' ? next(form) : next);
  const multi = !!form.goals?.length,
    fixed = form.allocationMode === 'fixed';
  const time = form.timeBudget || DEFAULT_LEARNING_TIME_BUDGET;
  const set = <K extends keyof DailyPushSettings>(key: K, value: DailyPushSettings[K]) =>
    onChange({ ...form, [key]: value });
  const categories = bootstrap.categories.filter((c) => c.domainId === form.domainId),
    categoryMap = new Map(categories.map((c) => [c.id, c]));
  const options = categories.map((c) => {
    const names = [c.name],
      seen = new Set([c.id]);
    let parent = c.parentId;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const p = categoryMap.get(parent);
      if (!p) break;
      names.unshift(p.name);
      parent = p.parentId;
    }
    return { id: c.id, name: names.join(' / ') };
  });
  return (
    <section className="card settings-section daily-settings-section">
      <div className="daily-settings-heading">
        <div>
          <h2>{tr('每日推题与学习计划')}</h2>
          <p className="muted">{tr('安排多个学习目标，优先到期复习，再学习新题。')}</p>
        </div>
        <label className="daily-settings-switch">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => set('enabled', e.target.checked)}
          />
          {tr('开启每日推题')}
        </label>
      </div>
      <div className="daily-settings-grid">
        <Field label={tr('计划范围')}>
          <select
            value={multi ? 'multi' : 'single'}
            onChange={(e) =>
              setForm((old) =>
                e.target.value === 'multi'
                  ? { ...old, goals: [newLearningGoal(old.domainId || '', old.categoryIds)] }
                  : {
                      ...old,
                      domainId: old.goals?.[0]?.domainId || old.domainId,
                      categoryIds: old.goals?.[0]?.categoryIds || old.categoryIds,
                      goals: [],
                    },
              )
            }
          >
            <option value="single">{tr('单领域推荐')}</option>
            <option value="multi">{tr('多个学习目标')}</option>
          </select>
        </Field>
        {multi && !time.enabled && (
          <Field label={tr('预算分配方式')}>
            <select
              value={form.allocationMode || 'weights'}
              onChange={(e) => set('allocationMode', e.target.value as 'weights' | 'fixed')}
            >
              <option value="weights">{tr('按目标权重分配总预算')}</option>
              <option value="fixed">{tr('分别设置各目标分值')}</option>
            </select>
          </Field>
        )}
      </div>
      <div className="learning-time-settings">
        <label className="daily-settings-switch">
          <input
            type="checkbox"
            checked={time.enabled}
            onChange={(e) => set('timeBudget', { ...time, enabled: e.target.checked })}
          />
          {tr('按时间预算生成每日学习任务')}
        </label>
        <div className="daily-settings-grid">
          <Field
            label={tr('工作日日预算（分钟）')}
            hint={tr('0表示当天不安排时间任务；已生成计划不改变。')}
          >
            <input
              type="number"
              min={0}
              max={1440}
              step={1}
              disabled={!time.enabled}
              value={time.weekdayMinutes}
              onChange={(e) =>
                set('timeBudget', { ...time, weekdayMinutes: Number(e.target.value) })
              }
            />
          </Field>
          <Field label={tr('周末日预算（分钟）')}>
            <input
              type="number"
              min={0}
              max={1440}
              step={1}
              disabled={!time.enabled}
              value={time.weekendMinutes}
              onChange={(e) =>
                set('timeBudget', { ...time, weekendMinutes: Number(e.target.value) })
              }
            />
          </Field>
          <Field
            label={tr('周学习目标（分钟）')}
            hint={tr('可独立填写周目标；0为按已启用时间预算的学习日期自动合计。')}
          >
            <input
              type="number"
              min={0}
              max={10080}
              step={1}
              value={time.weeklyMinutes}
              onChange={(e) =>
                set('timeBudget', { ...time, weeklyMinutes: Number(e.target.value) })
              }
            />
          </Field>
        </div>
        <p className="muted">
          {tr(
            '时间模式按目标权重分配可用分钟，优先复习，再安排新题。至少3次有效单题计时后使用样本中位数，其他题使用题型默认估时；不把分值换算为分钟。',
          )}
        </p>
      </div>
      {!time.enabled && (!multi || !fixed) && (
        <div className="daily-settings-grid daily-settings-points">
          <Field label={tr('复习题目标分值')} hint={tr('默认30分，多目标共同使用这份预算。')}>
            <input
              required
              type="number"
              min={0}
              max={10000}
              step="0.01"
              value={form.reviewPoints}
              onChange={(e) => set('reviewPoints', Number(e.target.value))}
            />
          </Field>
          <Field label={tr('新题目标分值')} hint={tr('默认20分，参与目标按权重分配。')}>
            <input
              required
              type="number"
              min={0}
              max={10000}
              step="0.01"
              value={form.newPoints}
              onChange={(e) => set('newPoints', Number(e.target.value))}
            />
          </Field>
        </div>
      )}
      {multi ? (
        <GoalEditor
          goals={form.goals!}
          fixed={fixed && !time.enabled}
          onChange={(goals) => set('goals', goals)}
        />
      ) : (
        <>
          <div className="daily-settings-grid">
            <Field label={tr('推题领域')} hint={tr('开启时必选一个领域。')}>
              <select
                required={form.enabled}
                value={form.domainId || ''}
                onChange={(e) =>
                  setForm((old) => ({
                    ...old,
                    domainId: e.target.value || null,
                    categoryIds: [],
                  }))
                }
              >
                <option value="">{tr('选择学习领域')}</option>
                {bootstrap.domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="daily-settings-summary">
              <span>{time.enabled ? tr('每日时间预算') : tr('每日目标')}</span>
              <strong>
                {time.enabled ? (
                  <>
                    {time.weekdayMinutes} / {time.weekendMinutes} <small>{tr('分钟')}</small>
                  </>
                ) : (
                  <>
                    {Number((form.reviewPoints + form.newPoints).toFixed(2))}{' '}
                    <small>{tr('分以上')}</small>
                  </>
                )}
              </strong>
              {time.enabled && <p>{tr('工作日 / 周末')}</p>}
            </div>
          </div>
          <MultiSelect
            label={tr('推题分类')}
            options={options}
            values={form.categoryIds}
            onChange={(v) => set('categoryIds', v)}
            placeholder={tr('筛选分类…')}
          />
          <small className="muted">{tr('至少一个分类，包含下级分类')}</small>
        </>
      )}
      <LearningWeekCard />
      <div className="notice info">
        <span>
          {time.enabled
            ? tr(
                '按预计分钟控制任务量，优先到期复习，再安排新题；不能装入预算的到期任务仍保留在实时复习队列。',
              )
            : tr(
                '复习不足时补充新题；FSRS积压较多时优先复习。题目不足会显示缺口，其他目标有可用任务时可补足每日总量。分值表示学习量，完成任务与掌握知识分别记录。',
              )}
        </span>
      </div>
      <details className="daily-settings-time">
        <summary>{tr('推题时间与时区')}</summary>
        <div className="daily-settings-grid">
          <Field label={tr('每日推题时间')}>
            <input
              required
              type="time"
              value={form.scheduleTime}
              onChange={(e) => set('scheduleTime', e.target.value)}
            />
          </Field>
          <Field label={tr('推题时区')}>
            <input
              required
              value={form.timeZone}
              onChange={(e) => set('timeZone', e.target.value)}
            />
          </Field>
        </div>
        <p className="muted">
          {tr(
            '运行时按时生成；关闭后下次启动补齐当天安排。已经生成的任务保持稳定，目标修改从后续日期生效。',
          )}
        </p>
      </details>
    </section>
  );
}
