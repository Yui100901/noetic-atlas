import { tr } from '../../shared/i18n/locale';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, Clock3, Play } from 'lucide-react';
import type { FocusSummary, FocusView } from '../../../shared/models/focus-review';
import type { Paged } from '../../../shared/utils/pagination';
import { idPath, localDate, qs, request, send, useResource } from '../../shared/lib/api';
import { ErrorNotice, Field, Loading, Modal, Pagination } from '../../shared/ui/components';
import './focus-review.css';

const urlFor = (paperId?: string) =>
  `/api/focus-sessions?${qs({ paperId, page: 1, pageSize: 10, status: 'in_progress' })}`;
export function FocusLauncher({
  paperId,
  practiceKind,
  filters = {},
  open: controlled,
  onOpenChange,
  hideTrigger = false,
}: {
  paperId?: string;
  practiceKind?: string;
  filters?: { domainId?: string; categoryId?: string; direction?: string; kind?: string };
  open?: boolean;
  onOpenChange?: (value: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [ownOpen, setOwnOpen] = useState(false),
    open = controlled ?? ownOpen;
  const change = (value: boolean) => {
    setOwnOpen(value);
    onOpenChange?.(value);
  };
  const [scope, setScope] = useState<'due' | 'all'>('due'),
    [count, setCount] = useState(20),
    [direction, setDirection] = useState(''),
    [drafts, setDrafts] = useState<FocusSummary[]>([]),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const mounted = useRef(true),
    starting = useRef(false),
    requestRevision = useRef(0);
  useEffect(() => {
    mounted.current = true;
    starting.current = false;
    setBusy(false);
    return () => {
      mounted.current = false;
      requestRevision.current++;
    };
  }, [paperId]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void request<Paged<FocusSummary>>(urlFor(paperId), { signal: controller.signal })
      .then((data) => setDrafts(data.items))
      .catch((reason) => {
        if (!controller.signal.aborted) setError((reason as Error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, paperId]);
  const start = async () => {
    if (starting.current || !mounted.current) return;
    starting.current = true;
    const revision = ++requestRevision.current;
    const current = () => mounted.current && revision === requestRevision.current;
    setBusy(true);
    setError('');
    try {
      const session = await send<FocusView>('/api/focus-sessions', 'POST', {
        ...(paperId ? { paperId } : {}),
        scope: paperId ? scope : 'due',
        count,
        ...filters,
        ...(direction ? { direction } : {}),
      });
      // A completed request must not pull the learner back after leaving this page.
      if (!current()) return;
      change(false);
      window.location.hash = `#/focus-review/${idPath(session.id)}`;
    } catch (reason) {
      if (current()) setError((reason as Error).message);
    } finally {
      if (current()) {
        starting.current = false;
        setBusy(false);
      }
    }
  };
  return (
    <>
      {!hideTrigger && (
        <button type="button" className="button primary" onClick={() => change(true)}>
          <Play size={16} />
          {tr('专注复习')}
        </button>
      )}
      {open && (
        <Modal
          title={tr('开始专注复习')}
          onClose={() => {
            if (!busy) change(false);
          }}
        >
          <div className="form-stack">
            <p className="muted">
              {tr(
                '逐题回忆、核对答案、评级并继续；实际回答和心答自评分别记录。复习使用当前已发布原题。',
              )}
            </p>
            {loading ? (
              <Loading text={tr('正在读取未完成会话…')} />
            ) : (
              drafts.length > 0 && (
                <section className="focus-resume">
                  <h3>
                    <Clock3 size={16} />
                    {tr('继续上次复习')}
                  </h3>
                  {drafts.map((item) => (
                    <a
                      className="button focus-resume-item"
                      key={item.id}
                      href={`#/focus-review/${idPath(item.id)}`}
                      aria-disabled={busy || loading}
                      tabIndex={busy || loading ? -1 : undefined}
                      onClick={(event) => {
                        if (starting.current || loading) event.preventDefault();
                      }}
                    >
                      <span>
                        {tr(
                          '已复习 {0}/{1} 项 · {2}',
                          item.rated,
                          item.total,
                          localDate(item.updatedAt),
                        )}
                      </span>
                      <span>{tr('继续 →')}</span>
                    </a>
                  ))}
                </section>
              )
            )}
            {paperId && (
              <Field label={tr('复习范围')}>
                <select
                  value={scope}
                  disabled={busy}
                  onChange={(event) => setScope(event.target.value as 'due' | 'all')}
                >
                  <option value="due">{tr('仅当前题集到期任务')}</option>
                  <option value="all">{tr('从当前题集全部题目随机选择')}</option>
                </select>
              </Field>
            )}
            <Field
              label={tr('本次复习任务数')}
              hint={tr('每个小题或词卡方向各算一个任务，每次最多200项。')}
            >
              <input
                type="number"
                min={1}
                max={200}
                value={count}
                disabled={busy}
                onChange={(event) => setCount(Number(event.target.value))}
              />
            </Field>
            {paperId && ['vocabulary', 'concept'].includes(practiceKind || '') && (
              <Field label={tr('复习方向')}>
                <select
                  disabled={busy}
                  value={direction}
                  onChange={(event) => setDirection(event.target.value)}
                >
                  <option value="">{tr('沿用到期任务／默认顺向')}</option>
                  <option value="word_to_meaning">{tr('顺向：看词语或概念想含义')}</option>
                  <option value="meaning_to_word">{tr('逆向：看释义或描述想名称')}</option>
                </select>
              </Field>
            )}
            {error && <ErrorNotice message={error} />}
            <div className="form-actions">
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => change(false)}
              >
                {tr('取消')}
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy || loading || !Number.isInteger(count) || count < 1 || count > 200}
                onClick={() => void start()}
              >
                {busy ? tr('正在准备…') : drafts.length ? tr('开始新的复习') : tr('开始本次复习')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function FocusHistory({ paperId }: { paperId?: string }) {
  const [open, setOpen] = useState(false),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10);
  const resource = useResource<Paged<FocusSummary>>(
    open ? `/api/focus-sessions?${qs({ paperId, page, pageSize })}` : null,
  );
  return (
    <details className="card focus-history" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <BookOpen size={16} />
        {tr('专注复习记录')}
      </summary>
      {open && (
        <div className="focus-history-body">
          {resource.loading ? (
            <Loading />
          ) : resource.error ? (
            <ErrorNotice message={resource.error} retry={resource.refresh} />
          ) : resource.data?.items.length ? (
            <>
              {resource.data.items.map((item) => (
                <a
                  className="focus-history-row"
                  key={item.id}
                  href={`#/focus-review/${idPath(item.id)}`}
                >
                  <div>
                    <strong>
                      {tr(
                        '{0} · {1}/{2} 项',
                        item.status === 'in_progress' ? tr('继续复习') : tr('查看总结'),
                        item.rated,
                        item.total,
                      )}
                    </strong>
                    <p>
                      {tr(
                        '{0} \u00B7 实际作答 {1} 项 \u00B7 心答自评 {2} 项 \u00B7 用时 {3} 秒',
                        localDate(item.updatedAt),
                        item.written,
                        item.mental,
                        item.elapsedSeconds,
                      )}
                    </p>
                  </div>
                  <span>→</span>
                </a>
              ))}
              <Pagination
                page={page}
                pageSize={pageSize}
                total={resource.data.total}
                onPage={setPage}
                onPageSize={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                label={tr('专注复习记录')}
              />
            </>
          ) : (
            <p className="muted">{tr('开始专注复习后，进度和总结保存在这里。')}</p>
          )}
        </div>
      )}
    </details>
  );
}
