import { systemText, locale, tr } from '../../shared/i18n/locale';
import { LearningPlanMetrics } from '../daily-push/learning-plan-metrics';
import { replaceCurrentHashLocation } from '../../shared/lib/route-location';
import {
  analyticsMonday,
  periodRange,
  moveAnalyticsPeriod,
  validAnalyticsDay,
  type AnalyticsMode,
} from './range-navigation';
import {
  analyticsInstantRange,
  readStatisticsLocation,
  statisticsLocation,
  type StatisticsTab,
} from './statistics-navigation';
import { AiRunHistory } from '../ai/ai-run-history';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Info,
  RefreshCw,
  Target,
} from 'lucide-react';
import type {
  AdaptiveAnalytics,
  AnalyticsBreakdown,
  AnalyticsMetrics,
  AnalyticsReport,
  WeeklyReport,
} from '../../../shared/models/analytics';
import { qs, useResource } from '../../shared/lib/api';
import {
  Empty,
  ErrorNotice,
  Field,
  Loading,
  PageHeader,
  Pagination,
  useApp,
} from '../../shared/ui/components';
import {
  analyticsDateKey,
  analyticsDuration,
  analyticsMeasuredDuration,
  analyticsNumber,
  analyticsPercent,
  downloadWeeklyReport,
} from './report-export';
import './analytics.css';

const localDay = (timeZone: string) => analyticsDateKey(new Date(), timeZone);
const signed = (value: number) => `${value > 0 ? '+' : ''}${analyticsNumber(value)}`;
const displayTime = (value: string, timeZone: string) =>
  new Intl.DateTimeFormat(locale(), {
    timeZone,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));

function OverviewMetrics({
  summary,
  comparison,
}: {
  summary: AnalyticsMetrics;
  comparison?: WeeklyReport['comparison'];
}) {
  return (
    <section className="analytics-metrics" aria-label={tr('学习概览指标')}>
      <article className="card analytics-metric">
        <div className="analytics-metric-label">
          <span>{tr('实际作答')}</span>
          <CheckCheck size={18} />
        </div>
        <strong>
          {analyticsNumber(summary.answers)}
          {locale() !== 'en' && <small>{tr('次')}</small>}
        </strong>
        <p>
          {tr('{0} 次提交 · {1} 次有实际回答', summary.sessions, summary.answeredSessions)}
        </p>
        {comparison && (
          <p className="analytics-change">
            {tr('较{0} {1} 次', systemText(comparison.label), signed(comparison.deltas.answers))}
          </p>
        )}
      </article>
      <article className="card analytics-metric">
        <div className="analytics-metric-label">
          <span>{tr('去重作答项')}</span>
          <Target size={18} />
        </div>
        <strong>
          {analyticsNumber(summary.uniqueItems)}
          {locale() !== 'en' && <small>{tr('项')}</small>}
        </strong>
        <p>{tr('覆盖 {0} 道原题 · 小题独立计数', summary.uniqueQuestions)}</p>
        {comparison && (
          <p className="analytics-change">
            {tr('{0} {1} 项', systemText(comparison.label), comparison.summary.uniqueItems)}
          </p>
        )}
      </article>
      <article className="card analytics-metric">
        <div className="analytics-metric-label">
          <span>{tr('严格正确率')}</span>
          <ChartNoAxesCombined size={18} />
        </div>
        <strong>{analyticsPercent(summary.accuracy)}</strong>
        <p>
          {tr('{0} 次已判 · {1} 次待判', summary.graded, summary.ungraded)}
        </p>
        {comparison && (
          <p className="analytics-change">
            {comparison.deltas.accuracyPoints == null
              ? tr('对比期缺少可比较的已判作答')
              : tr('较{0} {1} 个百分点', systemText(comparison.label), signed(comparison.deltas.accuracyPoints))}
          </p>
        )}
      </article>
      <article className="card analytics-metric">
        <div className="analytics-metric-label">
          <span>{tr('已知作答计时')}</span>
          <Clock3 size={18} />
        </div>
        <strong>{analyticsMeasuredDuration(summary)}</strong>
        <p>
          {tr('{0} 次有计时{1}', summary.timedSessions, summary.missingTimeSessions
            ? tr(' · {0} 次缺记录', summary.missingTimeSessions)
            : tr(' · 按提交日期归属'))}
        </p>
        {comparison && (
          <p className="analytics-change">
            {summary.missingTimeSessions || comparison.summary.missingTimeSessions
              ? tr('计时记录不全，暂不比较时长变化')
              : tr('较{0} {1}{2}', systemText(comparison.label), comparison.deltas.elapsedSeconds >= 0 ? '+' : '-', analyticsDuration(Math.abs(comparison.deltas.elapsedSeconds)))}
          </p>
        )}
      </article>
    </section>
  );
}

