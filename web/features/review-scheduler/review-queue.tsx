import { locale, tr } from '../../shared/i18n/locale';
import { ShareButton } from '../sharing/share-button';
import { replaceCurrentHashLocation } from '../../shared/lib/route-location';
import { useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, RefreshCw } from 'lucide-react';
import type { ReviewDirection, ReviewQueue } from '../../../shared/models/adaptive-review';
import { DEFAULT_REVIEW_SCHEDULING } from '../../../shared/models/settings';
import { localDate, qs, useResource } from '../../shared/lib/api';
import { CategoryOptions, Empty, ErrorNotice, Field, Loading, Pagination, useApp } from '../../shared/ui/components';
import './review-scheduling.css';
import { FocusLauncher } from './focus-launcher';
import {learningListHref,learningReaderHref,readLearningPagination,type LearningReaderContext} from '../practice/learning-reader-navigation';

type QueueKind = 'all' | 'overdue' | 'relearning' | 'today';
const labels = { get all() { return tr('全部到期'); }, get overdue() { return tr('已经逾期'); }, get relearning() { return tr('短期重学'); }, get today() { return tr('今日到期'); } };
const directions: Record<ReviewDirection, string> = { get standard() { return tr('普通练习'); }, get word_to_meaning() { return tr('词卡／概念顺向'); }, get meaning_to_word() { return tr('词卡／概念逆向'); } };

