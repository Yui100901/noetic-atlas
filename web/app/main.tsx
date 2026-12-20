import { applyLocale, cachedLocale, locale, systemText, tr } from '../shared/i18n/locale';
import { DEFAULT_LOCALE } from '../../shared/models/settings';
import { LanguagePicker, LanguageProvider } from '../shared/i18n/language-picker';
import { useLocale } from '../shared/i18n/use-locale';
import { TaskNotificationButton } from '../features/tasks/task-notification-button';
import { setTasksEnabled } from '../features/tasks/client';
import type { BackgroundTask } from '../../shared/tasks/tasks';
import { PdfIndexRunner } from '../features/library/pdf-index-runner';
import { appVersion } from '../shared/lib/app-version';
import {DashboardWeeklyCard} from '../features/analytics/dashboard-weekly-card';
import { FirstRunGuide } from './first-run-guide';
import { ExamNavigationGuard } from '../features/practice/exam-guard';
import { isNativeApp } from '@platform';
import React, { useEffect, useRef, useState, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BarChart3, BookOpen, CalendarCheck2, ChevronRight, CircleHelp, Settings2, ClipboardList, Command, Database, Files, FolderTree, GraduationCap, LayoutDashboard, LibraryBig, Menu, Plus, X } from 'lucide-react';
import type { Bootstrap } from '../../shared/models/types';
import { typeLabels } from '../shared/i18n/labels';
import { useResource } from '../shared/lib/api';
import { AppContext, Empty, ErrorNotice, Loading, PageHeader, useApp } from '../shared/ui/components';
import { readPaperContentsContext } from '../features/papers/reader-navigation';
import { isSettingsNavigation } from '../features/settings/settings-navigation';
import { allowHashNavigation, markNavigationEntry } from '../shared/lib/navigation-guard';
import { DailyPushProvider, DailyPushQuickLink } from '../features/daily-push/daily-push';
import { SearchReturnLink, UnifiedSearchBar } from '../features/search/search-bar';
import {lazyPage} from '../shared/lib/lazy-page';
import './styles.css';
import './dashboard.css';
import '../shared/ui/layout.css';
import './navigation.css';
import { upgradeGuideHref } from '../shared/lib/feature-destinations';
import '../shared/ui/feature-entry.css';
import { applyTheme, initializeTheme } from '../shared/theme/theme';
import '../shared/theme/themes.css';

