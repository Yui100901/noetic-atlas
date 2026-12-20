import type { Locale } from '../models/settings.js';
import { formatMessage } from './format.js';

/** Use the same wording when creating a plan and when opening an older plan
 * after changing languages. Goal and question names are always arguments. */
export const planMessages = {
  '所选范围暂无新题或已到期复习题，尚未到期的题目保留原计划。':
    'There are no new or due questions in this selection. Upcoming reviews stay on schedule.',
  '所选范围没有可用的已发布题目。': 'No published questions are available in this selection.',
  '可用题目{0}、每次500个作答项或10000分上限限制，本次比目标少{1}分。':
    'The plan is {1} {1?point:points} short. There were too few eligible questions{0}, or the plan reached the limit of 500 responses or 10,000 points.',
  '（新题与到期复习）': ' (new or due)',
  '{0}复习题不足，已将{1}分目标补给新题。':
    'There were too few {0}reviews. {1} {1?point was:points were} reassigned to new questions.',
  到期: 'due ',
  '复习任务积压，将{0}分新题额度用于到期复习。':
    'To catch up on overdue reviews, {0} {0?point was:points were} moved from new questions to reviews.',
  '每日推题：复习{0}分，新题{1}分；按生成时的系统默认题型分值计分。{2}':
    'Daily recommendations include {0} {0?point:points} for review and {1} for new questions. Scores use the defaults in effect when this set was created. {2}',
  '{0} · 小题{1}': '{0} · Part {1}',
  看描述或释义回忆名称: 'Recall the term from its definition or description',
  '按分钟预算选择任务，优先到期复习；预计时间来自已计时单题的中位数或题型默认估时，不代表实际耗时。':
    'Due reviews come first within your time budget. Estimates use your median time per question or the default for each question type. Actual times may vary.',
  '复习不足，{0}分补给新题。':
    'There were too few questions to review. {0} {0?point was:points were} reassigned to new questions.',
  '复习积压，{0}分新题额度用于复习。':
    'To catch up on reviews, {0} {0?point was:points were} moved from new questions to reviews.',
  '部分目标题量不足，本目标补充{0}分。':
    'Other goals had too few questions. This goal received {0} extra {0?point:points}.',
  '范围内新题或到期任务不足，也可能与其他目标重叠或达到题集容量限制；保留实际缺口。':
    'The plan fell short of its target. There may be too few new or due questions, some may overlap with other goals, or the set may be full.',
  '学习目标：{0}。具体小题与词卡方向请从每日学习计划进入；题集保留完整材料。{1}':
    'Goal: {0}. This set keeps the full passage or shared material. Open the daily plan to practice individual parts or a specific card direction. {1}',
} as const;

export function planText(locale: Locale) {
  return (key: keyof typeof planMessages, ...values: unknown[]) =>
    formatMessage(locale === 'en' ? planMessages[key] : key, values);
}
