import { useEffect, useRef, useState } from 'react';
import { replaceCurrentHashLocation } from '../../shared/lib/route-location';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { AiRun } from '../../../shared/ai/ai';
import type { Paged } from '../../../shared/utils/pagination';
import { idPath, localDate, request, useResource, useDebounced } from '../../shared/lib/api';
import { Empty, ErrorNotice, Loading, Modal, Pagination } from '../../shared/ui/components';
import { AiGradeResultView, AiRunHeading } from './ai-components';
import type { AiGradeResult, AiRunView } from './ai-api';
import { aiFailureMessage } from './ai-progress';
import './ai.css';
import { AiUsageInline, AiUsageDetail, AiUsageStatisticsCard } from './ai-usage';

const kindLabels: Record<string, string> = {
  explain: '补充解析',
  grade: '作答评价',
  import: '题目整理 / 教材出题',
  review: '题目审核',
  paper_plan: '推荐组题',
  connection_test: '服务连通性',
  document_plan: '教材分块总结',
  document_generate: '教材分批出题',
  feedback_review: '题目反馈复核',
  similar_questions: '近似题推荐',
  question_edit: '题目辅助编辑',
};
const statusLabels: Record<string, string> = {
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
  partial: '部分完成',
  running: '处理中',
};

export function AiRunHistory({
  range,
  managedRange = false,
}: {
  range?: { from: string; before: string };
  managedRange?: boolean;
} = {}) {
  const [kind, setKind] = useState(() => {
      const value = new URLSearchParams(window.location.hash.split('?')[1] || '').get('kind') || '';
      return Object.hasOwn(kindLabels, value) ? value : '';
    }),
    [status, setStatus] = useState(() => {
      const value =
        new URLSearchParams(window.location.hash.split('?')[1] || '').get('status') || '';
      return ['completed', 'failed', 'cancelled'].includes(value) ? value : '';
    });
  const [questionId, setQuestionId] = useState(
    () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('questionId') || '',
  );
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(20);
  const [model, setModel] = useState(() =>
      (new URLSearchParams(window.location.hash.split('?')[1] || '').get('model') || '').slice(
        0,
        200,
      ),
    ),
    [from, setFrom] = useState(''),
    [through, setThrough] = useState(''),
    [refreshKey, setRefreshKey] = useState(0);
  const debouncedModel = useDebounced(model.trim());
  const filters = new URLSearchParams();
  if (kind) filters.set('kind', kind);
  if (status) filters.set('status', status);
  if (questionId) filters.set('questionId', questionId);
  if (debouncedModel) filters.set('model', debouncedModel);
  if (!managedRange && from) filters.set('from', new Date(`${from}T00:00:00`).toISOString());
  if (!managedRange && through) {
    const end = new Date(`${through}T00:00:00`);
    end.setDate(end.getDate() + 1);
    filters.set('before', end.toISOString());
  }
  if (range) {
    filters.set('from', range.from);
    filters.set('before', range.before);
  }
  const context = new URLSearchParams(window.location.hash.split('?')[1] || '');
  for (const name of ['attemptId', 'jobId'])
    if (context.get(name)) filters.set(name, context.get(name)!);
  const query = filters.toString();
  useEffect(() => setPage(1), [range?.from, range?.before]);
  useEffect(() => {
    if (!managedRange) return;
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
    for (const [key, value] of [
      ['kind', kind],
      ['status', status],
      ['questionId', questionId],
      ['model', debouncedModel],
    ]) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    replaceCurrentHashLocation('#/analytics?' + params);
  }, [kind, status, questionId, debouncedModel, managedRange]);
  const resource = useResource<Paged<AiRun>>(
    `/api/ai/runs?page=${page}&pageSize=${pageSize}${query ? `&${query}` : ''}`,
  );
  const [selected, setSelected] = useState<AiRun | null>(null),
    [error, setError] = useState('');
  const [loadingId, setLoadingId] = useState('');
  const detailVersion = useRef(0),
    detailRequest = useRef<AbortController | null>(null);
  const closeDetail = () => {
    ++detailVersion.current;
    detailRequest.current?.abort();
    detailRequest.current = null;
    setLoadingId('');
    setSelected(null);
    if (managedRange) {
      const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
      params.delete('run');
      history.replaceState(history.state, '', '#/analytics?' + params);
    }
  };
  const view = async (id: string) => {
    // Only the latest selection may open the dialog or report a read failure.
    const version = ++detailVersion.current,
      controller = new AbortController();
    detailRequest.current?.abort();
    detailRequest.current = controller;
    const current = () => !controller.signal.aborted && detailVersion.current === version;
    setError('');
    setLoadingId(id);
    try {
      const run = await request<AiRun>(`/api/ai/runs/${idPath(id)}`, { signal: controller.signal });
      if (current()) {
        setSelected(run);
        if (managedRange) {
          const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
          params.set('run', id);
          history.replaceState(history.state, '', '#/analytics?' + params);
        }
      }
    } catch (reason) {
      if (current()) setError(aiFailureMessage(reason));
    } finally {
      if (current()) {
        setLoadingId('');
        detailRequest.current = null;
      }
    }
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
    const id = params.get('run');
    if (id) void view(id);
    return () => {
      ++detailVersion.current;
      detailRequest.current?.abort();
    };
  }, []);
  return (
    <section className="card ai-tools form-stack">
      <div className="list-toolbar">
        <h2>处理记录</h2>
        <div className="ai-history-filters">
          <select
            aria-label="AI记录类型"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setPage(1);
            }}
          >
            <option value="">全部类型</option>
            {Object.entries(kindLabels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="AI记录状态"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">全部状态</option>
            <option value="completed">已完成</option>
            <option value="failed">失败</option>
            <option value="cancelled">已取消</option>
          </select>
          <button
            className="button"
            onClick={() => {
              resource.refresh();
              setRefreshKey((value) => value + 1);
            }}
          >
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </div>
      <div className="ai-history-range">
        {!managedRange && (
          <>
            <label>
              开始日期
              <input
                type="date"
                aria-label="AI记录开始日期"
                max={through || undefined}
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              结束日期
              <input
                type="date"
                aria-label="AI记录结束日期"
                min={from || undefined}
                value={through}
                onChange={(event) => {
                  setThrough(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </>
        )}
        <label>
          最终调用的模型（精确匹配）
          <input
            type="search"
            aria-label="AI记录模型"
            value={model}
            maxLength={200}
            placeholder="全部模型"
            onChange={(event) => {
              setModel(event.target.value);
              setPage(1);
            }}
          />
        </label>
        {((!managedRange && (from || through)) || model) && (
          <button
            className="button"
            onClick={() => {
              setFrom('');
              setThrough('');
              setModel('');
              setPage(1);
            }}
          >
            {managedRange ? '清除模型筛选' : '清除日期与模型'}
          </button>
        )}
      </div>
      <AiUsageStatisticsCard query={query} kindLabels={kindLabels} refreshKey={refreshKey} />
      {questionId && (
        <div className="list-toolbar">
          <span className="muted">仅显示题目 {questionId} 的处理记录</span>
          <button
            className="button"
            onClick={() => {
              setQuestionId('');
              setPage(1);
            }}
          >
            查看全部题目记录
          </button>
        </div>
      )}
      <p className="muted">
        保留成功、失败和取消记录。失败记录说明出错阶段与可用诊断；不会产生可应用的评分或待审题。大文件任务的每次分块处理分别留有记录。
      </p>
      {error && <ErrorNotice message={error} />}
      {loadingId && <p role="status">正在读取AI处理记录…</p>}
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorNotice message={resource.error} retry={resource.refresh} />
      ) : resource.data?.items.length ? (
        <div className="ai-history-list">
          {resource.data.items.map((run) => (
            <article className="ai-history-item" key={run.id}>
              <div className="list-toolbar">
                <div>
                  <div className="ai-history-title">
                    <strong>{kindLabels[run.kind] || run.kind}</strong>
                    <span className={`badge ai-run-status-${run.status}`}>
                      {statusLabels[run.status] || run.status}
                    </span>
                  </div>
                  <p className="muted">
                    {run.model} · {localDate(run.createdAt)}
                    {run.batchId ? ` · 分块 ${run.batchId}` : ''}
                  </p>
                  {run.status !== 'completed' && (
                    <p className="ai-failure-message">
                      <AlertCircle size={15} />
                      {run.failure.message}
                    </p>
                  )}
                  <AiUsageInline diagnostics={run.diagnostics} />
                </div>
                <button
                  className="button"
                  disabled={loadingId === run.id}
                  onClick={() => void view(run.id)}
                >
                  {loadingId === run.id
                    ? '正在读取…'
                    : run.status === 'completed'
                      ? '查看结果'
                      : '查看失败详情'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="还没有符合条件的AI处理记录" />
      )}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={resource.data?.total || 0}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        label="AI记录"
      />
      {selected && (
        <Modal
          title={selected.status === 'completed' ? 'AI处理结果' : 'AI处理失败详情'}
          wide
          onClose={closeDetail}
        >
          <div className="ai-tools form-stack">
            {selected.status === 'completed' ? (
              selected.kind === 'grade' ? (
                <AiGradeResultView run={selected as AiRunView<AiGradeResult>} />
              ) : (
                <>
                  <AiRunHeading run={selected} title={kindLabels[selected.kind] || selected.kind} />
                  <pre className="ai-history-result">
                    {JSON.stringify(selected.result, null, 2)}
                  </pre>
                </>
              )
            ) : (
              <div className="notice error">
                <AlertCircle size={18} />
                <div>
                  <strong>{selected.failure.message}</strong>
                  <p>
                    错误码：{selected.failure.code} · 阶段：{selected.failure.stage}
                  </p>
                  <p>
                    {selected.failure.recommendation ||
                      (selected.failure.retryable
                        ? '本次错误允许重试；请检查具体原因后重新发起。'
                        : '请先修改输入、配置或来源条件，再重新发起。')}
                  </p>
                  {selected.failure.jsonLocation && (
                    <p>
                      JSON错误位置：
                      {selected.failure.jsonLocation.line
                        ? `第${selected.failure.jsonLocation.line}行`
                        : ''}
                      {selected.failure.jsonLocation.column
                        ? `，第${selected.failure.jsonLocation.column}列`
                        : ''}
                      {selected.failure.jsonLocation.offset !== undefined
                        ? `（偏移${selected.failure.jsonLocation.offset}）`
                        : ''}
                    </p>
                  )}
                  {selected.failure.validationIssues?.length ? (
                    <ul>
                      {selected.failure.validationIssues.map((issue, index) => (
                        <li key={index}>
                          {issue.path || '输出根节点'}：{issue.message}（{issue.rule}）
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            )}
            <AiUsageDetail diagnostics={selected.diagnostics} />
            {selected.jobId && (
              <a className="button" href={`#/sharing?tab=documents&job=${idPath(selected.jobId)}`}>
                打开所属教材任务{selected.batchId ? ` · ${selected.batchId}` : ''}
              </a>
            )}
            {selected.feedbackId && (
              <a
                className="button"
                href={`#/content-quality?feedbackId=${idPath(selected.feedbackId)}`}
              >
                打开所属质量问题
              </a>
            )}
            {selected.diagnostics && (
              <details className="ai-diagnostics" open={selected.status !== 'completed'}>
                <summary>本次诊断与尝试记录</summary>
                <dl className="ai-diagnostics-grid">
                  <div>
                    <dt>阶段</dt>
                    <dd>{selected.diagnostics.stage}</dd>
                  </div>
                  <div>
                    <dt>耗时</dt>
                    <dd>{(selected.diagnostics.durationMs / 1000).toFixed(1)}秒</dd>
                  </div>
                  <div>
                    <dt>模型调用</dt>
                    <dd>{selected.diagnostics.providerCalls}次</dd>
                  </div>
                  <div>
                    <dt>输入／输出</dt>
                    <dd>
                      {selected.diagnostics.inputBytes.toLocaleString()}／
                      {selected.diagnostics.outputBytes.toLocaleString()}字节
                    </dd>
                  </div>
                  {selected.diagnostics.httpStatus !== undefined && (
                    <div>
                      <dt>模型HTTP状态</dt>
                      <dd>{selected.diagnostics.httpStatus}</dd>
                    </div>
                  )}
                  {selected.diagnostics.finishReason && (
                    <div>
                      <dt>输出结束原因</dt>
                      <dd>{selected.diagnostics.finishReason}</dd>
                    </div>
                  )}
                </dl>
                {selected.diagnostics.attempts?.length ? (
                  <>
                    <ol className="ai-history-result" aria-label="模型调用顺序">
                      {selected.diagnostics.attempts.map((attempt) => (
                        <li key={attempt.index} value={attempt.index}>
                          <strong>{attempt.model || selected.model}</strong>
                          {attempt.provider && ` · ${attempt.provider}`}
                          {attempt.status === 'completed'
                            ? ' · 成功'
                            : attempt.status === 'failed'
                              ? ' · 失败'
                              : ''}
                          {attempt.httpStatus && ` · HTTP ${attempt.httpStatus}`}
                          {attempt.code && ` · ${attempt.code}`}
                        </li>
                      ))}
                    </ol>
                    <details>
                      <summary>查看调用明细 JSON</summary>
                      <pre className="ai-history-result">
                        {JSON.stringify(selected.diagnostics.attempts, null, 2)}
                      </pre>
                    </details>
                  </>
                ) : null}
              </details>
            )}
            <p className="muted">
              诊断只展示安全元数据，不保存密钥、鉴权请求头或模型原始错误正文。
            </p>
          </div>
        </Modal>
      )}
    </section>
  );
}
