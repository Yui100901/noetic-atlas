import { locale, tr } from '../../shared/i18n/locale';
import type { AiDiagnostics } from '../../../shared/ai/ai';
import { useEffect } from 'react';
import type { AiUsageStatistics, AiUsageSummary } from '../../../shared/ai/usage';
import { Empty, ErrorNotice, Loading, Pagination } from '../../shared/ui/components';
import { useResource } from '../../shared/lib/api';
import { usePagination } from '../../shared/lib/pagination';
import './ai-usage.css';

const number = (value: number | null | undefined) =>
  value == null ? tr('未知') : value.toLocaleString(locale());
const status = {
  get complete() {
    return tr('完整实报');
  },
  get partial() {
    return tr('部分已知');
  },
  get unknown() {
    return tr('未报告用量');
  },
};
const coverage = (usage: AiUsageSummary) =>
  tr('{0}/{1}次调用有用量 · {2}', usage.reportedCalls, usage.calls, status[usage.status]);
export function AiUsageInline({ diagnostics }: { diagnostics?: AiDiagnostics }) {
  const usage = diagnostics?.usage;
  return (
    <p className="ai-usage-inline">
      {usage ? (
        <>
          {tr(
            '输入 {0} \u00B7 输出 {1} \u00B7 总计 {2} Token',
            number(usage.inputTokens),
            number(usage.outputTokens),
            number(usage.totalTokens),
          )}{' '}
          <span className="badge">{status[usage.status]}</span>
        </>
      ) : (
        tr('Token用量未知')
      )}
    </p>
  );
}
export function AiUsageDetail({ diagnostics }: { diagnostics?: AiDiagnostics }) {
  const usage = diagnostics?.usage;
  if (!usage)
    return (
      <p className="muted">{tr('此记录未保存供应商Token用量，历史字节数不能换算为Token。')}</p>
    );
  return (
    <section className="ai-usage-details" aria-label={tr('本次Token用量')}>
      <strong>{tr('本次Token用量')}</strong>
      <p className="muted">
        {coverage(usage)}
        {diagnostics?.provider === 'multiple'
          ? tr(' · 多服务')
          : diagnostics?.provider
            ? ` · ${diagnostics.provider}`
            : ''}
      </p>
      <dl className="ai-usage-metrics">
        {[
          [tr('输入'), usage.inputTokens],
          [tr('输出'), usage.outputTokens],
          [tr('供应商总计'), usage.totalTokens],
          [tr('缓存命中输入'), usage.cacheReadInputTokens],
          [tr('缓存未命中输入'), usage.cacheMissInputTokens],
          [tr('缓存写入输入'), usage.cacheWriteInputTokens],
          [tr('推理明细'), usage.reasoningTokens],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <dt>{label}</dt>
            <dd>{number(value as number | null)}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">
        {tr('缓存和推理为供应商报告的明细，不额外加到总计中；缺失字段保留未知。')}
      </p>
    </section>
  );
}
export function AiUsageStatisticsCard({
  query,
  kindLabels,
  refreshKey,
}: {
  query: string;
  kindLabels: Record<string, string>;
  refreshKey: number;
}) {
  const resource = useResource<AiUsageStatistics>(`/api/ai/usage${query ? `?${query}` : ''}`);
  const groups = usePagination(resource.data?.groups || [], query);
  useEffect(() => {
    if (refreshKey) resource.refresh();
  }, [refreshKey, resource.refresh]);
  return (
    <section className="ai-usage-summary" aria-label={tr('AI用量统计')}>
      <div className="card-heading">
        <h3>{tr('当前筛选范围的AI用量')}</h3>
      </div>
      {resource.loading ? (
        <Loading text={tr('正在统计用量…')} />
      ) : resource.error ? (
        <ErrorNotice message={resource.error} retry={resource.refresh} />
      ) : resource.data ? (
        <>
          <dl className="ai-usage-metrics">
            <div>
              <dt>{tr('已知输入Token')}</dt>
              <dd>{number(resource.data.usage.inputTokens)}</dd>
            </div>
            <div>
              <dt>{tr('已知输出Token')}</dt>
              <dd>{number(resource.data.usage.outputTokens)}</dd>
            </div>
            <div>
              <dt>{tr('已知供应商总Token')}</dt>
              <dd>{number(resource.data.usage.totalTokens)}</dd>
            </div>
            <div>
              <dt>{tr('处理记录／调用')}</dt>
              <dd>
                {resource.data.runs.toLocaleString(locale())}
                <small>
                  {' '}
                  {tr('/ {0}次已知调用', resource.data.usage.calls.toLocaleString(locale()))}
                </small>
              </dd>
            </div>
          </dl>
          <p className="muted">
            {tr(
              '{0}{1}。{2}条失败，{3}条取消；已报告用量计入统计。',
              coverage(resource.data.usage),
              resource.data.unknownCallRuns
                ? tr('；另有{0}条历史记录缺少调用明细', resource.data.unknownCallRuns)
                : '',
              resource.data.failedRuns,
              resource.data.cancelledRuns,
            )}
          </p>
          <details className="ai-usage-groups">
            <summary>{tr('按服务、模型和任务查看（{0}组）', resource.data.groups.length)}</summary>
            {resource.data.groups.length ? (
              <>
                <p className="muted">
                  {tr(
                    '同一条记录可能调用多个服务或模型。各组分别统计实际调用，总记录数只计一次。调用明细不全时按整条记录归组。',
                  )}
                </p>
                <div className="ai-usage-table">
                  <table>
                    <thead>
                      <tr>
                        <th>{tr('服务／模型／任务')}</th>
                        <th>{tr('记录／调用')}</th>
                        <th>{tr('已知输入')}</th>
                        <th>{tr('已知输出')}</th>
                        <th>{tr('已知总计')}</th>
                        <th>{tr('覆盖')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groups.items.map((group) => (
                        <tr key={JSON.stringify([group.provider, group.model, group.kind])}>
                          <td>
                            {group.provider === 'unknown'
                              ? tr('服务未知')
                              : group.provider === 'multiple'
                                ? tr('多服务')
                                : group.provider}
                            <br />
                            <strong>{group.model}</strong>
                            <br />
                            {kindLabels[group.kind] || group.kind}
                          </td>
                          <td>
                            {group.runs} / {group.usage.calls}
                          </td>
                          <td>{number(group.usage.inputTokens)}</td>
                          <td>{number(group.usage.outputTokens)}</td>
                          <td>{number(group.usage.totalTokens)}</td>
                          <td>
                            {status[group.usage.status]}
                            <br />
                            {tr(
                              '{0}/{1}次{2}',
                              group.usage.reportedCalls,
                              group.usage.calls,
                              group.unknownCallRuns ? tr('，{0}条未知', group.unknownCallRuns) : '',
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination {...groups} label={tr('AI用量分组')} />
              </>
            ) : (
              <Empty title={tr('此范围内没有用量记录')} />
            )}
          </details>
          <p className="muted">
            {tr(
              '各API和模型的Token口径可能不同；跨模型总计为供应商原始数值之和，请结合分组查看。统计仅包含已保存记录，不补算未知用量。',
            )}
          </p>
        </>
      ) : null}
    </section>
  );
}
