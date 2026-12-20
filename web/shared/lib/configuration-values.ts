import { tr } from '../i18n/locale';
import { THEME_LABELS, typeLabels } from '../i18n/labels';
import { type Theme } from '../../../shared/models/settings';
import { type QuestionType } from '../../../shared/models/types';
export const configurationLabels: Record<string, string> = {
  get locale() { return tr('界面语言'); }, get theme() { return tr('外观主题'); },
  get maxDraftsPerPaper() { return tr('每卷草稿上限'); }, get maxQuickDrafts() { return tr('随机自测草稿上限'); }, get maxPaperDrafts() { return tr('组题草稿上限'); }, get maxDocumentDrafts() { return tr('资料编辑草稿上限'); }, get maxQuestionDrafts() { return tr('题目编辑草稿上限'); }, get maxQuestionRevisions() { return tr('题目修订版本上限'); },
  get examDurationMinutes() { return tr('默认考试时长（分钟）'); }, get maxHistoryPerPaper() { return tr('每卷历史上限'); }, get maxQuickHistory() { return tr('随机自测历史上限'); }, get maxQuestionHistory() { return tr('每题完整作答历史上限'); },
  get randomQuestionCount() { return tr('默认随机题量'); }, get scoringEnabledByDefault() { return tr('默认计分'); }, get randomTotalPoints() { return tr('默认总分'); },
  get objectivePercent() { return tr('客观题比例（%）'); }, get pointsByType() { return tr('题型分值'); }, get reviewIntervalsDays() { return tr('复习间隔（天）'); },
  get autosaveDebounceMs() { return tr('自动保存等待（毫秒）'); }, get maxDocumentMiB() { return tr('资料上限（MiB）'); }, get maxImageMiB() { return tr('图片上限（MiB）'); },
  get modelId() { return tr('主模型配置标识'); }, get fallbacks() { return tr('备用模型与降级顺序'); },
  get enabled() { return tr('启用AI'); }, get baseUrl() { return tr('AI接口地址'); }, get model() { return tr('模型'); }, get supportsImages() { return tr('模型支持图片'); }, get sendImages() { return tr('发送图片'); },
  get timeoutSeconds() { return tr('请求超时（秒）'); }, get maxTokens() { return tr('最大输出Token数'); },
};
export function displayConfigurationValue(value: unknown, key?: string): string {
  if (key === 'locale') return value === 'en' ? 'English' : '简体中文';
  if (key === 'theme' && typeof value === 'string' && Object.hasOwn(THEME_LABELS, value)) return THEME_LABELS[value as Theme];
  if (typeof value === 'boolean') return value ? tr('开启') : tr('关闭');
  if (value === '') return tr('未设置');
  if (key === 'fallbacks' && Array.isArray(value)) {
    return value.map((entry, index) =>
      tr('{0}. {1}（{2}）{3}，{4} 秒，{5} Token，{6}，标识 {7}', index + 1, entry.model || tr('未命名'), entry.enabled ? tr('启用') : tr('停用'), entry.baseUrl || tr('未设置地址'), entry.timeoutSeconds, entry.maxTokens, entry.supportsImages ? tr('支持图片') : tr('仅文本'), entry.modelId)
    ).join(tr('；')) || tr('无');
  }
  if (Array.isArray(value)) return value.map(item => displayConfigurationValue(item)).join(tr('、'));
  if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => `${typeLabels[key as QuestionType] || key} ${displayConfigurationValue(item)}`).join(tr('；'));
  return String(value ?? tr('无'));
}
