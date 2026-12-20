import { systemText, tr } from '../i18n/locale';
import type {
  ConfigurationChange,
  ConfigurationPreview,
} from '../../../shared/models/configuration';
import type { DataPackagePreview } from '../../../shared/models/data-packages';
import { configurationLabels, displayConfigurationValue } from '../lib/configuration-values';

const kinds: Record<string, string> = {
  get share() {
    return tr('内容分享');
  },
  get migration() {
    return tr('可信数据迁移');
  },
  get configuration() {
    return tr('配置迁移');
  },
  get 'question-template'() {
    return tr('新增题目');
  },
  get 'question-update'() {
    return tr('修改待审核题目');
  },
};
const labels: Record<string, string> = {
  get domains() {
    return tr('领域');
  },
  get categories() {
    return tr('分类');
  },
  get tags() {
    return tr('标签');
  },
  get assets() {
    return tr('附件');
  },
  get questions() {
    return tr('题目');
  },
  get papers() {
    return tr('题集');
  },
  get documents() {
    return tr('资料');
  },
  get attempts() {
    return tr('作答记录');
  },
  get study() {
    return tr('学习状态');
  },
  get questionDrafts() {
    return tr('编辑草稿');
  },
  get questionRevisions() {
    return tr('修订历史');
  },
  get settings() {
    return tr('系统配置');
  },
  get questionBanks() {
    return tr('历史引用集合');
  },
  get studyParts() {
    return tr('小题学习状态');
  },
  get learningResults() {
    return tr('学习结果');
  },
  get reviews() {
    return tr('复习记录');
  },
  get focusSessions() {
    return tr('专注复习会话');
  },
  get documentVersions() {
    return tr('资料版本');
  },
  get learningDays() {
    return tr('每日学习计划');
  },
  get learningTaskResults() {
    return tr('计划任务结果');
  },
  get paperDrafts() {
    return tr('组题草稿');
  },
  get documentDrafts() {
    return tr('资料草稿');
  },
  get aiWorkspaceDrafts() {
    return tr('AI 工作台草稿');
  },
  get questionHistory() {
    return tr('单题作答历史');
  },
  get dailyPushes() {
    return tr('每日推荐');
  },
  get reviewCards() {
    return tr('复习卡片');
  },
  get reviewEvents() {
    return tr('复习调度记录');
  },
  get questionFeedback() {
    return tr('题目反馈');
  },
  get qualityScans() {
    return tr('质量扫描记录');
  },
  get qualityIssues() {
    return tr('质量问题');
  },
};

