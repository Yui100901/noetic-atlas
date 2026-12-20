import { systemText, locale, tr } from '../../shared/i18n/locale';
import { typeLabels } from '../../shared/i18n/labels';
import { documentDetailPath } from '../../../shared/models/library';
import { getTask, isTasksEnabled } from '../tasks/client';
import { aiImportLimits, materialLimitMessage } from '../../../shared/ai/import-limits';
import { DocumentPicker, type SelectedDocument } from '../library/document-picker';
import { extractLibrarySource } from './ai-library-source';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FileInput, FolderOpen, RefreshCw, Save, Square } from 'lucide-react';
import {
  AI_DOCUMENT_LIMITS,
  type AiDocumentJob,
  type AiDocumentJobSummary,
} from '../../../shared/ai/ai-document';
import { type QuestionType } from '../../../shared/models/types';
import type { Paged } from '../../../shared/utils/pagination';
import { idPath, localDate, request, send, useResource } from '../../shared/lib/api';
import {
  Empty,
  ErrorNotice,
  Field,
  Loading,
  MultiSelect,
  Pagination,
  useApp,
} from '../../shared/ui/components';
import { TagPicker } from '../../shared/ui/tag-picker';
import { AiServiceNotice } from './ai-components';
import {
  extractDocumentFiles,
  type DocumentExtractProgress,
  type DocumentFilesResult,
} from './ai-document-files';
import { AiDocumentJobPanel } from './ai-document-job';
import { AiDocumentSourcePreview } from './ai-document-source-preview';
import { aiFailureMessage } from './ai-progress';
import { useAiWorkspaceDraft } from './use-ai-workspace-draft';
import { useAiDraftSession } from './ai-workspace-draft-context';
import {
  documentFilesDraft,
  draftNumber,
  draftString,
  draftStrings,
} from './ai-document-draft-state';
import './ai-document.css';

export const documentStatusLabels: Record<string, string> = {
  get pending() { return tr('待分析'); },
  get running() { return tr('处理中'); },
  get ready() { return tr('可选择知识块'); },
  get partial() { return tr('部分完成／有失败'); },
  get failed() { return tr('处理失败'); },
  get completed() { return tr('已生成预览'); },
};

