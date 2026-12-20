import { systemText, locale, tr } from '../../shared/i18n/locale';
import type { AnalyticsMetrics, WeeklyReport } from '../../../shared/models/analytics';

export const analyticsNumber = (value: number) => value.toLocaleString(locale(), { maximumFractionDigits: 2 });
export const analyticsPercent = (value: number | null) => value == null ? '—' : `${analyticsNumber(value)}%`;
export function analyticsDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  if (total >= 3600) return tr('{0}小时{1}分', Math.floor(total / 3600), Math.floor(total % 3600 / 60));
  if (total >= 60) return tr('{0}分{1}秒', Math.floor(total / 60), total % 60);
  return tr('{0}秒', total);
}
export const analyticsMeasuredDuration = (summary: AnalyticsMetrics) => !summary.timedSessions && summary.missingTimeSessions ? tr('未记录') : analyticsDuration(summary.elapsedSeconds);
export function analyticsDateKey(value: Date | string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const part = (key: string) => parts.find(item => item.type === key)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
const cell = (value: string | number) => String(value).replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
const metricRows = (summary: AnalyticsMetrics) => [
  [tr('实际作答次数'), summary.answers], [tr('去重作答项'), summary.uniqueItems], [tr('去重原题'), summary.uniqueQuestions],
  [tr('提交次数'), summary.sessions], [tr('有实际回答的提交'), summary.answeredSessions],
  [tr('题集提交'), summary.paperSessions], [tr('随机／单题提交'), summary.quickSessions],
  [tr('完全正确'), summary.correct], [tr('部分正确'), summary.partial], [tr('错误'), summary.incorrect], [tr('未判定'), summary.ungraded],
  [tr('漏答'), summary.omitted], [tr('旧记录作答状态未知'), summary.unknown], [tr('严格正确率'), analyticsPercent(summary.accuracy)],
  [tr('已知作答计时'), analyticsMeasuredDuration(summary)], [tr('有计时的提交'), summary.timedSessions], [tr('缺少计时的提交'), summary.missingTimeSessions],
  [tr('活跃天数'), summary.activeDays], [tr('复习记录'), summary.reviewEvents],
];
function adaptiveMarkdown(report: WeeklyReport): string[] {
  const adaptive = report.current.adaptive, previous = report.comparison.adaptive;
  if (!adaptive) return [];
  const ratings = [['again', tr('重学 Again')], ['hard', tr('困难 Hard')], ['good', tr('良好 Good')], ['easy', tr('轻松 Easy')]] as const;
  const timing = [['new', tr('首次反馈')], ['due', tr('已到期')], ['early', tr('提前复习')], ['overdue', tr('逾期复习')], ['unknown', tr('计划未知')]] as const;
  return [tr('## FSRS 自适应复习'), '',
    tr('统计截止：{0}。反馈按原始发生时刻归属；更正判分或反馈不增加次数。', cell(report.current.range.asOf)), '',
    tr('| 指标 | 本周 | {0} |', cell(systemText(report.comparison.label))), '| --- | ---: | ---: |',
    tr('| FSRS 反馈次数 | {0} | {1} |', adaptive.feedbackEvents, previous?.feedbackEvents ?? '—'),
    tr('| 去重复习卡 | {0} | {1} |', adaptive.uniqueCards, previous?.uniqueCards ?? '—'),
    tr('| 回忆成功次数 | {0} | {1} |', adaptive.recallSuccesses, previous?.recallSuccesses ?? '—'),
    tr('| 回忆成功率 | {0} | {1} |', analyticsPercent(adaptive.recallSuccessRate), analyticsPercent(previous?.recallSuccessRate ?? null)),
    ...ratings.map(([key, label]) => `| ${label} | ${adaptive.ratings[key]} | ${previous?.ratings[key] ?? '—'} |`), '',
    tr('回忆成功率＝（Hard＋Good＋Easy）÷全部反馈；Again 计回忆失败。该指标与答题严格正确率分别统计。小题与词汇方向各自作为复习卡，重复复习分别计次。'), '',
    tr('| 复习时机 | 反馈次数 | 回忆成功 | 回忆成功率 |'), '| --- | ---: | ---: | ---: |',
    ...timing.map(([key, label]) => `| ${label} | ${adaptive.timing[key].feedbackEvents} | ${adaptive.timing[key].recallSuccesses} | ${analyticsPercent(adaptive.timing[key].recallSuccessRate)} |`), '',
    tr('时机按事件前的 FSRS 记忆计划判定：计划时刻前为提前，到期后同一统计时区日期为已到期，跨日期为逾期。首次反馈尚无 FSRS 复习周期；历史手工改期与旧固定计划未保留在事件记忆中，不据此推断准时率。'), '',
    tr('本时段到期处理比例：{0}；已完成到期周期 {1} 个。', analyticsPercent(adaptive.dueProcessing.rate), adaptive.dueProcessing.completedDueCycles), '',
    adaptive.queue
      ? tr('当前队列（{0}）：到期 {1} 项，其中今日到期 {2} 项、逾期 {3} 项；短期重学 {4} 项，暂停 {5} 项。短期重学为已到期的学习／重学状态，可能同时属于逾期。', cell(adaptive.queue.asOf), adaptive.queue.due, adaptive.queue.today, adaptive.queue.overdue, adaptive.queue.relearning, adaptive.queue.suspended)
      : tr('截止时刻队列：—；缺少可靠快照，未展示积压。'), '',
    cell(systemText(adaptive.dueProcessing.reason)), '',
  ];
}
export function weeklyReportMarkdown(report: WeeklyReport): string {
  const current = report.current, summary = current.summary, comparison = report.comparison;
  const asOfDay = analyticsDateKey(current.range.asOf, report.timeZone);
  const lines = [
    tr('# 学习周报 · {0} — {1}', report.weekStart, report.weekEnd), '',
    tr('统计时区：{0}。生成时间：{1}。', cell(report.timeZone), cell(report.generatedAt)), '',
    report.isCurrentWeek ? tr('本周进行中；以{0}作为对比期。', cell(systemText(comparison.label))) : tr('对比口径：{0}。', cell(systemText(comparison.label))), '',
    tr('## 学习概览'), '', tr('| 指标 | 本周 |'), '| --- | ---: |',
    ...metricRows(summary).map(([label, value]) => `| ${cell(label!)} | ${cell(value!)} |`), '',
    tr('## 与{0}对比', cell(systemText(comparison.label))), '',
    tr('对比日期：{0} — {1}。', comparison.from, comparison.to), '',
    tr('| 指标 | 本周 | 对比期 | 变化 |'), '| --- | ---: | ---: | ---: |',
    tr('| 实际作答次数 | {0} | {1} | {2}{3} |', summary.answers, comparison.summary.answers, comparison.deltas.answers > 0 ? '+' : '', comparison.deltas.answers),
    tr('| 提交次数 | {0} | {1} | {2}{3} |', summary.sessions, comparison.summary.sessions, comparison.deltas.sessions > 0 ? '+' : '', comparison.deltas.sessions),
    tr('| 活跃天数 | {0} | {1} | {2}{3} |', summary.activeDays, comparison.summary.activeDays, comparison.deltas.activeDays > 0 ? '+' : '', comparison.deltas.activeDays),
    tr('| 已知作答计时 | {0} | {1} | {2} |', analyticsMeasuredDuration(summary), analyticsMeasuredDuration(comparison.summary), summary.missingTimeSessions || comparison.summary.missingTimeSessions ? tr('计时记录不全') : `${comparison.deltas.elapsedSeconds >= 0 ? '+' : '-'}${analyticsDuration(Math.abs(comparison.deltas.elapsedSeconds))}`),
    tr('| 严格正确率 | {0} | {1} | {2} |', analyticsPercent(summary.accuracy), analyticsPercent(comparison.summary.accuracy), comparison.deltas.accuracyPoints == null ? tr('不可比较') : tr('{0}{1}个百分点', comparison.deltas.accuracyPoints > 0 ? '+' : '', analyticsNumber(comparison.deltas.accuracyPoints))), '',
    ...adaptiveMarkdown(report),
    tr('## 每日学习'), '', tr('| 日期 | 实际作答 | 去重作答项 | 正确 | 部分正确 | 错误 | 未判 | 复习 | 已知计时 |'), '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...current.daily.map(({ date, metrics: day }) => date > asOfDay ? tr('| {0}（未到日期） | — | — | — | — | — | — | — | — |', date) : `| ${date} | ${day.answers} | ${day.uniqueItems} | ${day.correct} | ${day.partial} | ${day.incorrect} | ${day.ungraded} | ${day.reviewEvents} | ${analyticsMeasuredDuration(day)} |`), '',
  ];
  for (const [title, breakdown] of [[tr('领域分布'), current.domains], [tr('题型分布'), current.types]] as const) {
    lines.push(`## ${title}`, '', tr('| 项目 | 实际作答 | 去重作答项 | 严格正确率 | 待判 |'), '| --- | ---: | ---: | ---: | ---: |', ...breakdown.map(item => `| ${cell(breakdown === current.domains && item.id !== '[unclassified]' ? item.label : systemText(item.label))} | ${item.answers} | ${item.uniqueItems} | ${analyticsPercent(item.accuracy)} | ${item.ungraded} |`), '');
  }
  lines.push(tr('## 学习建议'), '', ...current.recommendations.map(item => tr('- **{0}**：{1}', cell(systemText(item.title)), cell(systemText(item.description)))), '', tr('## 统计口径'), '',
    tr('- 仅已提交的实际非空回答计入作答次数；草稿、漏答与旧数据无法确认的项不计入实际作答。组合题按小题统计。'),
    tr('- 重复练习计入作答次数，去重作答项按原题及小题身份去重。领域可能有多重归属，领域数值不能直接相加。'),
    tr('- 严格正确率 = 完全正确 ÷（完全正确 + 部分正确 + 错误）；未判定、漏答和未知项不进入分母。无已判题时不显示正确率。'),
    tr('- 作答计时按提交日期归属，可能包含停留时间，不能等同专注学习时长；缺少的历史计时不补零。'),
    tr('- 周报依据当前保留记录实时计算；后续判分会更新旧周报。清理卷面仍可保留学习摘要，主动重置学习进度会影响统计。'),
    ...current.quality.warnings.map(warning => `- ${cell(systemText(warning))}`), '',
  );
  return lines.join('\n');
}
export async function downloadWeeklyReport(report: WeeklyReport): Promise<void> {
  const { saveGeneratedFile } = await import('@platform');
  await saveGeneratedFile(tr('认知星图-学习周报-{0}.md', report.weekStart), new Blob([weeklyReportMarkdown(report)], { type: 'text/markdown;charset=utf-8' }), 'text/markdown');
}