function PackageCounts({
  counts,
  omitQuestions = false,
}: {
  counts: DataPackagePreview['counts'];
  omitQuestions?: boolean;
}) {
  const entries = Object.entries(counts).filter(([key]) => !omitQuestions || key !== 'questions');
  const active = entries.filter(([, value]) => Object.values(value).some((count) => count > 0));
  const empty = entries.length - active.length;
  if (!entries.length) return null;
  return (
    <>
      {active.length ? (
        <div className="table-scroll">
          <table className="data-package-counts">
            <thead>
              <tr>
                <th>{tr('内容')}</th>
                <th>{tr('新增')}</th>
                <th>{tr('复用')}</th>
                <th>{tr('另存')}</th>
                <th>{tr('保留本机')}</th>
              </tr>
            </thead>
            <tbody>
              {active.map(([key, count]) => (
                <tr key={key}>
                  <th>{labels[key] || key}</th>
                  {(['added', 'reused', 'remapped', 'skipped'] as const).map((field) => (
                    <td key={field}>{count[field]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">{tr('本包没有需要合并的记录。')}</p>
      )}
      {empty > 0 && <p className="muted">{tr('其余 {0} 类数据为空。', empty)}</p>}
    </>
  );
}

function ConfigurationChanges({
  title,
  changes,
}: {
  title: string;
  changes: ConfigurationChange[];
}) {
  return (
    <section className="data-package-config-section">
      <h4>{title}</h4>
      {changes.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr('配置项')}</th>
                <th>{tr('当前值')}</th>
                <th>{tr('导入值')}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.key}>
                  <th>{configurationLabels[change.key] || change.key}</th>
                  <td>{displayConfigurationValue(change.before, change.key)}</td>
                  <td>{displayConfigurationValue(change.after, change.key)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">{tr('没有差异。')}</p>
      )}
    </section>
  );
}

function ConfigurationPreviewBody({ details }: { details: ConfigurationPreview }) {
  return (
    <>
      <ConfigurationChanges title={tr('常规配置')} changes={details.systemChanges} />
      <ConfigurationChanges title={tr('AI配置')} changes={details.aiChanges} />
      <p>{systemText(details.aiKey.message)}</p>
    </>
  );
}

/** Important admission and destructive-operation confirmations stay visible.
 * Longer explanatory text is optional reading after the relevant summary. */
export function DataPackagePreviewBody({
  preview,
  busy,
  trusted,
  onTrusted,
  retention,
  onRetention,
}: {
  preview: DataPackagePreview;
  busy: boolean;
  trusted: boolean;
  onTrusted: (value: boolean) => void;
  retention: boolean;
  onRetention: (value: boolean) => void;
}) {
  return (
    <>
      <h3>{preview.title}</h3>
      <p>
        {tr('已识别用途：')}
        <strong>{kinds[preview.kind] || preview.kind}</strong>
      </p>
      <PackageCounts
        counts={preview.counts}
        omitQuestions={!!preview.dedup && preview.dedup.enabled !== false}
      />
      {!!preview.dedup?.historyReservedIds?.length && (
        <p className="notice warning" role="status">
          {tr(
            '本包有 {0} 个题号仍关联已删除题目的历史记录（{1}{2}）。新增这些题时将自动分配新题号，保留旧题的历史记录。',
            preview.dedup.historyReservedIds.length,
            preview.dedup.historyReservedIds.slice(0, 5).join(tr('、')),
            preview.dedup.historyReservedIds.length > 5 ? tr('等') : '',
          )}
        </p>
      )}
      {preview.kind === 'share' && (
        <p className="notice info">
          {preview.dedup?.enabled === false
            ? tr(
                '分享新增题目进入待审核。本次已关闭内容查重，不自动合并重复或相似题；同号冲突会安全重编号。含新题的题集先归档，审核后可恢复。',
              )
            : tr(
                '分享新增题目进入待审核，完全重复复用原题；相似内容可核对差异后覆盖、保留原题或保留两者。含新题的题集先归档，审核后可恢复。',
              )}
        </p>
      )}
      {preview.kind === 'question-template' && (
        <p className="notice info">
          {tr('所有新增题目进入待审核，文件中的原审核状态不会直接生效。')}
        </p>
      )}
      {preview.kind === 'question-update' && (
        <p className="notice info">{tr('只修订现有待审核题目，保留原题号并核对版本。')}</p>
      )}
      {preview.kind === 'migration' && (
        <div className="notice warning">
          <div>
            <p>{tr('迁移保留原审核状态及包中包含的学习记录。同ID已有内容保留本机版本。')}</p>
            <label className="check-row">
              <input
                type="checkbox"
                checked={trusted}
                disabled={busy}
                onChange={(event) => onTrusted(event.target.checked)}
              />
              {tr('我确认这是自己的备份或可信来源的迁移包。')}
            </label>
          </div>
        </div>
      )}
      {preview.details && <ConfigurationPreviewBody details={preview.details} />}
      {preview.details && preview.details.retention.total > 0 && (
        <div className="notice warning">
          <div>
            <p>
              {tr(
                '应用配置将清理超限草稿／历史等 {0} 份记录。累计学习状态按原保留规则处理。',
                preview.details.retention.total,
              )}
            </p>
            <label className="check-row">
              <input
                type="checkbox"
                checked={retention}
                disabled={busy}
                onChange={(event) => onRetention(event.target.checked)}
              />
              {tr('我确认应用配置并清理上述超限记录。')}
            </label>
          </div>
        </div>
      )}
      {preview.warnings.length > 0 && (
        <details className="help-disclosure">
          <summary>{tr('查看完整导入说明（{0}项）', preview.warnings.length)}</summary>
          <ul>
            {preview.warnings.map((warning, index) => (
              <li key={index}>{systemText(warning)}</li>
            ))}
          </ul>
        </details>
      )}
      {preview.questions && (
        <details className="help-disclosure">
          <summary>{tr('题目明细（{0}）', preview.questions.length)}</summary>
          <ul>
            {preview.questions.slice(0, 100).map((question) => (
              <li key={question.id}>
                {question.id} · {question.title}
              </li>
            ))}
          </ul>
          {preview.questions.length > 100 && (
            <p className="muted">{tr('其余题目按清单一并导入。')}</p>
          )}
        </details>
      )}
    </>
  );
}