const LearningPlanPage=lazyPage(()=>import('../features/daily-push/learning-plan-page').then(module=>({default:module.LearningPlanPage})));
const FocusReviewPage = lazyPage(() => import('../features/review-scheduler/focus-review').then(module => ({default:module.FocusReviewPage})));
const HandbookPage = lazyPage(() => import('../features/help/handbook').then(module => ({default:module.HandbookPage})));
const QuestionDetail = lazyPage(() => import('../features/questions/questions').then(module => ({default:module.QuestionDetail})));
const QuestionEditor = lazyPage(() => import('../features/questions/questions').then(module => ({default:module.QuestionEditor})));
const QuestionsPage = lazyPage(() => import('../features/questions/questions').then(module => ({default:module.QuestionsPage})));
const PaperDetailPage = lazyPage(() => import('../features/papers/papers').then(module => ({default:module.PaperDetailPage})));
const PapersPage = lazyPage(() => import('../features/papers/papers').then(module => ({default:module.PapersPage})));
const PaperQuestionPage = lazyPage(() => import('../features/papers/paper-question').then(module => ({default:module.PaperQuestionPage})));
const PaperEditor = lazyPage(() => import('../features/papers/paper-editor').then(module => ({default:module.PaperEditor})));
const AttemptPage = lazyPage(() => import('../features/practice/attempt').then(module => ({default:module.AttemptPage})));
const TaxonomyPage = lazyPage(() => import('../features/taxonomy/taxonomy').then(module => ({default:module.TaxonomyPage})));
const QuickPracticePage = lazyPage(() => import('../features/practice/quick-practice').then(module => ({default:module.QuickPracticePage})));
const QuestionReviewPage = lazyPage(() => import('../features/questions/question-review').then(module => ({default:module.QuestionReviewPage})));
const DocumentSourcePage = lazyPage(() => import('../features/library/document-source-page').then(module=>({default:module.DocumentSourcePage})));
const DocumentDetailPage = lazyPage(() => import('../features/library/documents').then(module => ({default:module.DocumentDetailPage})));
const DocumentEditor = lazyPage(() => import('../features/library/documents').then(module => ({default:module.DocumentEditor})));
const DocumentsPage = lazyPage(() => import('../features/library/documents').then(module => ({default:module.DocumentsPage})));
const DeletedSetActivityPage = lazyPage(() => import('../features/practice/context-learning').then(module => ({default:module.DeletedSetActivityPage})));
const LearningQuestionPage = lazyPage(() => import('../features/practice/learning-question-page').then(module => ({default:module.LearningQuestionPage})));
const GlobalLearningPage = lazyPage(() => import('../features/practice/global-learning').then(module => ({default:module.GlobalLearningPage})));
const SettingsPage = lazyPage(() => import('../features/settings/settings').then(module => ({default:module.SettingsPage})));
const VocabularyReferencePage = lazyPage(() => import('../features/questions/vocabulary').then(module => ({default:module.VocabularyReferencePage})));
const ContentQualityPage = lazyPage(() => import('../features/content-quality/content-quality').then(module => ({default:module.ContentQualityPage})));
const SharingPage = lazyPage(() => import('../features/sharing/sharing').then(module => ({default:module.SharingPage})));
const AnalyticsPage = lazyPage(() => import('../features/analytics/analytics').then(module => ({default:module.AnalyticsPage})));
const UnifiedSearchPage = lazyPage(() => import('../features/search/search').then(module => ({default:module.UnifiedSearchPage})));

const TaskCenterPage=lazyPage(()=>import('../features/tasks/task-center').then(module=>({default:module.TaskCenterPage})));
initializeTheme();

