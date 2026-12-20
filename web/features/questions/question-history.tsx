import { presentCard } from '../../../shared/i18n/study';
import { locale, tr } from '../../shared/i18n/locale';
import {DirectionalGradingRequirements} from './question-grading';
import { PaperGradingRequirements } from '../papers/grading-requirements';
import { isSubjectiveType } from '../../../shared/questions/question-utils';
import { useState } from 'react';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import type { AttemptAnswer, VocabularyDirection } from '../../../shared/models/types';
import { typeLabels } from '../../shared/i18n/labels';
import type { LearningQuestionSnapshot } from '../../../shared/practice/context-learning';
import { href, idPath, localDate, qs, useResource } from '../../shared/lib/api';
import { pointText } from '../../shared/lib/scoring';
import { ErrorNotice, Loading, Pagination, Markdown } from '../../shared/ui/components';
import { QuestionContent, SourceNoticeScope, questionNoticeContents } from '../../shared/ui/content-notices';
import { BlankAnswerSummary } from './question-structure';
import { vocabularyDirectionLabel } from '../papers/vocabulary-practice';
import './question-history.css';

type Verdict = 'correct' | 'partial' | 'incorrect' | 'ungraded';
interface QuestionHistoryItem {
  gradingRequirements?: string;
  vocabularyDirection?: VocabularyDirection;
  id: string; attemptId: string; source: 'paper' | 'quick';
  paperId: string; paperTitle: string; paperVersion: number; submittedAt: string;
  historyAvailable: boolean; beforeReset?: boolean;
  question: LearningQuestionSnapshot; answer: AttemptAnswer; verdict: Verdict;
  points: number | null; score: number | null;
}
interface QuestionHistoryPage {
  retention: { limit: number; available: number };
  items: QuestionHistoryItem[]; total: number; page: number; pageSize: number;
}
interface QuestionHistoryProps {
  questionId: string; partId?: string; aggregate?: boolean; beforeOpenReview?: () => boolean;
}
const verdictLabels: Record<Verdict, string> = { get correct() { return tr('正确'); }, get partial() { return tr('部分正确'); }, get incorrect() { return tr('错误'); }, get ungraded() { return tr('未判'); } };
const answerText = (value: string, question: LearningQuestionSnapshot) => question.type === 'true_false' ? value === 'true' ? tr('对 / 正确') : value === 'false' ? tr('错 / 错误') : value : value;

interface QuestionStatisticsSummary {
  answered: number; correct: number; partial: number; incorrect: number; ungraded: number;
  lastAnsweredAt: string | null; unknown?: number;
}

/** Compact counters can load with the learning sidebar without fetching any
 * historical question bodies or personal answers. Detail history stays lazy. */
export function QuestionStatistics({ questionId, partId, aggregate = false }: Pick<QuestionHistoryProps, 'questionId' | 'partId' | 'aggregate'>) {
  const resource = useResource<QuestionStatisticsSummary>(`/api/questions/${idPath(questionId)}/statistics?${qs({ partId })}`);
  const summary = resource.data;
  return <div className="question-study-statistics" data-question-id={questionId} data-part-id={partId ?? ''}>
    <div className="question-study-heading"><h3>{aggregate ? tr('整组累计作答 · 小题合计') : partId !== undefined ? tr('本小题累计作答') : tr('累计作答')}</h3><button type="button" className="icon-button question-study-refresh" aria-label={tr('刷新统计')} title={tr('刷新统计')} onClick={resource.refresh}><RefreshCw size={14} /></button></div>
    {resource.loading ? <Loading text={tr('正在读取作答统计…')} /> : resource.error ? <ErrorNotice message={resource.error} retry={resource.refresh} /> : summary && <>
      <dl className="question-history-stats" aria-label={tr('实际作答统计')}>
        <div className="question-study-total"><dt>{tr('实际作答')}</dt><dd>{summary.answered.toLocaleString(locale())}{locale() !== 'en' && <small> {tr('次')}</small>}</dd></div>
        {(['correct', 'partial', 'incorrect', 'ungraded'] as const).map(verdict => <div key={verdict} className={`question-history-stat-${verdict}`}><dt>{verdictLabels[verdict]}</dt><dd>{summary[verdict].toLocaleString(locale())}</dd></div>)}
      </dl>
      <p className="muted question-study-last-answer">{tr('最近作答：{0}', localDate(summary.lastAnsweredAt))}</p>
      <details className="question-study-counting-note"><summary>{tr('统计口径{0}', summary.unknown ? tr(' · {0}条旧记录未计入', summary.unknown) : '')}</summary><p>{tr('{0}仅计实际填写并提交的回答，漏答和草稿不计。{1}', aggregate ? tr('各小题独立计次后合计。') : tr('跨题集与随机自测累计。'), summary.unknown ? tr('另有{0}条旧记录无法确认实际填写，未计入统计。', summary.unknown) : '')}</p></details>
    </>}
  </div>;
}

