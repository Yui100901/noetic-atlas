import type { Locale } from '../models/settings.js';
import type { ReviewDirection } from '../models/adaptive-review.js';

/** Answer options describe the truth of a statement. A grade describes
 * whether the selected option matches the key, even when the key is false. */
export function truthValueLabel(value: string, language: Locale) {
  if (value === 'true') return language === 'en' ? 'True' : '正确';
  if (value === 'false') return language === 'en' ? 'False' : '错误';
  return value;
}

/** Choice keys are user-defined and may themselves be the strings 'true' or 'false'. */
export function answerKeyText(
  type: string | undefined,
  keys: readonly string[],
  language: Locale,
  compact = false,
) {
  const values =
    type === 'true_false'
      ? keys.map((key) => {
          if (compact && language === 'zh-CN')
            return key === 'true' ? '对' : key === 'false' ? '错' : key;
          return truthValueLabel(key, language);
        })
      : keys;
  return values.join(language === 'en' ? ', ' : '、');
}

/** Only these built-in estimates can be localized. Teacher notes and imported
 * citations must retain their exact wording, including in the editor. */
export const defaultFrequencyBasis = {
  'zh-CN': '经验估计，非统计频率',
  en: 'Estimated, not a measured frequency',
} as const;

export function customFrequencyBasis(value?: string) {
  return !value || value === defaultFrequencyBasis['zh-CN'] || value === defaultFrequencyBasis.en
    ? ''
    : value;
}

/** Canonical card prompts are part of the snapshot integrity check. Translate
 * only the boilerplate on a display copy. Never expose hidden answer fields. */
export function presentCard<
  T extends {
    title: string;
    stemMarkdown: string;
    answerMarkdown?: string;
    blanks?: { id: string; label: string }[];
  },
>(question: T, direction: ReviewDirection | undefined, locale: Locale): T {
  if (locale !== 'en' || !direction) return question;
  const stem = question.stemMarkdown;
  if (
    direction === 'word_to_meaning' &&
    stem === `请解释以下概念的含义。\n\n**${question.title}**`
  ) {
    return { ...question, stemMarkdown: `Explain this concept.\n\n**${question.title}**` };
  }
  if (direction !== 'meaning_to_word') return question;
  const concept = question.title === '看描述想概念';
  if (!concept && question.title !== '看释义想单词') return question;
  const prefix = concept
    ? '根据以下独立描述回忆对应概念。\n\n'
    : '根据以下独立释义回忆原词卡中的词语。\n\n';
  const suffix = concept
    ? '\n\n请填写概念名称；答案按本卡所列主词与别称核对。'
    : '\n\n请填写词语。核对采用本卡收录的词形，其他同义表达可在解析中自行辨析。';
  if (!stem.startsWith(prefix) || !stem.endsWith(suffix)) return question;
  const clue = stem.slice(prefix.length, -suffix.length);
  const title = concept ? 'Name the concept' : 'Recall the word';
  const instruction = concept
    ? 'Enter the concept name. The primary term and its listed aliases are accepted.'
    : 'Enter the word. Grading uses the forms listed on this card. Compare other synonyms in the explanation.';
  return {
    ...question,
    title,
    stemMarkdown: `${title} from the definition below.\n\n${clue}\n\n${instruction}`,
    ...(question.blanks
      ? {
          blanks: question.blanks.map((blank) => ({
            ...blank,
            label: concept ? 'Concept name' : 'Word',
          })),
        }
      : {}),
    ...(question.answerMarkdown
      ? {
          answerMarkdown: question.answerMarkdown.replace(
            concept ? /^\*\*目标概念\*\*：/ : /^\*\*目标词语\*\*：/,
            concept ? '**Target concept**: ' : '**Target word**: ',
          ),
        }
      : {}),
  };
}

export function dailySetTitle(date: string, locale: Locale, goal?: string) {
  const label = locale === 'en' ? 'Daily recommendations' : '每日推荐';
  return `${date} ${label}${goal ? ' · ' + goal : ''}`.slice(0, 300);
}

export function dayPlanTitle(date: string, locale: Locale) {
  return `${date} ${locale === 'en' ? 'Daily study plan' : '每日学习计划'}`;
}
