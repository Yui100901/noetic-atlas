import { studySetTitle, studySetDescription } from '../../shared/i18n/study-labels';
import { locale, tr } from '../../shared/i18n/locale';
import { useEffect, useState } from 'react';
import { CalendarCheck2, ClipboardList, Clock3, History, Star, Target } from 'lucide-react';
import type { Paper } from '../../../shared/models/types';
import type {PaperListItem} from '../../../shared/practice/paper-list';
import type { GlobalLearningSummary, LearningCardSummaries, LearningCardSummary } from '../../../shared/practice/global-learning';
import { href, idPath, request, useResource } from '../../shared/lib/api';
import { ErrorNotice } from '../../shared/ui/components';
import { pointText } from '../../shared/lib/scoring';
import './learning-cards.css';

/** One read-only batch per visible page, including safe cancellation on search. */
export function useLearningCardSummaries(papers: ReadonlyArray<Pick<Paper,'id'>>) {
  const idsKey = JSON.stringify([...new Set(papers.map(paper => paper.id))]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; items: LearningCardSummary[]; error: string; loading: boolean }>({ key: '', items: [], error: '', loading: true });
  useEffect(() => {
    const controller = new AbortController();
    const paperIds = JSON.parse(idsKey) as string[];
    setResult({ key: idsKey, items: [], error: '', loading: paperIds.length > 0 });
    if (paperIds.length) void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      try {
        const data = await request<LearningCardSummaries>('/api/learning/card-summaries', { method: 'POST', body: JSON.stringify({ paperIds }), signal: controller.signal });
        if (!controller.signal.aborted) setResult({ key: idsKey, items: data.items, error: '', loading: false });
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ key: idsKey, items: [], error: (reason as Error).message, loading: false });
      }
    });
    return () => controller.abort();
  }, [idsKey, revision]);
  const current = result.key === idsKey;
  return { items: new Map((current ? result.items : []).map(item => [item.paperId, item.counts])), loading: !current || result.loading, error: current ? result.error : '', refresh: () => setRevision(value => value + 1) };
}

const specialSets = [
  { kind: 'wrong', get title() { return tr('全部错题'); }, get description() { return tr('汇总题集、随机与单题自测中的错题，保留答题快照与完整来源。'); }, Icon: Target },
  { kind: 'favorite', get title() { return tr('全部收藏'); }, get description() { return tr('集中查看收藏的原题，继续阅读、记笔记与巩固理解。'); }, Icon: Star },
  { kind: 'due', get title() { return tr('待复习'); }, get description() { return tr('按复习日期汇总到期原题，记录掌握程度，安排下次复习。'); }, Icon: CalendarCheck2 },
] as const;

const paperShortcuts = [
  { kind: 'wrong', tab: 'wrong', get label() { return tr('错题'); }, get accessible() { return tr('本集错题'); }, Icon: Target },
  { kind: 'favorite', tab: 'favorite', get label() { return tr('收藏'); }, get accessible() { return tr('本集收藏'); }, Icon: Star },
  { kind: 'due', tab: 'review', get label() { return locale() === 'en' ? tr('复习') : tr('待复习'); }, get accessible() { return tr('本集复习'); }, Icon: CalendarCheck2 },
  { kind: 'drafts', tab: 'drafts', get label() { return locale() === 'en' ? tr('草稿列表') : tr('草稿'); }, get accessible() { return tr('本集草稿'); }, Icon: Clock3 },
  { kind: 'submitted', tab: 'history', get label() { return tr('历史答题'); }, get accessible() { return tr('本集历史'); }, Icon: History },
] as const;

function questionUnit(count: number | undefined, unit: '题' | '道题目') {
  return locale() === 'en' && count === 1 ? tr('题目').toLowerCase() : tr(unit);
}

export function SpecialLearningSets() {
  const summary = useResource<GlobalLearningSummary>('/api/learning/global/summary');
  return <section className="special-learning-sets" aria-label={tr('系统汇总题集')}>
    <div className="special-learning-heading"><div><h2>{tr('随时回顾')}</h2><p>{tr('自动汇总的学习视图，同一题合并展示并保留全部来源。')}</p></div><span className="badge">{tr('系统题集')}</span></div>
    <div className="special-learning-grid">{specialSets.map(({ kind, title, description, Icon }) => <a className={`special-learning-card special-learning-${kind}`} key={kind} href={`#/learning/${kind}`} aria-label={tr('打开{0}', title)}><span className="special-learning-icon"><Icon size={21} /></span><div><h3>{title}</h3><p>{description}</p></div><strong aria-label={tr('{0}题数', title)}>{!summary.loading && !summary.error && summary.data ? summary.data.counts[kind].toLocaleString(locale()) : '—'}<small>{questionUnit(summary.data?.counts[kind], '题')}</small></strong></a>)}</div>
    {summary.error && <ErrorNotice message={tr('汇总题数暂不可用：{0}', summary.error)} retry={summary.refresh} />}
  </section>;
}

export function PaperCard({ paper, index, counts, loading }: { paper: PaperListItem; index: number; counts?: LearningCardSummary['counts']; loading: boolean }) {
  const title = studySetTitle(paper);
  const count = (kind: keyof LearningCardSummary['counts']) => !loading && counts ? counts[kind].toLocaleString(locale()) : '—';
  return <article className="paper-card" aria-label={tr('题集：{0}', title)}>
    <a className="paper-card-main" href={href('papers', paper.id)}><div className="paper-card-top"><span className={`paper-symbol paper-symbol-${index % 3}`}><ClipboardList size={23} /></span>{paper.archived && <span className="badge status-muted">{tr('已归档')}</span>}</div><h3>{title}</h3><p>{studySetDescription(paper) || tr('从这套练习开始，检验自己的理解。')}</p><div className="paper-score-label">{['vocabulary','concept'].includes(paper.practiceKind || '') && <span className="badge">{paper.practiceKind === 'concept' ? tr('概念题集 · 双向练习') : tr('词汇题集 · 双向练习')}</span>}<span className="badge">{!paper.scoring ? tr('历史计分') : !paper.scoring.enabled ? tr('无分练习') : tr('{0}{1} 分', paper.scoring.scheme === 'legacy' ? tr('历史计分 · ') : tr('计分 · '), pointText(paper.scoring.totalPoints))}</span>{paper.scoring?.enabled && <span>{tr('客观 {0} · 主观 {1}', pointText(paper.scoring.objectivePoints), pointText(paper.scoring.subjectivePoints))}</span>}</div><div className="paper-card-footer"><strong>{paper.questionCount} <small>{questionUnit(paper.questionCount, '道题目')}</small></strong><span>v{paper.version} <span className="dot">·</span> {paper.archived ? tr('查看与恢复 →') : tr('查看与学习 →')}</span></div></a>
    <nav className="paper-card-shortcuts" aria-label={tr('{0}学习快捷入口', title)} aria-busy={loading}>
      {paperShortcuts.map(({ kind, tab, label, accessible, Icon }) => <a key={kind} href={`#/papers/${idPath(paper.id)}?tab=${tab}`} aria-label={tr('{0}：{1}', accessible, title)}><Icon size={13} /><span>{label}</span><strong title={count(kind)}>{count(kind)}</strong></a>)}
    </nav>
    {!loading && !counts && <p className="paper-card-progress-unavailable">{tr('进度暂不可用')}</p>}
  </article>;
}
