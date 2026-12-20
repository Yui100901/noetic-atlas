import { locale, systemText, tr } from './locale';
import { dailySetTitle, dayPlanTitle } from '../../../shared/i18n/study';

/** Older generated descriptions may contain several independent scheduler
 * messages. Only split the reason field, never notes or a user's goal name. */
export function planReason(reason: string) {
  if (locale() !== 'en' || !reason.includes('。')) return reason;
  return reason
    .split(/(?<=。)/)
    .map((part) => systemText(part))
    .join(' ')
    .trim();
}

export function planTitle(day: { dateKey: string; title: string }) {
  return day.title === dayPlanTitle(day.dateKey, 'zh-CN') ||
    day.title === dayPlanTitle(day.dateKey, 'en')
    ? dayPlanTitle(day.dateKey, locale())
    : day.title;
}

export function studySetTitle<T extends { id: string; title: string }>(set: T) {
  if (!/^daily-(?:paper|goal)-/.test(set.id)) return set.title;
  const match = /^(\d{4}-\d{2}-\d{2}) (?:每日推荐|Daily recommendations)(?: · (.+))?$/.exec(
    set.title,
  );
  return match ? dailySetTitle(match[1], locale(), match[2]) : set.title;
}

export function studySetDescription(set: { id: string; description: string }) {
  const { id, description } = set;
  if (!description || locale() !== 'en' || !/^daily-(?:paper|goal)-/.test(id)) return description;
  const marker = '。具体小题与词卡方向请从每日学习计划进入；题集保留完整材料。';
  if (description.startsWith('学习目标：') && description.includes(marker)) {
    const index = description.indexOf(marker);
    return tr(
      '学习目标：{0}。具体小题与词卡方向请从每日学习计划进入；题集保留完整材料。{1}',
      description.slice('学习目标：'.length, index),
      planReason(description.slice(index + marker.length)),
    );
  }
  if (description.startsWith('每日推题：')) {
    const index = description.indexOf('。');
    if (index >= 0)
      return (
        systemText(description.slice(0, index + 1)) + planReason(description.slice(index + 1))
      ).trimEnd();
  }
  return description;
}
