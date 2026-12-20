import { tr } from '../../shared/i18n/locale';
import type { MouseEvent } from 'react';
import type { GlobalLearningKind, GlobalLearningQuestion, LearningOrigin } from '../../../shared/practice/global-learning';
import { href, idPath, localDate } from '../../shared/lib/api';
import { vocabularyDirectionLabel } from '../papers/vocabulary-practice';
import './learning-origins.css';

function originTitle(origin: LearningOrigin) {
  const title = origin.source === 'library' ? tr('知识题库') : origin.source === 'quick' ? tr('随机与单题自测') : origin.paperTitle;
  return title + (origin.vocabularyDirection ? ` · ${vocabularyDirectionLabel(origin.vocabularyDirection, origin.practiceKind)}` : '');
}

export function snapshotDescription(item: GlobalLearningQuestion) {
  if (item.snapshotSource === 'library') return tr('展示当前原题内容；学习状态与知识题库共享。');
  const origin = item.origins.find(value => value.attemptId === item.attemptId);
  return tr('展示最近错误快照：{0}{1} · {2}{3}。', origin ? originTitle(origin) : tr('已保存作答'), origin?.paperVersion != null && origin.source === 'paper' ? ` · v${origin.paperVersion}` : '', localDate(origin?.submittedAt || origin?.startedAt || item.lastPracticedAt), item.attemptId ? tr(' · 答题 {0}', item.attemptId) : '');
}

/** Preserve all provenance, including separate current membership and attempts. */
export function LearningOrigins({ item, kind, onNavigate }: { item: GlobalLearningQuestion; kind: GlobalLearningKind; onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  const primary = item.origins.find(origin => origin.attemptId === item.attemptId) || item.origins[0];
  return <details className="learning-origins"><summary>{kind === 'wrong' ? tr('错题产生于') : tr('关联来源')} · {primary ? originTitle(primary) : tr('知识题库')}{item.origins.length > 1 ? tr(' · 共 {0} 项，展开全部来源', item.origins.length) : tr(' · 展开来源详情')}</summary>
    {kind !== 'wrong' && <p className="learning-origin-note">{tr('列出当前题集成员关系与相关作答；关联关系不代表收藏或复习操作发生在这些题集中。')}</p>}
    <ul>{item.origins.map((origin, index) => <li key={`${origin.source}:${origin.paperId || ''}:${origin.attemptId || 'membership'}:${index}`}>
      <div className="learning-origin-title">{origin.source === 'paper' && origin.paperId ? <a href={`#/papers/${idPath(origin.paperId)}${origin.deleted ? '/activity' : ''}?tab=${kind === 'wrong' ? 'wrong' : kind === 'favorite' ? 'favorite' : 'review'}`} onClick={onNavigate}>{origin.paperTitle}</a> : origin.source === 'quick' ? <a href={`#/quick?tab=${kind === 'wrong' ? 'wrong' : kind === 'favorite' ? 'favorite' : 'review'}`} onClick={onNavigate}>{tr('随机与单题自测')}</a> : <span>{tr('知识题库 · 直接收藏 / 复习入口')}</span>}
        {origin.deleted && <span className="badge status-muted">{tr('题集已删除 · 历史保留')}</span>}{origin.archived && <span className="badge status-muted">{tr('题集已归档')}</span>}{origin.paperVersion != null && <span className="badge">v{origin.paperVersion}</span>}{origin.vocabularyDirection && <span className="badge">{vocabularyDirectionLabel(origin.vocabularyDirection, origin.practiceKind)}</span>}
      </div>
      {origin.attemptId ? <p>{origin.historyAvailable === false ? <span>{tr('原答题历史已清理 · {0} · 错题与来源保留', origin.attemptId)}</span> : <a href={href('attempts', origin.attemptId)} onClick={onNavigate}>{tr('查看这次答题 · {0}', origin.attemptId)}</a>}<span> · {localDate(origin.submittedAt || origin.startedAt)}</span>{origin.answerState && <span> · {origin.answerState === 'unanswered' ? tr('客观题漏答') : tr('回答错误')}</span>}{kind === 'wrong' && origin.wrongCount != null && <span> {tr('· 本来源累计错误 {0} 次', origin.wrongCount)}</span>}{item.snapshotSource === 'attempt' && origin.attemptId === item.attemptId && <strong> {tr('· 当前展示的快照')}</strong>}</p> : <p>{origin.source === 'library' ? tr('当前没有关联题集或作答，学习记录直接归属知识题库原题。') : tr('当前题集包含此题，可进入题集继续学习。')}</p>}
    </li>)}</ul>
    {kind === 'wrong' && <p className="learning-origin-note">{tr('同一道题在不同来源合并展示。当前阅读最近一次错误快照；整卷历史清理后仍保留错误题目和来源摘要。')}</p>}
  </details>;
}
