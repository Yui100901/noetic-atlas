import { tr } from '../../shared/i18n/locale';
/** Stable settings URLs are shared by navigation, validation and save guards. */
export const SETTINGS_SECTIONS = [
  {
    id: 'general',
    get label() {
      return tr('外观与通用');
    },
    get description() {
      return tr('语言、主题与自动保存');
    },
  },
  {
    id: 'practice',
    get label() {
      return tr('练习与计分');
    },
    get description() {
      return tr('组题分值与考试默认值');
    },
  },
  {
    id: 'review',
    get label() {
      return tr('复习与计划');
    },
    get description() {
      return tr('复习调度、每日推荐与学习目标');
    },
  },
  {
    id: 'retention',
    get label() {
      return tr('草稿与历史');
    },
    get description() {
      return tr('内容版本、草稿与作答保留');
    },
  },
  {
    id: 'assets',
    get label() {
      return tr('文件资源');
    },
    get description() {
      return tr('上传限制与已上传的文件');
    },
  },
  {
    id: 'ai',
    get label() {
      return tr('AI 辅助');
    },
    get description() {
      return tr('模型连接、凭据与请求参数');
    },
  },
  {
    id: 'backup',
    get label() {
      return tr('数据与迁移');
    },
    get description() {
      return tr('整体／领域SQLite迁移与日常维护');
    },
  },
] as const;

export type SettingsTab = (typeof SETTINGS_SECTIONS)[number]['id'];
export interface SettingsRoute {
  tab: SettingsTab;
  sub: string;
}
export const SETTINGS_SUBSECTIONS = {
  review: [
    {
      id: 'scheduler',
      get label() {
        return tr('复习调度');
      },
    },
    {
      id: 'daily',
      get label() {
        return tr('每日推荐与计划');
      },
    },
  ],
  retention: [
    {
      id: 'content',
      get label() {
        return tr('内容编辑与版本');
      },
    },
    {
      id: 'learning',
      get label() {
        return tr('学习草稿与作答');
      },
    },
  ],
  assets: [
    {
      id: 'uploads',
      get label() {
        return tr('上传限制');
      },
    },
    {
      id: 'files',
      get label() {
        return tr('文件管理');
      },
    },
  ],
  backup: [
    {
      id: 'migration',
      get label() {
        return tr('迁移');
      },
    },
    {
      id: 'health',
      get label() {
        return tr('数据健康');
      },
    },
    {
      id: 'cleanup',
      get label() {
        return tr('清理数据');
      },
    },
    {
      id: 'reset',
      get label() {
        return tr('重置学习进度');
      },
    },
  ],
} as const;

export function settingsSubsections(tab: SettingsTab): readonly { id: string; label: string }[] {
  return tab in SETTINGS_SUBSECTIONS
    ? SETTINGS_SUBSECTIONS[tab as keyof typeof SETTINGS_SUBSECTIONS]
    : [];
}

export function readSettingsRoute(hash: string): SettingsRoute {
  const [, query] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const requested = params.get('tab');
  const tab = SETTINGS_SECTIONS.some((item) => item.id === requested)
    ? (requested as SettingsTab)
    : 'general';
  const subsections = settingsSubsections(tab),
    sub = params.get('sub');
  return {
    tab,
    sub:
      subsections.find((item) => item.id === sub)?.id ||
      (tab === 'backup' ? 'migration' : subsections[0]?.id) ||
      '',
  };
}

export function settingsHref(tab: SettingsTab, sub?: string): string {
  const params = new URLSearchParams({ tab });
  if (sub) params.set('sub', sub);
  return `#/settings?${params}`;
}

/** Only real settings destinations may bypass unsaved-change confirmation. */
export function isSettingsNavigation(hash: string): boolean {
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  if (path !== 'settings') return false;
  const params = new URLSearchParams(query),
    tab = params.get('tab');
  if ([...params.keys()].some((key) => !['tab', 'sub'].includes(key))) return false;
  if (tab && !SETTINGS_SECTIONS.some((item) => item.id === tab)) return false;
  const route = readSettingsRoute(hash),
    sub = params.get('sub');
  return !sub || settingsSubsections(route.tab).some((item) => item.id === sub);
}

export function isSystemSettingsRoute({ tab, sub }: SettingsRoute): boolean {
  return (
    ['general', 'practice', 'review', 'retention'].includes(tab) ||
    (tab === 'assets' && sub === 'uploads')
  );
}