export function AdaptiveReviewQueue() {
  const { bootstrap } = useApp();
  const enabled = (bootstrap.settings?.reviewScheduling || DEFAULT_REVIEW_SCHEDULING).strategy === 'fsrs';
  const [initial]=useState(()=>new URLSearchParams(window.location.hash.split('?')[1]));
  const [kind,setKind]=useState<QueueKind>(()=>['all','overdue','relearning','today'].includes(initial.get('queueKind')||'')?initial.get('queueKind') as QueueKind:'all');
  const [domainId,setDomainId]=useState(initial.get('queueDomainId')||''),[categoryId,setCategoryId]=useState(initial.get('queueCategoryId')||''),[direction,setDirection]=useState(initial.get('queueDirection')||'');
  const [initialPagination]=useState(()=>readLearningPagination(initial,true));
  const [page,setPage]=useState(initialPagination.page),[pageSize,setPageSize]=useState(initialPagination.pageSize);
  const context:LearningReaderContext={scope:'queue',kind:'due',queueKind:kind,domainId,categoryId,direction,page,pageSize};
  useEffect(()=>{if(enabled)replaceCurrentHashLocation(learningListHref(context));},[enabled,kind,domainId,categoryId,direction,page,pageSize]);
  const resource = useResource<ReviewQueue>(enabled ? `/api/review-scheduler/queue?${qs({ kind, domainId, categoryId, direction, page, pageSize })}` : null);
  useEffect(() => { if (!enabled) return; const refresh = () => { if (document.visibilityState === 'visible' && !document.body.classList.contains('exam-active')) resource.refresh(); }; const timer = setInterval(refresh, 30000); window.addEventListener('focus', refresh); return () => { clearInterval(timer); window.removeEventListener('focus', refresh); }; }, [enabled, resource.refresh]);
  useEffect(() => { if (!resource.data || resource.loading) return; const maximum = Math.max(1, Math.ceil(resource.data.total / pageSize)); if (page > maximum) setPage(maximum); }, [resource.data, resource.loading, page, pageSize]);
  if (!enabled) return null;
  const change = (name: 'domain' | 'category' | 'direction' | 'kind', value: string) => { setPage(1); if (name === 'domain') { setDomainId(value); setCategoryId(''); } else if (name === 'category') setCategoryId(value); else if (name === 'direction') setDirection(value); else setKind(value as QueueKind); };
  return <section className="card adaptive-queue" aria-label={tr('自适应复习队列')}><div className="adaptive-queue-heading"><div><h2><CalendarClock size={17} />{tr('实时复习队列')}</h2><p>{tr('按当前时刻读取到期任务，短期重学到时会进入队列。原有复习日期继续保留，首次有效复习后建立FSRS状态。')}</p></div><div className="adaptive-queue-actions"><ShareButton kind="learning" learning={{kind:'due'}} filters={{kind,domainId:domainId||undefined,categoryId:categoryId||undefined,direction:direction||undefined}}/><FocusLauncher filters={{kind,domainId:domainId||undefined,categoryId:categoryId||undefined,direction:direction||undefined}}/><button className="button" type="button" disabled={resource.loading} aria-label={tr('刷新实时复习队列')} onClick={resource.refresh}><RefreshCw size={15} />{tr('刷新')}</button></div></div>
    {resource.data && <div className="adaptive-queue-counts"><span>{tr('当前到期')} <strong>{resource.data.summary.due}</strong>{locale() !== 'en' && tr('项')}</span><span>{tr('逾期 {0}', resource.data.summary.overdue)}</span><span>{tr('短期重学 {0}', resource.data.summary.relearning)}</span><span>{tr('已暂停 {0}', resource.data.summary.suspended)}</span></div>}
    <div className="adaptive-queue-filters"><Field label={tr('复习任务')}><select value={kind} onChange={event => change('kind', event.target.value)}>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field label={tr('复习领域')}><select value={domainId} onChange={event => change('domain', event.target.value)}><option value="">{tr('所有领域')}</option>{bootstrap.domains.map(domain => <option key={domain.id} value={domain.id}>{domain.name}</option>)}</select></Field><Field label={tr('复习分类')}><select value={categoryId} onChange={event => change('category', event.target.value)}><option value="">{tr('所有分类')}</option><CategoryOptions categories={bootstrap.categories} domainId={domainId || undefined} /></select></Field><Field label={tr('任务方向')}><select value={direction} onChange={event => change('direction', event.target.value)}><option value="">{tr('全部方向')}</option>{Object.entries(directions).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></Field></div>
    {resource.loading ? <Loading text={tr('正在读取到期复习…')} /> : resource.error ? <ErrorNotice message={resource.error} retry={resource.refresh} /> : resource.data?.items.length ? <div className="adaptive-queue-list">{resource.data.items.map(item => <article className="adaptive-queue-item" key={item.key}><div><strong>{item.direction === 'meaning_to_word' ? (item.practiceKind === 'concept' ? tr('概念逆向任务 · 看描述想概念') : tr('词汇逆向任务 · 看释义想词')) : <>{item.title}{item.partTitle ? ` · ${item.partTitle}` : ''}</>}</strong><p>{item.reason === 'legacy' ? tr('原有复习安排') : item.reason === 'relearning' ? tr('短期重学') : item.reason === 'overdue' ? tr('已逾期') : tr('今日到期')} · {item.practiceKind === 'concept' && item.direction === 'standard' ? tr('概念顺向 · 沿用原复习计划') : directions[item.logicalDirection || item.direction]} · {localDate(item.dueAt)}</p></div><a className="button feature-entry" aria-label={tr('复习任务：{0}', item.direction === 'meaning_to_word' ? (item.practiceKind === 'concept' ? tr('看描述想概念') : tr('看释义想词')) : item.title)} href={learningReaderHref(context,item.key)}>{tr('查看与复习')}<ArrowRight size={14} /></a></article>)}</div> : <Empty title={tr('目前没有到期任务')} description={tr('未到期和已暂停的任务不会混入队列；可以继续学习新题，或稍后刷新。')} />}
    {!resource.loading && !resource.error && resource.data && <Pagination page={page} pageSize={pageSize} total={resource.data.total} onPage={setPage} onPageSize={size => { setPageSize(size); setPage(1); }} label={tr('实时复习任务')} />}

  </section>;
}