function Dashboard() {
  const { bootstrap } = useApp();
  const { stats } = bootstrap;
  const needsFirstRun = stats.totalQuestions === 0 && stats.totalPapers === 0;
  const due = stats.dueCount;
  const date = new Intl.DateTimeFormat(locale(), {
    month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Shanghai',
  }).format(new Date());
  return (
    <>
      <PageHeader
        eyebrow={date}
        title={tr('保持好奇，让知识慢慢生长。')}
        description={tr('从一个问题开始，把今天的理解，留给未来的自己。')}
      />
      {needsFirstRun && <FirstRunGuide />}
      <div className="dashboard-stats"><a href="#/questions" className="stat-card"><span className="stat-icon"><LibraryBig size={21} /></span><span>{tr('知识题目')}</span><strong>{stats.totalQuestions.toLocaleString(locale())}<small>{tr('题')}</small></strong><p>{tr('通用 {0}', stats.generalQuestions)} <span className="dot">·</span> {tr('个人专项 {0}', stats.personalQuestions)}</p></a><a href="#/papers" className="stat-card"><span className="stat-icon orange"><ClipboardList size={21} /></span><span>{tr('我的题集')}</span><strong>{stats.totalPapers}<small>{tr('份')}</small></strong><p>{tr('手动选题、标签随机与历史复盘')}</p></a><a href="#/learning/due" className="stat-card"><span className="stat-icon purple"><CalendarCheck2 size={21} /></span><span>{tr('待复习')}</span><strong>{stats.dueCount}<small>{tr('题')}</small></strong><p>{due ? tr('把到期的知识，再回顾一遍') : tr('按掌握程度，安排下次复习')}</p></a><a href="#/documents" className="stat-card"><span className="stat-icon blue"><Files size={21} /></span><span>{tr('学习资料')}</span><strong>{stats.totalDocuments}<small>{tr('份')}</small></strong><p>{tr('阅读材料、学习路线与知识笔记')}</p></a></div>
      {!needsFirstRun && <div className="dashboard-middle"><section className="card learning-next"><div className="section-label"><span className="live-dot" />{tr('今日学习建议')}</div><h2>{due ? tr('有 {0} 道知识点，等你再次巩固。', due) : tr('从熟悉的领域，走深一点。')}</h2><p>{due ? tr('先回顾到期知识，再开始新的练习。用自己的话讲清楚，比记住标准答案更重要。') : tr('挑选一个想掌握的知识点，独立回答，再核对原理、边界和常见误区。')}</p><div><a className="button primary" href={due ? '#/learning/due' : '#/questions'}>{due ? tr('开始到期复习') : tr('浏览知识题库')}<ArrowRight size={16} /></a><a className="button feature-entry" href="#/papers/new/manual"><Plus size={16} />{tr('创建题集')}</a><DailyPushQuickLink /></div><span className="learning-decoration" aria-hidden="true"><BookOpen size={108} strokeWidth={0.8} /></span></section><section className="card distribution-card"><div className="card-heading"><h2>{tr('知识的不同练法')}</h2><span className="muted">{tr('题型分布')}</span></div><div className="distribution-bars">{Object.entries(typeLabels).map(([type, label]) => { const value = stats.typeCounts[type] || 0; return <div key={type}><span>{label}</span><div className="distribution-track"><i style={{ width: `${stats.totalQuestions ? Math.max(2, value / stats.totalQuestions * 100) : 0}%` }} /></div><strong>{value}</strong></div>; })}</div><p className="muted">{tr('先理解，再判断，最后用场景验证。')}</p></section></div>}<div className="dashboard-utilities"><DashboardWeeklyCard/><section className="card handbook-entry" aria-label={tr('用户使用手册入口')}><BookOpen size={25}/><h2>{tr('用户使用手册')}</h2><p>{tr('查找题库、题集、AI辅助、复习与数据迁移的操作说明，离线也可查看。')}</p><a className="button feature-entry" href="#/help">{tr('打开使用手册')}<ArrowRight size={15}/></a></section></div><section className="dashboard-domains"><div className="section-heading"><div><h2>{tr('沿着知识的脉络探索')}</h2><p>{tr('领域组织知识，标签连接不同方向。')}</p></div><a className="button feature-entry" href="#/taxonomy"><FolderTree size={16} />{tr('管理领域与分类')}</a></div><div className="domain-grid">{bootstrap.domains.map((domain, index) => { const categories = bootstrap.categories.filter(category => category.domainId === domain.id && category.parentId === null); return <a className="domain-card" key={domain.id} href={`#/questions?domainId=${encodeURIComponent(domain.id)}`}><span className={`domain-card-icon tone-${index % 5}`}><GraduationCap size={20} /></span><div><h3>{domain.name}</h3><p>{categories.slice(0, 3).map(category => category.name).join(' · ') || domain.description || tr('新的知识正在生长')}</p><span className="domain-card-counts">{tr('{0} 个分类 · {1} 题', bootstrap.categories.filter(category => category.domainId === domain.id).length, (stats.domainQuestionCounts?.[domain.id]?.published ?? 0).toLocaleString(locale()))}{(stats.domainQuestionCounts?.[domain.id]?.pending ?? 0) > 0 && <> {tr('· {0} 题待审', stats.domainQuestionCounts![domain.id].pending.toLocaleString(locale()))}</>} <ChevronRight size={12} /></span></div></a>; })}<a className="domain-card add-domain-card" href="#/taxonomy"><span className="domain-card-icon"><Plus size={21} /></span><div><h3>{tr('新的学习领域')}</h3><p>{tr('不止计算机，任何知识都可以安放。')}</p><span>{tr('添加领域')} <ChevronRight size={12} /></span></div></a></div></section>
      <div className="dashboard-bottom">
        <section className="card local-first">
          <div className="data-icon"><Database size={23} /></div>
          <h2>{tr('你的积累，有自己的位置。')}</h2>
          <p>{tr('所有题目、笔记与学习记录保存在本地 SQLite。定期备份，把知识带到下一台电脑。')}</p>
          <div className="dashboard-guide-actions">
            <a className="button feature-entry" href="#/settings?tab=backup">
              <Database size={16} />{tr('管理数据与备份')}
            </a>
            {!needsFirstRun && <a className="button" href={upgradeGuideHref}>{tr('备份、升级与恢复')}</a>}
          </div>
          <div className="local-first-footer"><span className="live-dot" />{tr('本地优先')} <span className="dot">·</span> {tr('自定义领域')} <span className="dot">·</span> {tr('开放迁移')}</div>
        </section>
      </div>
    </>
  );
}

