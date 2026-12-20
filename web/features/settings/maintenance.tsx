import { systemText, tr } from '../../shared/i18n/locale';
import { CLEANUP_LABELS } from '../../shared/i18n/labels';
import { useRef, useState } from 'react';
import { Activity, RefreshCw, Trash2 } from 'lucide-react';
import {
  CLEANUP_KINDS,
  type CleanupSelection,
  type CleanupPreview,
  type DataHealth,
  type MaintenanceOperation,
} from '../../../shared/models/maintenance';
import { ApiError, localDate, request, send, useResource } from '../../shared/lib/api';
import { ErrorNotice, Field, Loading, Modal, useApp } from '../../shared/ui/components';
import { LearningReset } from './learning-reset';
import './maintenance.css';

function operationSummary(op: MaintenanceOperation) {
  if (op.kind !== 'reset') return systemText(op.summary);
  // In saved entries the prefix can be the original, user-chosen set title.
  const match = /^(.*)：(清空学习记录|重置学习进度)$/u.exec(op.summary);
  if (!match) return op.summary;
  const [, scope, action] = match;
  const title = scope === '全部学习记录' || scope === '随机与单题自测' ? tr(scope) : scope;
  return tr('{0}：{1}', title, tr(action));
}

const bytes = (value: number) => `${(value / 1024 / 1024).toFixed(2)} MiB`;
export type MaintenanceView = 'health' | 'cleanup' | 'reset' | 'all';
export function DataMaintenance({ view = 'all' }: { view?: MaintenanceView }) {
  const showHealth = view === 'health' || view === 'all';
  const showCleanup = view === 'cleanup' || view === 'all';
  const { toast, reload } = useApp(),
    health = useResource<DataHealth>(showHealth ? '/api/maintenance/health' : null);
  const [checked, setChecked] = useState<DataHealth | null>(null),
    [selection, setSelection] = useState<CleanupSelection>({
      kinds: ['unused_assets'],
      olderThanDays: 30,
    }),
    [preview, setPreview] = useState<CleanupPreview | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [action, setAction] = useState<'compact' | 'reindex' | null>(null),
    pending = useRef(false);
  const data = checked || health.data;
  const refresh = () => {
    setChecked(null);
    health.refresh();
  };
  const task = async (work: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (reason) {
      setError((reason as Error).message);
      setConfirmed(false);
      if (reason instanceof ApiError && reason.status === 409) {
        setPreview(null);
        setConfirmed(false);
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const change = (next: CleanupSelection) => {
    setSelection(next);
    setPreview(null);
    setConfirmed(false);
    setError('');
  };
  return (
    <div className="maintenance-stack">
      {showHealth && (
        <section className="card settings-section ui-stack">
          <header className="maintenance-heading">
            <div>
              <h2>
                <Activity size={20} />
                {tr('数据健康')}
              </h2>
              <p className="muted">{tr('先检查与预览，再决定维护范围。')}</p>
            </div>
            <div className="action-row">
              <a className="button" href="#/settings?tab=backup&sub=migration">
                {tr('导出或恢复备份')}
              </a>
              <button className="button" disabled={busy || health.loading} onClick={refresh}>
                <RefreshCw size={15} />
                {tr('刷新')}
              </button>
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  void task(async () => {
                    setChecked(await request<DataHealth>('/api/maintenance/health?integrity=true'));
                  })
                }
              >
                {tr('检查数据库')}
              </button>
            </div>
          </header>
          {health.loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <div className="maintenance-metrics">
                {[
                  [tr('题目'), data.counts.questions],
                  [tr('题集'), data.counts.papers],
                  [tr('学习资料'), data.counts.documents],
                  [tr('作答记录'), data.counts.attempts],
                  [tr('数据库'), bytes(data.storage.databaseBytes)],
                  [tr('可整理空间'), bytes(data.storage.freeBytes)],
                ].map(([name, value]) => (
                  <div key={name}>
                    <span>{name}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <p className="muted">
                {tr(
                  '最近检查 {0}{1} \u00B7 未引用文件{2}份，{3}',
                  localDate(data.checkedAt),
                  data.storage.integrity
                    ? tr(
                        ' · 一致性{0}',
                        data.storage.integrity.every((v) => v === 'ok')
                          ? tr('正常')
                          : tr('存在异常'),
                      )
                    : '',
                  data.unusedAssets,
                  bytes(data.unusedAssetBytes),
                )}
              </p>
              {data.issues.map((issue, index) => (
                <p
                  key={index}
                  className={`notice ${issue.level === 'warning' ? 'warning' : 'info'}`}
                >
                  {systemText(issue.message)}
                  {issue.href && <a href={issue.href}>{tr('前往查看')}</a>}
                </p>
              ))}
              {!data.issues.length && (
                <p className="notice success">{tr('未发现附件引用或空间方面的维护提示。')}</p>
              )}
              <details>
                <summary>{tr('高级维护与最近操作')}</summary>
                <p className="muted">
                  {tr(
                    '索引重建用于修复搜索和引用索引；空间整理用于回收清理后的空闲页。维护期间请等待操作完成。',
                  )}
                </p>
                <div className="form-actions">
                  <button className="button" disabled={busy} onClick={() => setAction('reindex')}>
                    {tr('重建搜索与引用索引')}
                  </button>
                  <button className="button" disabled={busy} onClick={() => setAction('compact')}>
                    {tr('整理数据库空间')}
                  </button>
                </div>
                {data.operations.length ? (
                  <ol>
                    {data.operations.map((op, i) => (
                      <li key={i}>
                        {localDate(op.at)} · {operationSummary(op)}
                        {op.count ? tr('（{0}项）', op.count) : ''}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">{tr('暂无维护操作。')}</p>
                )}
              </details>
            </>
          ) : health.error ? (
            <ErrorNotice message={health.error} retry={refresh} />
          ) : null}
        </section>
      )}
      {showCleanup && (
        <section className="card settings-section ui-stack">
          <h2>{tr('清理旧数据')}</h2>
          <p className="muted">
            {tr(
              '清理历史卷面与单题详细回答不会清空累计统计、错题、笔记或收藏。正在计时和考试中的草稿、教材任务关联记录及仍被引用的文件会保留。',
            )}
          </p>
          <fieldset className="maintenance-fields" disabled={busy}>
            <Field label={tr('仅处理早于多少天的记录')}>
              <input
                type="number"
                min={1}
                max={36500}
                value={selection.olderThanDays}
                onChange={(e) => change({ ...selection, olderThanDays: Number(e.target.value) })}
              />
            </Field>
            <div className="maintenance-choices">
              {CLEANUP_KINDS.map((kind) => (
                <label key={kind}>
                  <input
                    type="checkbox"
                    checked={selection.kinds.includes(kind)}
                    onChange={(e) =>
                      change({
                        ...selection,
                        kinds: e.target.checked
                          ? [...selection.kinds, kind]
                          : selection.kinds.filter((k) => k !== kind),
                      })
                    }
                  />
                  <span>{CLEANUP_LABELS[kind]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="muted">
            {tr(
              '组题、资料与AI辅助草稿可能包含尚未发布的内容，仅在勾选后处理。文件会检查原题、资料、原文版本、历史卷面和教材候选题等全部引用。',
            )}
          </p>
          <div className="form-actions">
            <button
              className="button"
              disabled={
                busy ||
                !selection.kinds.length ||
                !Number.isInteger(selection.olderThanDays) ||
                selection.olderThanDays < 1 ||
                selection.olderThanDays > 36500
              }
              onClick={() =>
                void task(async () => {
                  setConfirmed(false);
                  setPreview(
                    await send<CleanupPreview>(
                      '/api/maintenance/cleanup-preview',
                      'POST',
                      selection,
                    ),
                  );
                })
              }
            >
              <Trash2 size={16} />
              {tr('预览清理范围')}
            </button>
          </div>
        </section>
      )}
      {error && <ErrorNotice message={error} />}
      {(view === 'reset' || view === 'all') && <LearningReset onDone={refresh} />}
      {preview && (
        <Modal
          title={tr('确认清理旧数据')}
          onClose={() => {
            if (!busy) setPreview(null);
          }}
        >
          <p>
            {tr(
              '截止 {0}，本次共{1}项，记录体积约{2}。实际文件大小在整理数据库空间后变化。',
              localDate(preview.cutoff),
              preview.total,
              bytes(preview.logicalBytes),
            )}
          </p>
          <div className="maintenance-preview">
            {preview.items.map((item) => (
              <details key={item.kind}>
                <summary>
                  {tr('{0}：{1}项 · {2}', CLEANUP_LABELS[item.kind], item.count, bytes(item.bytes))}
                </summary>
                <ul>
                  {item.samples.map((sample) => (
                    <li key={sample.id}>
                      {sample.title} · {localDate(sample.date)}
                    </li>
                  ))}
                </ul>
                {item.count > item.samples.length && (
                  <small>{tr('仅显示前{0}条示例。', item.samples.length)}</small>
                )}
              </details>
            ))}
          </div>
          {preview.protectedAiRuns > 0 && (
            <p className="notice info">
              {tr('另有{0}条AI历史属于教材任务或反馈证据，已排除。', preview.protectedAiRuns)}
            </p>
          )}
          <p className="muted">{tr('清理不可直接撤销，可先取消并导出完整备份。')}</p>
          {error && <ErrorNotice message={error} />}
          <label className="check-row">
            <input
              type="checkbox"
              disabled={busy}
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {tr('我确认清理以上记录')}
          </label>
          <div className="form-actions">
            <button className="button" disabled={busy} onClick={() => setPreview(null)}>
              {tr('取消')}
            </button>
            <button
              className="button primary"
              disabled={busy || !confirmed || !preview.total}
              onClick={() =>
                void task(async () => {
                  await send('/api/maintenance/cleanup', 'POST', {
                    selection: preview.selection,
                    fingerprint: preview.fingerprint,
                    confirmed: true,
                  });
                  setPreview(null);
                  setConfirmed(false);
                  toast(tr('已按预览清理，学习进度继续保留'));
                  refresh();
                  reload();
                })
              }
            >
              {busy ? tr('正在清理…') : tr('确认清理')}
            </button>
          </div>
        </Modal>
      )}
      {action && (
        <Modal
          title={action === 'compact' ? tr('整理数据库空间') : tr('重建搜索与引用索引')}
          onClose={() => !busy && setAction(null)}
        >
          <p>
            {action === 'compact'
              ? tr('整理会回收空闲页，题目、配置与学习记录保持原样。大型数据库可能需要一些时间。')
              : tr('将从原始数据重建搜索、内容读取和附件引用索引。数据规模较大时请等待完成。')}
          </p>
          {error && <ErrorNotice message={error} />}
          <div className="form-actions">
            <button className="button" disabled={busy} onClick={() => setAction(null)}>
              {tr('取消')}
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={() =>
                void task(async () => {
                  await send(`/api/maintenance/${action}`, 'POST', { confirmed: true });
                  setAction(null);
                  toast(tr('维护已完成'));
                  refresh();
                })
              }
            >
              {busy ? tr('正在维护…') : tr('确认执行')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