export function AiDocumentWorkspace() {
  const { bootstrap, toast } = useApp(),
    session = useAiDraftSession();
  const limits = aiImportLimits(bootstrap.settings?.aiImport);
  const input = useRef<HTMLInputElement>(null),
    extraction = useRef<AbortController | null>(null);
  const [local, setLocal] = useState<DocumentFilesResult | null>(null),
    [extractProgress, setExtractProgress] = useState<DocumentExtractProgress | null>(null);
  const [sourceName, setSourceName] = useState(''),
    [sourceUrl, setSourceUrl] = useState(''),
    [requirements, setRequirements] = useState('');
  const [saveSources, setSaveSources] = useState(false);
  const libraryOpened = useRef(false);
  const [first, setFirst] = useState(''),
    [last, setLast] = useState(''),
    [perBlock, setPerBlock] = useState(10),
    [maximum, setMaximum] = useState(200);
  const [mode, setMode] = useState<'generate' | 'extract'>('generate'),
    [types, setTypes] = useState<string[]>([]),
    [difficulty, setDifficulty] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]),
    [tagIds, setTagIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [job, setJob] = useState<AiDocumentJob | null>(null),
    [jobId, setJobId] = useState('');
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10);
  const opened = useRef(''),
    explicitOpened = useRef(false),
    loadEpoch = useRef(0);
  const jobs = useResource<Paged<AiDocumentJobSummary>>(
    `/api/ai/document-jobs?page=${page}&pageSize=${pageSize}`,
  );
  const domains = Array.from(
    new Set(
      categoryIds
        .map((id) => bootstrap.categories.find((category) => category.id === id)?.domainId)
        .filter(Boolean),
    ),
  ) as string[];
  const draft = useAiWorkspaceDraft({
    kind: 'documents',
    compact: true,
    state: {
      saveSources,
      local,
      sourceName,
      sourceUrl,
      requirements,
      first,
      last,
      perBlock,
      maximum,
      mode,
      types,
      difficulty,
      categoryIds,
      tagIds,
      jobId: jobId || null,
      page,
      pageSize,
    },
    busy,
    hasContent:
      saveSources ||
      !!local ||
      !!jobId ||
      !!sourceName ||
      !!sourceUrl ||
      !!requirements ||
      !!first ||
      !!last ||
      perBlock !== 10 ||
      maximum !== 200 ||
      mode !== 'generate' ||
      types.length > 0 ||
      !!difficulty ||
      categoryIds.length > 0 ||
      tagIds.length > 0 ||
      page !== 1 ||
      pageSize !== 10,
    restore: (value) => {
      setSaveSources(value.saveSources === true);
      loadEpoch.current++;
      opened.current = '';
      setBusy(false);
      setLocal(documentFilesDraft(value.local));
      setSourceName(draftString(value.sourceName));
      setSourceUrl(draftString(value.sourceUrl));
      setRequirements(draftString(value.requirements));
      setFirst(draftString(value.first));
      setLast(draftString(value.last));
      setPerBlock(draftNumber(value.perBlock, 10));
      setMaximum(draftNumber(value.maximum, 200));
      setMode(value.mode === 'extract' ? 'extract' : 'generate');
      setTypes(draftStrings(value.types));
      setDifficulty(draftString(value.difficulty));
      setCategoryIds(draftStrings(value.categoryIds));
      setTagIds(draftStrings(value.tagIds));
      setPage(draftNumber(value.page, 1));
      setPageSize(draftNumber(value.pageSize, 10));
      setJob(null);
      setJobId(draftString(value.jobId));
      setError('');
    },
  });
  const open = async (id: string) => {
    const epoch = ++loadEpoch.current;
    setError('');
    setBusy(true);
    try {
      const value = await request<AiDocumentJob>(`/api/ai/document-jobs/${idPath(id)}`);
      if (epoch === loadEpoch.current) {
        setJob(value);
        setJobId(value.id);
      }
    } catch (reason) {
      if (epoch === loadEpoch.current) setError(aiFailureMessage(reason));
    } finally {
      if (epoch === loadEpoch.current) setBusy(false);
    }
  };
  const switchWork = (action: () => void) => {
    if (session) void session.transition(action);
    else
      void draft
        .saveNow()
        .then(action)
        .catch((reason) => setError(aiFailureMessage(reason)));
  };
  useEffect(() => {
    return () => extraction.current?.abort();
  }, []);
  useEffect(() => {
    if (!draft.ready) return;
    const query = new URLSearchParams(window.location.hash.split('?')[1] || '');
    const explicit = !explicitOpened.current ? query.get('job') : null;
    const backgroundTask = !explicitOpened.current ? query.get('backgroundTask') : null;
    explicitOpened.current = true;
    if (!explicit && backgroundTask && isTasksEnabled()) {
      void getTask(backgroundTask).then(task => {
        const match = /^\/api\/ai\/document-jobs\/([^/]+)\//.exec(task.operation);
        if (match && opened.current !== match[1]) { opened.current = match[1]!; void open(match[1]!); }
      }).catch(reason => setError(aiFailureMessage(reason)));
      return;
    }
    const id = explicit || jobId;
    if (!id) {
      opened.current = '';
      return;
    }
    if (opened.current === id || job?.id === id) return;
    opened.current = id;
    void open(id);
  }, [draft.ready, jobId, job?.id]);
  const extract = async (files: File[]) => {
    if (!files.length) return;
    try {
      await draft.saveNow();
    } catch (reason) {
      setError(aiFailureMessage(reason));
      return;
    }
    const controller = new AbortController();
    extraction.current?.abort();
    extraction.current = controller;
    setBusy(true);
    setError('');
    setExtractProgress(null);
    try {
      const value = await extractDocumentFiles(files, {
        limits,
        ...(first ? { firstPage: Number(first) } : {}),
        ...(last ? { lastPage: Number(last) } : {}),
        signal: controller.signal,
        onProgress: setExtractProgress,
      });
      if (!controller.signal.aborted) {
        setLocal(value);
        setSourceName(value.sourceName);
        setMaximum(
          Math.min(
            AI_DOCUMENT_LIMITS.maxQuestionsPerJob,
            Math.max(200, value.sections.length * perBlock),
          ),
        );
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(aiFailureMessage(reason));
    } finally {
      if (extraction.current === controller) {
        setBusy(false);
        setExtractProgress(null);
        extraction.current = null;
      }
    }
  };
  const fromLibrary = async (document: SelectedDocument) => {
    const controller = new AbortController();
    extraction.current?.abort();
    extraction.current = controller;
    setBusy(true);
    setError('');
    setExtractProgress(null);
    try {
      const value = await extractLibrarySource(document, {
        limits,
        ...(first ? { firstPage: Number(first) } : {}),
        ...(last ? { lastPage: Number(last) } : {}),
        signal: controller.signal,
        onProgress: setExtractProgress,
      });
      if (!controller.signal.aborted) {
        setLocal(value);
        setSourceName(document.title);
        setSaveSources(false);
        setCategoryIds(document.categoryIds);
        setTagIds(document.tagIds);
        setMaximum(
          Math.min(
            AI_DOCUMENT_LIMITS.maxQuestionsPerJob,
            Math.max(200, value.sections.length * perBlock),
          ),
        );
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(aiFailureMessage(reason));
    } finally {
      if (extraction.current === controller) {
        setBusy(false);
        setExtractProgress(null);
        extraction.current = null;
      }
    }
  };
  useEffect(() => {
    if (!draft.ready || libraryOpened.current) return;
    const id = new URLSearchParams(window.location.hash.split('?')[1] || '').get('document');
    if (!id) return;
    libraryOpened.current = true;
    switchWork(() => {
      setBusy(true);
      void request<SelectedDocument>(`/api${documentDetailPath(id)}`)
        .then(fromLibrary)
        .catch((reason) => {
          setError(aiFailureMessage(reason));
          setBusy(false);
        });
    });
  }, [draft.ready]);
  const create = async () => {
    if (!local || !sourceName.trim()) return;
    if (
      !confirm(
        tr('创建可恢复的教材任务后，提取的正文会保存到本机数据库，供分块、失败重试和再次打开使用。若勾选保存提取文字，同时会创建资料库摘录。现在不会发送模型或新增题目，是否继续？'),
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await draft.runBusy(async () => {
        const value = await send<AiDocumentJob>('/api/ai/document-jobs', 'POST', {
          confirmed: true,
          sourceName: sourceName.trim(),
          ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
          sections: local.sections,
          saveSources,
          mode,
          requirements,
          questionTypes: types,
          ...(difficulty ? { difficulty: Number(difficulty) } : {}),
          categoryIds,
          tagIds,
          questionsPerBlock: perBlock,
          maxQuestions: maximum,
        });
        // Persist the consumed source and new task pointer together before
        // allowing another navigation; the original task is never recreated.
        flushSync(() => {
          setJob(value);
          setJobId(value.id);
          setLocal(null);
        });
        await draft.saveNow();
        jobs.refresh();
        toast(tr('教材任务已保存在本机，可先分析知识块再选择出题'));
      });
    } catch (reason) {
      setError(aiFailureMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  if (!draft.ready) return draft.controls;
  return (
    <div className="ai-document-workspace form-stack">
      {draft.controls}
      <section className="card ai-tools form-stack ai-import-source">
        <div className="list-toolbar">
          <div>
            <h2>{tr('1. 读取多份资料或整本教材')}</h2>
            <p className="muted">{tr('先提取分块，再选择知识块出题；成功批次可恢复。')}</p>
          </div>
          <button className="button" disabled={busy} onClick={() => input.current?.click()}>
            <FileInput size={16} />
            {tr('选择多个 PDF / 文本文件')}
          </button>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          aria-label={tr('AI分批原始文件')}
          accept=".pdf,.txt,.md,.markdown,.json,.csv"
          disabled={busy}
          onChange={(event) => {
            const files = Array.from(event.target.files || []);
            event.target.value = '';
            void extract(files);
          }}
        />
        <DocumentPicker
          disabled={busy}
          label={tr('从资料库选择教材并关联原文')}
          onSelect={(document) => switchWork(() => void fromLibrary(document))}
        />
        <AiServiceNotice />
        <div className="form-grid">
          <Field label={tr('PDF起始页（可选）')} hint={tr('文件中的页码，从1开始；留空从首页。')}>
            <input
              type="number"
              min="1"
              value={first}
              disabled={busy}
              onChange={(event) => setFirst(event.target.value)}
            />
          </Field>
          <Field label={tr('PDF结束页（可选）')} hint={tr('留空到末页；范围用于本次选择的每份PDF。')}>
            <input
              type="number"
              min="1"
              value={last}
              disabled={busy}
              onChange={(event) => setLast(event.target.value)}
            />
          </Field>
        </div>
        <details className="help-disclosure">
          <summary>{tr('文件容量与提取说明')}</summary>
          <p className="muted">
            {tr('每次最多{0}份文件、总计{1}MiB，单文件{2}MiB，PDF最多{3}页。提取正文上限为{4}。可在系统配置 → 文件资源 → 上传限制调整。扫描图需先OCR识别，复杂公式和多栏内容请核对原文。', limits.files, limits.totalMiB, limits.fileMiB, limits.pdfPages, systemText(materialLimitMessage(limits)))}
          </p>
        </details>
        {extractProgress && (
          <div className="notice info" role="status">
            <span>
              {tr('正在本机读取 {0}/{1}：{2}{3}', extractProgress.file, extractProgress.totalFiles, extractProgress.filename, extractProgress.page
                ? tr(' · 第{0}/{1}页', extractProgress.page, extractProgress.totalPages)
                : '')}
            </span>
            <button className="button" onClick={() => extraction.current?.abort()}>
              <Square size={14} />
              {tr('停止提取')}
            </button>
          </div>
        )}
        {local && (
          <>
            <div className="notice info">
              {tr('已读取{0}份资料{1}，共{2}字符，整理为{3}个初始块。尚未请求模型。', local.files, local.pages ? tr('、{0}页PDF', local.pages) : '', local.characters.toLocaleString(locale()), local.sections.length)}
            </div>
            {local.warnings.map((warning, index) => (
              <p className="notice" key={index}>
                {systemText(warning)}
              </p>
            ))}
            <AiDocumentSourcePreview sections={local.sections} />
            {local.sections.every((section) => section.sourceCitation) ? (
              <p className="notice info">{tr('已关联资料库固定版本，出题后可返回原文核对。')}</p>
            ) : (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={saveSources}
                  disabled={busy}
                  onChange={(event) => setSaveSources(event.target.checked)}
                />
                {tr('将提取文字保存至资料库并关联原文')}
              </label>
            )}
            {!local.sections.every((section) => section.sourceCitation) && (
              <p className="muted">
                {tr('保存的是本次提取文字；如需保留原PDF并按文件页阅读，请先上传至资料库，再从资料库选择教材。')}
              </p>
            )}
            <Field label={tr('教材任务名称')}>
              <input
                value={sourceName}
                maxLength={300}
                disabled={busy}
                onChange={(event) => setSourceName(event.target.value)}
              />
            </Field>
            <Field label={tr('教材出处链接（可选）')} hint={tr('仅作为出处保存，不自动下载。')}>
              <input
                type="url"
                value={sourceUrl}
                maxLength={3000}
                disabled={busy}
                onChange={(event) => setSourceUrl(event.target.value)}
              />
            </Field>
            <div className="form-grid">
              <Field label={tr('分批处理方式')}>
                <select
                  value={mode}
                  disabled={busy}
                  onChange={(event) => setMode(event.target.value as 'generate' | 'extract')}
                >
                  <option value="generate">{tr('教材知识出题')}</option>
                  <option value="extract">{tr('整理已有题目')}</option>
                </select>
              </Field>
              <Field label={tr('每块最多题量')}>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={perBlock}
                  disabled={busy}
                  onChange={(event) => setPerBlock(Number(event.target.value))}
                />
              </Field>
              <Field label={tr('整个任务最多题量')}>
                <input
                  type="number"
                  min="1"
                  max={AI_DOCUMENT_LIMITS.maxQuestionsPerJob}
                  value={maximum}
                  disabled={busy}
                  onChange={(event) => setMaximum(Number(event.target.value))}
                />
              </Field>
              <Field label={tr('分批题目难度')}>
                <select
                  value={difficulty}
                  disabled={busy}
                  onChange={(event) => setDifficulty(event.target.value)}
                >
                  <option value="">{tr('按材料判断')}</option>
                  {[1, 2, 3, 4].map((value) => (
                    <option key={value} value={value}>
                      D{value}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="muted">
              {tr('选择全部初始块时，题量预算约需{0}题；也可以总结后只选择部分知识块。任务创建后配置固定，便于失败重试和结果核对。', local.sections.length * perBlock)}
            </p>
            <Field label={tr('分批出题要求')}>
              <textarea
                rows={3}
                maxLength={5000}
                value={requirements}
                disabled={busy}
                onChange={(event) => setRequirements(event.target.value)}
                placeholder={tr('例如：按章节提炼核心概念，用中文生成判断、选择和简答，解析说明依据。')}
              />
            </Field>
            <MultiSelect
              label={tr('分批题型范围')}
              options={Object.entries(typeLabels).map(([id, name]) => ({
                id: id as QuestionType,
                name,
              }))}
              values={types}
              onChange={setTypes}
            />
            <MultiSelect
              label={tr('分批目标分类')}
              options={bootstrap.categories.map((category) => ({
                id: category.id,
                name: `${bootstrap.domains.find((domain) => domain.id === category.domainId)?.name || ''} / ${category.name}`,
              }))}
              values={categoryIds}
              onChange={setCategoryIds}
            />
            <TagPicker
              tags={bootstrap.tags}
              domains={bootstrap.domains}
              domainIds={domains.length ? domains : undefined}
              values={tagIds}
              onChange={setTagIds}
            />
            <button
              className="button primary"
              disabled={
                busy ||
                !sourceName.trim() ||
                perBlock < 1 ||
                perBlock > 50 ||
                maximum < 1 ||
                maximum > AI_DOCUMENT_LIMITS.maxQuestionsPerJob
              }
              onClick={() => switchWork(() => void create())}
            >
              <Save size={16} />
              {tr('创建可恢复教材任务')}
            </button>
          </>
        )}
        {error && <ErrorNotice message={error} />}
      </section>
      {job && (
        <AiDocumentJobPanel
          key={job.id}
          job={job}
          onChange={setJob}
          onSettled={jobs.refresh}
          onClose={() => {
            setJob(null);
            setJobId('');
            opened.current = '';
            jobs.refresh();
          }}
        />
      )}
      {!job && jobId && (
        <div className="notice info">
          <span>
            {tr('当前草稿关联教材任务 {0}。任务可能已删除或暂时不可读取；本页提取正文和参数仍保留。', jobId)}
          </span>
          <button className="button" disabled={busy} onClick={() => void open(jobId)}>
            {tr('重新读取任务')}
          </button>
          <button className="button" disabled={busy} onClick={() => setJobId('')}>
            {tr('解除任务关联')}
          </button>
        </div>
      )}
      <section className="card form-stack ai-tools">
        <div className="list-toolbar">
          <h2>{tr('已保存的教材任务')}</h2>
          <button className="button" onClick={jobs.refresh}>
            <RefreshCw size={15} />
            {tr('刷新任务')}
          </button>
        </div>
        {jobs.loading ? (
          <Loading />
        ) : jobs.error ? (
          <ErrorNotice message={jobs.error} retry={jobs.refresh} />
        ) : jobs.data?.items.length ? (
          <div className="ai-document-jobs">
            {jobs.data.items.map((item) => (
              <article key={item.id}>
                <div>
                  <strong>{item.sourceName}</strong>
                  <span className={`badge ai-run-status-${item.status}`}>
                    {documentStatusLabels[item.status] || item.status}
                  </span>
                  <p className="muted">
                    {tr('{0} · 已总结{1}/{2}块 · 已生成{3}题 · 已导入{4}题{5}', localDate(item.updatedAt), item.plannedBlocks, item.blockCount, item.questionCount, item.importedCount, item.failedBlocks ? tr(' · {0}块失败', item.failedBlocks) : '')}
                  </p>
                </div>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => switchWork(() => void open(item.id))}
                >
                  <FolderOpen size={15} />
                  {tr('打开并继续')}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title={tr('还没有分批教材任务')}
            description={tr('创建任务后可离开页面，回来继续选择知识块、重试失败或确认导入。')}
          />
        )}
        <Pagination
          page={page}
          pageSize={pageSize}
          total={jobs.data?.total || 0}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          label={tr('教材任务')}
        />
      </section>
    </div>
  );
}