/** Keep each original question/part's paging and disclosure state independent. */
export function QuestionHistory(props: QuestionHistoryProps) {
  return <QuestionHistoryContent key={`${props.questionId}:${props.partId ?? 'whole'}`} {...props} />;
}

function QuestionHistoryContent({ questionId, partId, aggregate = false, beforeOpenReview }: QuestionHistoryProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const resource = useResource<QuestionHistoryPage>(open ? `/api/questions/${idPath(questionId)}/history?${qs({ partId, page, pageSize: 10, summary: 'false' })}` : null);
  const data = resource.data;
  const title = aggregate ? tr('整组详细历史作答 · 小题合计') : partId !== undefined ? tr('本小题的详细历史作答') : tr('本题的详细历史作答');
  return <section className="card question-history" data-question-id={questionId} data-part-id={partId ?? ''}>
    <button type="button" className="question-history-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}><span><History size={18} />{title}</span><ChevronDown size={17} className={open ? 'rotated' : ''} /></button>
    {!open && <p className="muted question-history-intro">{tr('展开查看当时的题目、完整回答、判定与来源。')}</p>}
    {open && <div className="question-history-body">
      {resource.loading ? <Loading text={tr('正在读取本题作答记录…')} /> : resource.error ? <ErrorNotice message={resource.error} retry={resource.refresh} /> : data && <>
        <div className="question-history-status"><span className="muted">{tr('当前保留 {0} 条完整作答', data.total)}</span><button type="button" className="button" onClick={resource.refresh}><RefreshCw size={14} />{tr('刷新历史')}</button></div>
        <p className="muted question-history-retention">{tr('{0} 详细历史上限可在系统配置中调整；整卷历史默认不限量。清理详细记录不减少累计统计。', data.retention.limit === 0 ? tr('已关闭单题详细历史；累计统计继续保留，整卷记录按各自配置保留。') : tr('{0}保留最近 {1} 次实际填写并提交的完整作答，跨题集和随机自测合并计算。当前可查 {2} 条。', aggregate ? tr('各小题分别') : tr('本题'), data.retention.limit, data.retention.available))}</p>
        {!!data.items.length && <div className="question-history-items">{data.items.map(item => <QuestionHistoryRecord key={item.id} item={item} beforeOpenReview={beforeOpenReview} />)}</div>}
        {!data.items.length && <p className="question-history-empty">{data.retention.limit === 0 ? tr('当前未保留单题详细记录。') : tr('暂无可查看的已提交作答。完成一次实际作答并提交后，会显示在这里。')}</p>}
        {data.total > data.pageSize && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} label={tr('单题作答历史')} />}
      </>}
    </div>}
  </section>;
}