function DailyTrend({ report, today }: { report: AnalyticsReport; today: string }) {
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(20);
  const grouped = report.daily.length > 31;
  const points = grouped
    ? Array.from({ length: Math.ceil(report.daily.length / 7) }, (_, index) => {
        const rows = report.daily.slice(index * 7, index * 7 + 7);
        return {
          date: rows[0]!.date,
          end: rows[rows.length - 1]!.date,
          answers: rows.reduce((sum, item) => sum + item.metrics.answers, 0),
        };
      })
    : report.daily.map((item) => ({
        date: item.date,
        end: item.date,
        answers: item.metrics.answers,
      }));
  // Distribute date labels evenly, including the last day. A fixed stride can
  // put the two final labels on adjacent bars in a month or a custom range.
  const tickCount = Math.min(7, points.length);
  const ticks = new Set(
    Array.from({ length: tickCount }, (_, i) =>
      Math.round((i * (points.length - 1)) / Math.max(1, tickCount - 1)),
    ),
  );
  const maximum = Math.max(1, ...points.map((item) => item.answers));
  const rows = report.daily.slice((page - 1) * pageSize, page * pageSize);
  return (
    <section className="card analytics-section" aria-label={tr('每日学习趋势')}>
      <div className="analytics-section-heading">
        <div>
          <h2>{tr('每天的积累')}</h2>
          <p>
            {tr('实际作答次数{0}，空白日显示为0。', grouped ? tr(' · 图中每7天合并，明细保留每日数据') : tr(' · 按提交日期记录'))}
          </p>
        </div>
        <span className="badge">{tr('{0} 天活跃', report.summary.activeDays)}</span>
      </div>
      <div
        className={`analytics-chart ${points.length > 14 ? 'is-dense' : ''}`}
        role="img"
        aria-label={tr('{0}至{1}实际作答次数趋势，下方可展开每日数据表。', report.range.from, report.range.to)}
      >
        {points.map((item, index) => (
          <div
            key={item.date}
            className={`analytics-chart-column ${item.date === today ? 'is-today' : ''} ${item.date > today ? 'is-future' : ''}`}
            title={tr('{0}{1}：{2}', item.date, item.end !== item.date ? tr('至{0}', item.end) : '', item.date > today ? tr('未到日期') : tr('{0}次作答', item.answers))}
          >
            <span>{item.date > today ? '—' : item.answers || ''}</span>
            <div className="analytics-chart-track">
              <i style={{ height: `${(item.answers / maximum) * 100}%` }} />
            </div>
            <small>{ticks.has(index) ? item.date.slice(5) : '\u00a0'}</small>
          </div>
        ))}
      </div>
      <div className="analytics-chart-caption">
        <span>
          {tr('峰值 {0} 次{1}', maximum === 1 && !points.some((item) => item.answers) ? 0 : maximum, grouped ? tr('／时段') : tr('／天'))}
        </span>
        <span>
          {points.some((item) => item.date > today) ? tr('未到日期显示“—”') : tr('草稿与漏答不计入')}
        </span>
      </div>
      <details className="analytics-table-details">
        <summary>{tr('查看每日数据明细')}</summary>
        <div className="analytics-table-scroll">
          <table className="analytics-table">
            <caption className="sr-only">{tr('每日学习数据')}</caption>
            <thead>
              <tr>
                <th>{tr('日期')}</th>
                <th>{tr('作答')}</th>
                <th>{tr('去重项')}</th>
                <th>{tr('正确率')}</th>
                <th>{tr('待判')}</th>
                <th>{tr('复习')}</th>
                <th>{tr('已知计时')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ date, metrics }) => (
                <tr key={date}>
                  <td>
                    {date}
                    {date > today ? tr('（未到日期）') : ''}
                  </td>
                  <td>{date > today ? '—' : metrics.answers}</td>
                  <td>{date > today ? '—' : metrics.uniqueItems}</td>
                  <td>{date > today ? '—' : analyticsPercent(metrics.accuracy)}</td>
                  <td>{date > today ? '—' : metrics.ungraded}</td>
                  <td>{date > today ? '—' : metrics.reviewEvents}</td>
                  <td>{date > today ? '—' : analyticsMeasuredDuration(metrics)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {report.daily.length > 10 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={report.daily.length}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            label={tr('每日数据')}
          />
        )}
      </details>
    </section>
  );
}