const nav = [{ key: 'overview', get label() { return tr('知识总览'); }, icon: LayoutDashboard, path: '#/' }, { key: 'questions', get label() { return tr('知识题库'); }, icon: LibraryBig, path: '#/questions' }, { key: 'papers', get label() { return tr('题集与练习'); }, icon: ClipboardList, path: '#/papers' }, { key: 'analytics', get label() { return tr('综合统计'); }, icon: BarChart3, path: '#/analytics' }, { key: 'documents', get label() { return tr('资料库'); }, icon: Files, path: '#/documents' }, { key: 'taxonomy', get label() { return tr('分类与标签'); }, icon: FolderTree, path: '#/taxonomy' }, { key: 'sharing', get label() { return tr('分享与导入'); }, icon: ArrowRight, path: '#/sharing' }];
function useHash() { const [hash, setHash] = useState(window.location.hash || '#/'); const index = useRef(0); useEffect(() => { index.current = markNavigationEntry(0); const listener = (event: HashChangeEvent) => { if (!allowHashNavigation(event)) return; index.current = markNavigationEntry(index.current + 1); setHash(window.location.hash || '#/'); window.scrollTo({ top: 0 }); }; window.addEventListener('hashchange', listener); return () => window.removeEventListener('hashchange', listener); }, []); return hash; }
function Router({ hash }: { hash: string }) {
  const [pathname, query] = hash.replace(/^#\/?/, '').split('?'); const [section, rawId, action] = pathname.split('/'); let id = ''; try { id = decodeURIComponent(rawId || ''); } catch { return <Empty title={tr('链接格式不正确')} actions={<a href="#/">{tr('返回总览')}</a>} />; }
  const params = new URLSearchParams(query); const key = hash;
  if (!section) return <Dashboard />;
  if(section==='tasks')return <TaskCenterPage/>;
  if (section === 'help') return <HandbookPage key={key}/>;
  if (section === 'content-quality') return <ContentQualityPage key={key} questionId={params.get('questionId')||''} feedbackId={params.get('feedbackId')||''} issueId={params.get('issueId')||''} />;
  if (section === 'search') return <UnifiedSearchPage key={key} hash={hash} />;
  if(section==='vocabulary'&&id)return <VocabularyReferencePage key={key} word={id}/>;
  if (section === 'questions') { if (!action && id === 'review') return <QuestionReviewPage key={key} />; if (!action && id === 'new') return <QuestionEditor key={key} />; if (id && action === 'edit') return <QuestionEditor key={key} id={id} />; if (id) return <QuestionDetail key={key} id={id} showAnswer={params.get('answer') === '1'} />; return <QuestionsPage key={key} initial={{...Object.fromEntries(['search', 'domainId', 'categoryId', 'frequency', 'collection', 'status'].map(name => [name, params.get(name) || ''])),...Object.fromEntries(['due','favorite','wrong'].map(name=>[name,['true','1'].includes(params.get(name)||'')])),tagIds:(params.get('tagIds')||'').split(',').filter(Boolean),tagMode:params.get('tagMode')==='any'?'any':'all'}} />; }
  if (section === 'analytics') return <AnalyticsPage key={key} initialTab={params.get('tab') || 'learning'} />;
  if (section === 'papers') { if (id === 'new') return <PaperEditor key={key} mode={action === 'ai' ? 'ai' : action === 'random' ? 'random' : 'manual'} />; if (id && action === 'questions') { let questionId = ''; try { questionId = decodeURIComponent(pathname.split('/')[3] || ''); } catch { return <Empty title={tr('题目链接格式不正确')} actions={<a href={`#/papers/${encodeURIComponent(id)}`}>{tr('返回题集')}</a>} />; } return questionId && pathname.split('/').length === 4 ? <PaperQuestionPage key={key} paperId={id} questionId={questionId} context={readPaperContentsContext(params)} /> : <Empty title={tr('请从题集中选择题目')} actions={<a href={`#/papers/${encodeURIComponent(id)}`}>{tr('返回题集')}</a>} />; } if (id && action === 'activity') return <DeletedSetActivityPage key={key} paperId={id} initialTab={params.get('tab') || 'history'} />; if (id && action === 'edit') return <PaperEditor key={key} id={id} />; if (id) return <PaperDetailPage key={key} id={id} initialTab={params.get('tab') || 'content'} initialContents={readPaperContentsContext(params)} />; return <PapersPage />; }
  if(section==='daily-plan'&&id)return <LearningPlanPage key={key} id={id}/>;
  if (section === 'focus-review' && id) return <FocusReviewPage key={key} id={id}/>;
  if (section === 'learning-reader') return <LearningQuestionPage key={key} params={params}/>;
  if (section === 'learning' && (id === 'wrong' || id === 'favorite' || id === 'due')) return <GlobalLearningPage key={key} kind={id} />;
  if (section === 'quick') return <QuickPracticePage key={key} initialTab={params.get('tab') || undefined} />;
  if (section === 'attempts' && id) return <AttemptPage key={key} id={id} />;
  if (section === 'documents') { if(id&&action==='source')return <DocumentSourcePage key={key} id={id}/>; if (id === 'new' && !action) return <DocumentEditor key={key} />; if (id && action === 'edit') return <DocumentEditor key={key} id={id} />; if (id) return <DocumentDetailPage key={key} id={id} />; return <DocumentsPage />; }
  if (section === 'taxonomy') return <TaxonomyPage />;
  if (section === 'settings') return <SettingsPage hash={hash} />;
  if (section === 'sharing') return <SharingPage key={key} initialTab={params.get('tab') || 'package'} />;
  return <Empty title={tr('还没有这个页面')} description={tr('从知识总览继续探索。')} actions={<a className="button primary" href="#/">{tr('返回总览')}</a>} />;
}
class ErrorBoundary extends React.Component<{ children: ReactNode }, { error: Error|null }> {
  state: {error:Error|null} = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() { const error=this.state.error;return error ? <div className="fatal-error"><ErrorNotice message={error.name==='PageLoadError'?error.message:tr('页面遇到异常：{0}', error.message)} /><button className="button" type="button" onClick={() => window.location.reload()}>{error.name==='PageLoadError'?tr('重新加载应用'):tr('重新加载')}</button></div> : this.props.children; }
}
function App() {
  const language = useLocale();
  const bootstrap = useResource<Bootstrap>('/api/bootstrap'); const hash = useHash(); const [mobile, setMobile] = useState(false); const [notification, setNotification] = useState<{ message: string; error?: boolean; task?: boolean } | null>(null);
  useEffect(()=>{if(bootstrap.data)setTasksEnabled(bootstrap.data.backgroundTasks===true);},[bootstrap.data?.backgroundTasks]);
  useEffect(()=>{const started=()=>setNotification({message:tr('已转入后台任务。可以离开本页，稍后从顶部通知查看结果。'),task:true});const finished=(event:Event)=>{const task=(event as CustomEvent<BackgroundTask>).detail;setNotification({message:tr('{0}：{1}', systemText(task.title), systemText(task.message)),error:task.status==='failed',task:true});bootstrap.refresh();};window.addEventListener('atlas-task-started',started);window.addEventListener('atlas-task-finished',finished);return()=>{window.removeEventListener('atlas-task-started',started);window.removeEventListener('atlas-task-finished',finished);};},[bootstrap.refresh]);
  useEffect(() => { if (bootstrap.data?.settings) applyTheme(bootstrap.data.settings.theme, { persist: true }); }, [bootstrap.data?.settings?.theme]);
  const savedLocale = bootstrap.data?.settings?.locale;
  const [localeReady, setLocaleReady] = useState(false);
  useEffect(() => {
    if (savedLocale) void applyLocale(savedLocale, true).catch(() => {
      setNotification({ message: tr('无法加载语言文件，请重新加载应用。'), error: true });
    }).finally(() => setLocaleReady(true));
  }, [savedLocale]);
  const section = hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'overview'; const current = nav.find(item => item.key === section || section === 'attempts' && item.key === 'papers' || section === 'quick' && item.key === 'papers' || ['learning','learning-reader','focus-review','daily-plan'].includes(section) && item.key === 'papers' || section === 'vocabulary' && item.key === 'questions' || ['question-feedback', 'content-quality'].includes(section) && item.key === 'questions');
  const routeKey = isSettingsNavigation(hash) ? 'settings' : hash;
  const pageLabel = section === 'tasks' ? tr('后台任务与通知') : section === 'help' ? tr('用户使用手册') : section==='daily-plan'?tr('每日学习计划'):section === 'focus-review' ? tr('专注复习') : section === 'learning-reader' ? tr('题集题目详情') : ['content-quality','question-feedback'].includes(section) ? tr('质量管理') : current?.label || (section === 'search' ? tr('统一搜索') : (section === 'data' || section === 'settings') ? tr('系统配置') : tr('认知星图'));
  const starting = (bootstrap.loading && !bootstrap.data) || (savedLocale && !localeReady && savedLocale !== language);
  // A portable app may start on a new port without a language hint. Show only
  // the product name until we know which language to use for the first frame.
  const awaitingLanguage = starting && (!startupLocale || (savedLocale && savedLocale !== language));
  useEffect(() => {
    setMobile(false);
    document.title = awaitingLanguage ? 'Noetic Atlas' : tr('{0} · 认知星图', pageLabel);
  }, [hash, language, pageLabel, awaitingLanguage]);
  useEffect(() => { if (!notification) return; const timer = setTimeout(() => setNotification(null), 5000); return () => clearTimeout(timer); }, [notification]);
  if (starting) return <ExamNavigationGuard>
    <div className="app-startup" aria-busy="true">
      <div className="brand-mark"><Command size={28} /></div>
      <h1>{awaitingLanguage ? 'Noetic Atlas' : tr('认知星图')}</h1>
      <Loading text={awaitingLanguage ? '' : tr('正在打开你的学习工作台…')} />
    </div>
  </ExamNavigationGuard>;
  if (!bootstrap.data) return <ExamNavigationGuard><div className="app-startup"><h1>{tr('认知星图')}</h1><ErrorNotice message={bootstrap.error || (isNativeApp() ? tr('无法打开本地学习数据') : tr('无法连接本地服务'))} retry={bootstrap.refresh} /><p className="muted">{isNativeApp() ? tr('请确认设备存储可用，然后重试。已有学习记录不会被自动清除。') : tr('请确认本地服务已启动。')}</p></div></ExamNavigationGuard>;
  return <ExamNavigationGuard><AppContext.Provider value={{ bootstrap: bootstrap.data, reload: bootstrap.refresh, toast: (message, error) => setNotification({ message, error }) }}><LanguageProvider onSave={settings=>bootstrap.setData(previous=>previous ? {...previous,settings} : previous)} onError={message=>setNotification({message,error:true})}><DailyPushProvider><PdfIndexRunner/><div className={`app-shell ${mobile ? 'menu-open' : ''}`}><a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>{tr('跳到主内容')}</a>{mobile && <button className="sidebar-scrim" aria-label={tr('关闭导航')} onClick={() => setMobile(false)} />}<aside className="sidebar"><a className="brand" href="#/" aria-label={tr('认知星图，返回知识总览')}><span className="brand-mark"><Command size={24} /></span><span><strong>{tr('认知星图')}</strong>{language==='zh-CN' && <small>NOETIC ATLAS</small>}</span></a><div className="workspace-label">{tr('个人学习空间')} <span>LOCAL</span></div><nav aria-label={tr('主导航')}>{nav.map(({ key, label, icon: Icon, path }) => <a key={key} href={path} className={current?.key === key ? 'active' : ''} aria-current={current?.key === key ? 'page' : undefined}><Icon size={19} /><span>{label}</span>{key === 'questions' && <small>{bootstrap.data!.stats.totalQuestions}</small>}</a>)}</nav><div className="sidebar-note"><span className="sidebar-note-icon"><BookOpen size={20} /></span><p>{tr('知识需要连接，')}<br />{tr('理解需要练习。')}</p><a className="button feature-entry" href="#/papers/new/random">{tr('开始新的练习')} <ArrowRight size={16} /></a></div><div className="sidebar-bottom"><a href="#/settings" className={section === 'data' || section === 'settings' ? 'active' : ''}><Settings2 size={18} />{tr('系统配置')}</a><div className="local-status"><span className="live-dot" /><span>{tr('本地工作台')}</span><small>v{appVersion}</small></div><div className="profile"><span>{tr('我')}</span><div><strong>{tr('我的学习空间')}</strong><small>{tr('循序渐进，日有所得')}</small></div></div></div></aside><div className="main-shell"><div className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobile(!mobile)} aria-label={mobile ? tr('关闭菜单') : tr('打开菜单')}>{mobile ? <X size={21} /> : <Menu size={21} />}</button><div className="breadcrumb"><span>{tr('个人学习空间')}</span><ChevronRight size={13} /><strong>{pageLabel}</strong></div><UnifiedSearchBar hash={hash} /><TaskNotificationButton/><a className="help-button" href="#/help" aria-label={tr('查看用户使用手册')}><CircleHelp size={19} /></a><LanguagePicker compact /></div><main id="main-content" tabIndex={-1} key={routeKey}><ErrorBoundary key={routeKey}><SearchReturnLink hash={hash} /><Suspense fallback={<Loading text={tr('正在加载页面功能…')} />}><Router hash={hash} /></Suspense></ErrorBoundary><footer className="page-footer"><span>{tr('认知星图 · 让每一次理解，都有所积累。')}</span><span>{tr('本地存储')} <span className="dot">·</span> {tr('数据归你')}</span></footer></main></div>{notification && <div className={`toast ${notification.error ? 'toast-error' : ''}`} role={notification.error ? 'alert' : 'status'}><span>{notification.message}</span>{notification.task&&<a href="#/tasks">{tr('查看任务')}</a>}<button className="icon-button" aria-label={tr('关闭提示')} onClick={() => setNotification(null)}><X size={16} /></button></div>}</div></DailyPushProvider></LanguageProvider></AppContext.Provider></ExamNavigationGuard>;
}
function mountApp() {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
}
const startupLocale = cachedLocale();
void applyLocale(startupLocale ?? DEFAULT_LOCALE).then(mountApp, mountApp);