function QuestionHistoryRecord({ item, beforeOpenReview }: { item: QuestionHistoryItem; beforeOpenReview?: () => boolean }) {
  const [open, setOpen] = useState(false);
  const question = presentCard(item.question, item.vocabularyDirection, locale());
  const source = (item.source === 'quick' ? tr('随机 / 单题自测') : `${item.paperTitle} · v${item.paperVersion}`) + (item.vocabularyDirection ? ` · ${vocabularyDirectionLabel(item.vocabularyDirection, item.question.concept ? 'concept' : 'vocabulary')}` : '');
  const score = item.points == null ? tr('无分练习') : item.score == null ? tr('待判分 / {0} 分', pointText(item.points)) : tr('{0} / {1} 分', pointText(item.score), pointText(item.points));
  const values = Array.isArray(item.answer.value) ? item.answer.value : [item.answer.value];
  return <details className="question-history-record" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span className={`question-history-verdict verdict-${item.verdict}`}>{verdictLabels[item.verdict]}</span><span className="question-history-record-info"><time dateTime={item.submittedAt}>{localDate(item.submittedAt)}</time><span>{source}</span></span><span className="question-history-score">{score}</span><ChevronDown size={15} className={open ? 'rotated' : ''} /></summary>
    {open && <div className="question-history-record-body">
      {item.beforeReset && <p className="notice info">{tr('重置前记录，不计当前统计。')}</p>}
      <SourceNoticeScope mathEnabled={question.mathEnabled} contents={questionNoticeContents(question)}>
        <div className="question-history-snapshot-heading"><span className="section-label">{tr('本次提交时的题目快照')}</span><span className="badge">{typeLabels[question.type]}</span></div>
        <h3>{question.title}</h3>
        {question.groupStemMarkdown && <section className="group-material"><span className="section-label">{tr('公共材料{0}', question.groupTitle ? ` · ${question.groupTitle}` : '')}</span><QuestionContent mathEnabled={question.groupMathEnabled??question.mathEnabled}>{question.groupStemMarkdown}</QuestionContent></section>}
        <QuestionContent questionType={question.type}>{question.stemMarkdown}</QuestionContent>
        {!!question.options.length && <div className="read-options">{question.options.map(option => <div key={option.key}><strong>{option.key}</strong><QuestionContent>{option.text}</QuestionContent></div>)}</div>}
        <section className="question-history-user-answer"><h4>{tr('我的作答')}</h4>{question.type === 'fill_blank' && Array.isArray(item.answer.value) ? <ol>{values.map((value, index) => <li key={index}><span className="muted">{tr('{0}：', question.blanks?.[index]?.label || tr('第{0}空', index + 1))}</span><span className="question-history-answer-text">{value || tr('（此空未填写）')}</span></li>)}</ol> : <div className="question-history-answer-text"><Markdown mathEnabled={!!item.answer.mathEnabled}>{values.map(value => answerText(value, question)).join(tr('、'))}</Markdown></div>}<p className="muted">{tr('判定：{0} · {1}{2}', verdictLabels[item.verdict], score, item.answer.mastery != null ? tr(' · 掌握自评 {0}/3', item.answer.mastery) : '')}</p></section>
        <DirectionalGradingRequirements question={question} direction={item.vocabularyDirection||(question.type==='fill_blank'?'meaning_to_word':'word_to_meaning')} historical mathEnabled={question.mathEnabled}/>
        {isSubjectiveType(question.type)&&<PaperGradingRequirements value={item.gradingRequirements} title={tr('当时的全卷补充判题要求')}/>}
        <section className="question-history-reference"><h4>{tr('当时的参考答案{0}', question.correctAnswers.length ? ` · ${question.correctAnswers.map(value => answerText(value, question)).join(tr('、'))}` : '')}</h4><BlankAnswerSummary blanks={question.blanks} /><QuestionContent>{question.answerMarkdown}</QuestionContent>{question.explanationMarkdown && <><h4>{tr('当时的解析')}</h4><QuestionContent>{question.explanationMarkdown}</QuestionContent></>}</section>
      </SourceNoticeScope>
      <div className="question-history-record-footer"><span className="muted">{tr('来源：{0} · 提交于 {1}', source, localDate(item.submittedAt))}</span>{item.historyAvailable ? <a className="text-button" data-question-history-review="true" href={href('attempts', item.attemptId)} onClick={event => { if (beforeOpenReview?.() === false) event.preventDefault(); }}>{tr('打开整卷复盘 →')}</a> : <span className="muted">{tr('整卷历史已清理，本题完整作答仍保留。')}</span>}</div>
    </div>}
  </details>;
}