function ResultDistribution({ summary }: { summary: AnalyticsMetrics }) {
  const states = [
    { key: 'correct', label: tr('完全正确'), count: summary.correct },
    { key: 'partial', label: tr('部分正确'), count: summary.partial },
    { key: 'incorrect', label: tr('回答错误'), count: summary.incorrect },
    { key: 'ungraded', label: tr('未判定'), count: summary.ungraded },
  ];
  return (
    <section className="card analytics-section" aria-label={tr('作答判定分布')}>
      <div className="analytics-section-heading">
        <div>
          <h2>{tr('作答后的反馈')}</h2>
          <p>{tr('完全正确才计入正确率分子，未判题单独保留。')}</p>
        </div>
      </div>
      <div
        className="analytics-result-bar"
        role="img"
        aria-label={states.map((item) => tr('{0}{1}次', item.label, item.count)).join(tr('，'))}
      >
        {states.map((item) => (
          <i
            key={item.key}
            className={`analytics-state-${item.key}`}
            style={{ width: `${summary.answers ? (item.count / summary.answers) * 100 : 0}%` }}
          />
        ))}
      </div>
      <div className="analytics-result-list">
        {states.map((item) => (
          <div key={item.key}>
            <i className={`analytics-state-${item.key}`} />
            <span>{item.label}</span>
            <strong>{item.count}</strong>
          </div>
        ))}
      </div>
      <div className="analytics-activity-summary">
        <span>
          {tr('漏答')} <strong>{summary.omitted}</strong>{locale() !== 'en' && tr('项')}
        </span>
        <span>
          {tr('旧数据未知')} <strong>{summary.unknown}</strong>{locale() !== 'en' && tr('项')}
        </span>
        <span>
          {tr('题集')} <strong>{summary.paperSessions}</strong>{locale() !== 'en' && tr('次')}
        </span>
        <span>
          {tr('随机／单题')} <strong>{summary.quickSessions}</strong>{locale() !== 'en' && tr('次')}
        </span>
      </div>
      <p className="analytics-help" style={{ marginTop: 14 }}>
        {tr('漏答、未知与未判均不进入正确率分母。正确率无已判样本时显示“—”。')}
      </p>
    </section>
  );
}

function AdaptiveReviewMetrics({
  adaptive,
  comparison,
}: {
  adaptive: AdaptiveAnalytics;
  comparison?: WeeklyReport['comparison'];
}) {
  const previous = comparison?.adaptive;
  const ratings = [
    { key: 'again', label: tr('重学 Again'), color: 'incorrect' },
    { key: 'hard', label: tr('困难 Hard'), color: 'partial' },
    { key: 'good', label: tr('良好 Good'), color: 'correct' },
    { key: 'easy', label: tr('轻松 Easy'), color: 'easy' },
  ] as const;
  const timing = [
    { key: 'new', label: tr('首次反馈') },
    { key: 'due', label: tr('已到期') },
    { key: 'early', label: tr('提前复习') },
    { key: 'overdue', label: tr('逾期复习') },
    { key: 'unknown', label: tr('计划未知') },
  ] as const;
  return (
    <section className="analytics-adaptive" aria-label={tr('FSRS 自适应复习统计')}>
      <div className="analytics-section-heading">
        <div>
          <h2>{tr('复习如何转化为记忆')}</h2>
          <p>{tr('FSRS 反馈按原始发生时刻归属；再次判分或修改反馈会更正原记录。')}</p>
        </div>
        <span className="badge">FSRS-6</span>
      </div>
      <div className="analytics-metrics">
        <article className="card analytics-metric">
          <div className="analytics-metric-label">
            <span>{tr('FSRS 反馈')}</span>
            <RefreshCw size={18} />
          </div>
          <strong>
            {analyticsNumber(adaptive.feedbackEvents)}
            {locale() !== 'en' && <small>{tr('次')}</small>}
          </strong>
          <p>{tr('覆盖 {0} 张去重卡 · 方向与小题独立', adaptive.uniqueCards)}</p>
          {previous && (
            <p className="analytics-change">
              {tr('{0} {1} 次 · {2} 张卡', systemText(comparison.label), previous.feedbackEvents, previous.uniqueCards)}
            </p>
          )}
        </article>
        <article className="card analytics-metric">
          <div className="analytics-metric-label">
            <span>{tr('回忆成功率')}</span>
            <Target size={18} />
          </div>
          <strong>{analyticsPercent(adaptive.recallSuccessRate)}</strong>
          <p>{tr('Hard／Good／Easy {0} 次成功', adaptive.recallSuccesses)}</p>
          {previous && (
            <p className="analytics-change">
              {systemText(comparison.label)} {analyticsPercent(previous.recallSuccessRate)}
            </p>
          )}
        </article>
        <article className="card analytics-metric">
          <div className="analytics-metric-label">
            <span>{tr('本时段到期处理比例')}</span>
            <CheckCheck size={18} />
          </div>
          <strong>{analyticsPercent(adaptive.dueProcessing.rate)}</strong>
          <p>
            {adaptive.queue
              ? tr('完成 {0} 个到期周期 · 仍待处理 {1} 项', adaptive.dueProcessing.completedDueCycles, adaptive.queue.due)
              : tr('缺少截止时刻的可靠队列快照，暂不计算')}
          </p>
        </article>
        <article className="card analytics-metric">
          <div className="analytics-metric-label">
            <span>{tr('当前队列积压')}</span>
            <Clock3 size={18} />
          </div>
          <strong>
            {adaptive.queue ? analyticsNumber(adaptive.queue.due) : '—'}
            {locale() !== 'en' && adaptive.queue && <small>{tr('项')}</small>}
          </strong>
          <p>
            {adaptive.queue
              ? tr('逾期 {0} · 短期重学 {1} · 暂停 {2}', adaptive.queue.overdue, adaptive.queue.relearning, adaptive.queue.suspended)
              : tr('统计截止时刻无可靠队列快照')}
          </p>
          {adaptive.queue && (
            <a className="analytics-queue-link" href="#/questions?due=true">
              {tr('查看到期任务')}
              <ArrowRight size={12} />
            </a>
          )}
        </article>
      </div>
      <div className="analytics-layout equal">
        <article className="card analytics-section">
          <div className="analytics-section-heading">
            <div>
              <h2>{tr('四档记忆反馈')}</h2>
              <p>{tr('Again 表示未能回忆，其他三档计回忆成功；与答题严格正确率分别统计。')}</p>
            </div>
          </div>
          <div
            className="analytics-result-bar"
            role="img"
            aria-label={ratings
              .map((item) => tr('{0}{1}次', item.label, adaptive.ratings[item.key]))
              .join(tr('，'))}
          >
            {ratings.map((item) => (
              <i
                key={item.key}
                className={`analytics-state-${item.color}`}
                style={{
                  width: `${adaptive.feedbackEvents ? (adaptive.ratings[item.key] / adaptive.feedbackEvents) * 100 : 0}%`,
                }}
              />
            ))}
          </div>
          <div className="analytics-result-list">
            {ratings.map((item) => (
              <div key={item.key}>
                <i className={`analytics-state-${item.color}`} />
                <span>{item.label}</span>
                <strong>{adaptive.ratings[item.key]}</strong>
              </div>
            ))}
          </div>
          <p className="analytics-help" style={{ marginTop: 18 }}>
            {tr('首次接触也可产生反馈；同一张卡的重复复习会分别计次。无反馈样本时，回忆成功率显示“—”。')}
          </p>
        </article>
        <article className="card analytics-section">
          <div className="analytics-section-heading">
            <div>
              <h2>{tr('复习时机与回忆表现')}</h2>
              <p>{tr('以事件前的 FSRS 记忆计划判定；到期后跨统计时区的日期计逾期。')}</p>
            </div>
          </div>
          <div className="analytics-table-scroll">
            <table className="analytics-table">
              <caption className="sr-only">{tr('各复习时机的反馈和回忆成功率')}</caption>
              <thead>
                <tr>
                  <th>{tr('时机')}</th>
                  <th>{tr('反馈次数')}</th>
                  <th>{tr('回忆成功')}</th>
                  <th>{tr('成功率')}</th>
                </tr>
              </thead>
              <tbody>
                {timing
                  .filter(
                    (item) => item.key !== 'unknown' || adaptive.timing.unknown.feedbackEvents,
                  )
                  .map((item) => (
                    <tr key={item.key}>
                      <td>{item.label}</td>
                      <td>{adaptive.timing[item.key].feedbackEvents}</td>
                      <td>{adaptive.timing[item.key].recallSuccesses}</td>
                      <td>{analyticsPercent(adaptive.timing[item.key].recallSuccessRate)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="analytics-help" style={{ marginTop: 14 }}>
            {tr('首次反馈尚无 FSRS 复习周期。历史手工改期或旧固定计划未保留在事件记忆中，不据此推断准时率。')}
          </p>
        </article>
      </div>
      <p className="analytics-help analytics-adaptive-method">
        {systemText(adaptive.dueProcessing.reason)}
        {adaptive.queue ? tr('短期重学为当前已到期的学习／重学状态任务，可能同时属于逾期。') : ''}
      </p>
    </section>
  );
}

function Breakdown({
  title,
  items,
  domain = false,
}: {
  title: string;
  items: AnalyticsBreakdown[];
  domain?: boolean;
}) {
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10);
  const maximum = Math.max(1, ...items.map((item) => item.answers));
  return (
    <section className="card analytics-section" aria-label={title}>
      <div className="analytics-section-heading">
        <div>
          <h2>{title}</h2>
          <p>
            {domain
              ? tr('题目可以归属多个领域，领域作答数不能相加。')
              : tr('按实际作答题型统计，组合题按小题展开。')}
          </p>
        </div>
      </div>
      {!items.length ? (
        <p className="analytics-empty">{tr('这段时间还没有可分析的作答。')}</p>
      ) : (
        <div className="analytics-breakdown">
          {items.slice((page - 1) * pageSize, page * pageSize).map((item) => (
            <div className="analytics-breakdown-row" key={item.id}>
              <div className="analytics-breakdown-title">
                <strong>{domain && item.id !== '[unclassified]' ? item.label : systemText(item.label)}</strong>
                <span>
                  {tr('{0} 次 · {1} 项', item.answers, item.uniqueItems)}
                </span>
              </div>
              <div className="analytics-breakdown-track">
                <i style={{ width: `${(item.answers / maximum) * 100}%` }} />
              </div>
              <p>
                {tr('严格正确率 {0} · {1} 次已判{2}', analyticsPercent(item.accuracy), item.graded, item.ungraded ? tr(' · {0} 次待判', item.ungraded) : '')}
              </p>
            </div>
          ))}
        </div>
      )}
      {items.length > 10 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={items.length}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          label={title}
        />
      )}
    </section>
  );
}

function AnalysisBody({
  report,
  today,
  comparison,
}: {
  report: AnalyticsReport;
  today: string;
  comparison?: WeeklyReport['comparison'];
}) {
  return (
    <>
      {!!report.quality.warnings.length && (
        <div className="analytics-notice" role="note">
          <Info size={17} />
          <p>{report.quality.warnings.map(systemText).join(' ')}</p>
        </div>
      )}
      <OverviewMetrics summary={report.summary} comparison={comparison} />
      <LearningPlanMetrics value={report.learningPlans} />
      {!report.summary.sessions &&
        !report.summary.reviewEvents &&
        !report.adaptive?.feedbackEvents && (
          <div className="card" style={{ marginBottom: 18 }}>
            <Empty
              title={tr('这段时间还没有学习记录')}
              description={tr('完成一次练习或记录一次复习后，这里会逐步形成你的学习画像。')}
              actions={
                <a className="button primary" href="#/papers">
                  {tr('去题集练习')}
                  <ArrowRight size={16} />
                </a>
              }
            />
          </div>
        )}
      {report.adaptive && (
        <AdaptiveReviewMetrics adaptive={report.adaptive} comparison={comparison} />
      )}
      <div className="analytics-layout">
        <DailyTrend key={`${report.range.from}:${report.range.to}`} report={report} today={today} />
        <ResultDistribution summary={report.summary} />
      </div>
      <div className="analytics-layout equal">
        <Breakdown
          key={`domain:${report.range.from}:${report.range.to}`}
          title={tr('领域分布')}
          items={report.domains}
          domain
        />
        <Breakdown
          key={`types:${report.range.from}:${report.range.to}`}
          title={tr('题型分布')}
          items={report.types}
        />
      </div>
      <section className="card analytics-section analytics-insights" aria-label={tr('学习建议')}>
        <div className="analytics-section-heading">
          <div>
            <h2>{tr('下一步，练得更有方向')}</h2>
            <p>{tr('根据当前保留记录生成的规则建议，可随学习和判分更新。')}</p>
          </div>
        </div>
        <div className="analytics-insight-list">
          {report.recommendations.map((item) => (
            <article className="analytics-insight" key={item.id}>
              <h3>
                <Target size={14} />
                {systemText(item.title)}
              </h3>
              <p>{systemText(item.description)}</p>
              {item.href?.startsWith('#/') && (
                <a
                  className="button feature-entry"
                  href={item.href}
                  aria-label={tr('{0}：开始行动', systemText(item.title))}
                >
                  {tr('开始行动')}
                  <ArrowRight size={13} />
                </a>
              )}
            </article>
          ))}
        </div>
        {!report.recommendations.length && (
          <p className="analytics-help">{tr('积累更多实际作答后，会在这里提供巩固建议。')}</p>
        )}
      </section>
      <details className="card analytics-methods" aria-label={tr('统计口径说明')}>
        <summary>{tr('统计口径与数据完整性')}</summary>
        <ul>
          <li>{tr('仅统计已提交的实际非空回答，草稿和漏答不计作答次数。组合题按小题统计。')}</li>
          <li>
            {tr('重复练习计入作答次数，去重作答项按原题与小题身份去重；同一道题跨题集作答也只计一个去重项。')}
          </li>
          <li>{tr('严格正确率＝完全正确÷（完全正确＋部分正确＋错误）；未判、漏答与未知项不进入分母。')}</li>
          <li>
            {tr('活跃天数包含实际答题或复习记录的日期；作答计时归于提交日期，可能包含停留时间，不等同专注学习时长。缺少的历史计时不补零。')}
          </li>
          <li>{tr('领域分布可能存在多重归属，不能直接相加；题型或领域缺失的旧记录单独说明。')}</li>
          <li>
            {tr('周报依据当前保留记录实时生成，后续判分会更新历史周报。清理历史卷面仍可保留学习摘要；主动重置学习进度会影响统计。')}
          </li>
          {report.quality.warnings.map((warning, index) => (
            <li key={index}>{systemText(warning)}</li>
          ))}
        </ul>
      </details>
    </>
  );
}

export function AnalyticsPage({ initialTab }: { initialTab?: string }) {
  const { bootstrap, toast } = useApp(),
    timeZone = bootstrap.settings?.dailyPush.timeZone || 'Asia/Shanghai',
    today = localDay(timeZone);
  const [initial] = useState(() =>
    readStatisticsLocation(window.location.hash, today, timeZone, initialTab),
  );
  const [tab, setTab] = useState<StatisticsTab>(initial.tab),
    [allAi, setAllAi] = useState(initial.allAi);
  const [mode, setMode] = useState<AnalyticsMode>(initial.mode),
    [anchor, setAnchor] = useState(initial.anchor),
    [custom, setCustom] = useState(initial.custom);
  const [draftFrom, setDraftFrom] = useState(custom.from),
    [draftTo, setDraftTo] = useState(custom.to),
    [rangeError, setRangeError] = useState(''),
    [exporting, setExporting] = useState(false);
  const range = mode === 'custom' ? custom : periodRange(mode, anchor, today),
    week = analyticsMonday(anchor);
  const analytics = useResource<AnalyticsReport>(
      tab === 'learning' && mode !== 'week' ? '/api/analytics?' + qs({ ...range, timeZone }) : null,
    ),
    weekly = useResource<WeeklyReport>(
      tab === 'learning' && mode === 'week'
        ? '/api/analytics/weekly?' + qs({ week, timeZone })
        : null,
    );
  const active = mode === 'week' ? weekly : analytics,
    report = mode === 'week' ? weekly.data?.current : analytics.data;
  useEffect(() => {
    replaceCurrentHashLocation(
      statisticsLocation({ currentHash: window.location.hash, tab, mode, anchor, custom, allAi }),
    );
  }, [tab, mode, anchor, custom, allAi]);
  function changeMode(next: AnalyticsMode) {
    setMode(next);
    setAllAi(false);
    setRangeError('');
  }
  function currentWeek() {
    setAllAi(false);
    setMode('week');
    setAnchor(today);
    setRangeError('');
  }
  function applyRange() {
    if (
      !validAnalyticsDay(draftFrom) ||
      !validAnalyticsDay(draftTo) ||
      draftFrom > draftTo ||
      draftTo > today
    ) {
      setRangeError(tr('请选择有效日期，开始日期不能晚于结束日期，结束日期不能晚于今天。'));
      return;
    }
    if ((Date.parse(draftTo) - Date.parse(draftFrom)) / 86400000 >= 366) {
      setRangeError(tr('一次最多查看366天，请缩小日期范围。'));
      return;
    }
    setCustom({ from: draftFrom, to: draftTo });
    setRangeError('');
  }
  async function exportReport() {
    if (!weekly.data || weekly.loading) return;
    setExporting(true);
    try {
      await downloadWeeklyReport(weekly.data);
      toast(tr('学习周报已导出'));
    } catch (reason) {
      toast((reason as Error).message || tr('周报导出失败'), true);
    } finally {
      setExporting(false);
    }
  }
  const modes = { day: tr('日'), week: tr('周'), month: tr('月'), year: tr('近一年'), custom: tr('自定义') } as const,
    label = (mode === 'day' ? tr('日') : mode === 'month' ? tr('月') : tr('周')).toLowerCase(),
    next = moveAnalyticsPeriod(mode, anchor, 1),
    canNext = periodRange(mode, next, today).from <= today;
  return (
    <div className="analytics-page">
      <PageHeader
        eyebrow="LEARNING & AI STATISTICS"
        title={tr('综合统计')}
        description={tr('集中查看学习进度、复习表现和 AI 实际用量；默认展示本周学习周报。')}
        actions={
          tab === 'learning' ? (
            <>
              <button
                className="button"
                type="button"
                onClick={active.refresh}
                disabled={active.loading}
              >
                <RefreshCw size={16} />
                {tr('刷新统计')}
              </button>
              {mode === 'week' && (
                <button
                  className="button primary"
                  type="button"
                  disabled={exporting || weekly.loading || !weekly.data}
                  onClick={() => void exportReport()}
                >
                  <Download size={16} />
                  {exporting ? tr('正在导出…') : tr('导出周报 Markdown')}
                </button>
              )}
            </>
          ) : undefined
        }
      />
      <nav className="analytics-tabs statistics-tabs" role="tablist" aria-label={tr('综合统计分类')}>
        {(
          [
            ['learning', tr('学习统计')],
            ['ai', tr('AI 用量与处理记录')],
          ] as const
        ).map(([value, label]) => (
          <button
            type="button"
            role="tab"
            id={`statistics-tab-${value}`}
            aria-controls={`statistics-panel-${value}`}
            aria-selected={tab === value}
            key={value}
            onClick={() => {
              setTab(value);
              if (value === 'learning') setAllAi(false);
              setRangeError('');
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <section className="card analytics-period-controls" aria-label={tr('统计范围选择')}>
        <div className="analytics-period-modes" role="group" aria-label={tr('统计周期')}>
          {Object.entries(modes).map(([key, title]) => (
            <button
              className={`button ${mode === key ? 'primary' : ''}`}
              type="button"
              aria-pressed={!allAi && mode === key}
              key={key}
              onClick={() => changeMode(key as AnalyticsMode)}
            >
              {title}
            </button>
          ))}
          {tab === 'ai' && (
            <button
              className={`button ${allAi ? 'primary' : ''}`}
              type="button"
              aria-pressed={allAi}
              onClick={() => {
                setAllAi(true);
                setRangeError('');
              }}
            >
              {tr('全部记录')}
            </button>
          )}
        </div>
        {!allAi && ['day', 'week', 'month'].includes(mode) && (
          <div className="analytics-calendar-navigation">
            <button
              className="button"
              type="button"
              aria-label={tr('上一{0}', label)}
              onClick={() => setAnchor(moveAnalyticsPeriod(mode, anchor, -1))}
            >
              <ChevronLeft size={17} />
              {tr('上一{0}', label)}
            </button>
            <Field
              label={mode === 'month' ? tr('统计月份') : mode === 'week' ? tr('周报所在日期') : tr('统计日期')}
            >
              <input
                type={mode === 'month' ? 'month' : 'date'}
                max={mode === 'month' ? today.slice(0, 7) : today}
                value={mode === 'month' ? anchor.slice(0, 7) : anchor}
                onChange={(event) => {
                  const value = event.target.value + (mode === 'month' ? '-01' : '');
                  if (validAnalyticsDay(value) && value <= today) setAnchor(value);
                }}
              />
            </Field>
            <button
              className="button"
              type="button"
              disabled={!canNext}
              aria-label={tr('下一{0}', label)}
              onClick={() => setAnchor(next)}
            >
              {tr('下一{0}', label)}
              <ChevronRight size={17} />
            </button>
            <button className="button" type="button" onClick={() => setAnchor(today)}>
              {mode === 'day' ? tr('今天') : mode === 'week' ? tr('本周') : tr('本月')}
            </button>
          </div>
        )}
        {!allAi && mode === 'custom' && (
          <form
            className="analytics-controls"
            onSubmit={(event) => {
              event.preventDefault();
              applyRange();
            }}
          >
            <Field label={tr('开始日期')}>
              <input
                type="date"
                required
                max={draftTo || today}
                value={draftFrom}
                onChange={(event) => setDraftFrom(event.target.value)}
              />
            </Field>
            <Field label={tr('结束日期')}>
              <input
                type="date"
                required
                min={draftFrom}
                max={today}
                value={draftTo}
                onChange={(event) => setDraftTo(event.target.value)}
              />
            </Field>
            <button className="button primary" type="submit">
              {tr('应用日期范围')}
            </button>
          </form>
        )}
        <div className="analytics-period-note">
          <p className="muted">
            {allAi ? tr('当前显示全部 AI 处理记录。') : tr('按{0}的日期统计。', timeZone)}{' '}
            {!allAi &&
              (tab === 'learning' && mode === 'week'
                ? tr('每周一至周日；本周与上周相同已过时段比较。')
                : mode === 'year'
                  ? tr('近365天，包含今天。')
                  : tab === 'ai'
                    ? tr('AI 调用按发起日期归属，当前日期范围截至此刻。')
                    : tr('进行中的当前日期范围截至此刻。'))}
          </p>
          {(mode !== 'week' || allAi) && (
            <button className="button" type="button" onClick={currentWeek}>
              <CalendarDays size={16} />
              {tr('查看本周周报')}
            </button>
          )}
        </div>
      </section>
      {rangeError && <ErrorNotice message={rangeError} />}
      {tab === 'ai' ? (
        <div role="tabpanel" id="statistics-panel-ai" aria-labelledby="statistics-tab-ai">
          <AiRunHistory
            range={allAi ? undefined : analyticsInstantRange(range, timeZone)}
            managedRange
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="statistics-panel-learning"
          aria-labelledby="statistics-tab-learning"
        >
          {active.loading ? (
            <Loading text={tr('正在汇总学习统计…')} />
          ) : active.error ? (
            <ErrorNotice message={active.error} retry={active.refresh} />
          ) : report ? (
            <>
              <div className="analytics-range-label">
                <h2>
                  {mode === 'week' && weekly.data
                    ? weekly.data.weekStart + ' — ' + weekly.data.weekEnd + tr(' 学习周报')
                    : report.range.from + ' — ' + report.range.to}
                </h2>
                <span>
                  {tr('{0} \u00B7 截至{1}', mode === 'week' && weekly.data
    ? weekly.data.isCurrentWeek
        ? tr('本周进行中')
        : tr('完整自然周')
    : report.range.partial
        ? tr('包含进行中的今天')
        : tr('完整日期范围'), displayTime(report.range.asOf, timeZone))}
                </span>
              </div>
              <AnalysisBody
                report={report}
                today={today}
                comparison={mode === 'week' ? weekly.data?.comparison : undefined}
              />
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
