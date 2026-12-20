import type { QualityIssue, QualityRule } from '../../../shared/models/content-quality';
import { locale, systemText, taskDiagnostic, tr } from './locale';
import { truthValueLabel } from '../../../shared/i18n/study';

/** The scanner attaches the line to the message, and the evidence header
 * already has that line. Show it exactly once in both views. */
export function rubricDiagnostic(text: string, headerLine?: string) {
  if (locale() !== 'en') return text;
  const suffix = /（第(\d+)行）$/.exec(text);
  if (!suffix) return systemText(text);
  const description = systemText(text.slice(0, suffix.index));
  return description + (suffix[1] === headerLine ? '' : tr('（第{0}行）', suffix[1]));
}

export function qualityMessage(issue: Pick<QualityIssue, 'rule' | 'message'>) {
  return issue.rule === 'user_feedback' ? systemText(issue.message) : taskDiagnostic(issue.message);
}

/** The AI review is a snapshot. Do not substitute the latest question text
 * after the source has changed. The scanner separates fields with newlines. */
const contextTemplate = '系统质量复核上下文（非用户反馈）\n{0}\n证据：{1}\n建议：{2}';
export function qualityContext(rule: QualityRule, text: string) {
  if (locale() !== 'en') return text;
  const fields =
    /^系统质量复核上下文（非用户反馈）\n([^\n]*)\n证据：([\s\S]*)\n建议：([\s\S]*)$/u.exec(text);
  if (!fields) return systemText(text);
  return tr(
    contextTemplate,
    qualityMessage({ rule, message: fields[1] }),
    qualityEvidence({ rule, evidence: fields[2] }),
    qualitySuggestion(fields[3]),
  );
}

export function qualitySuggestion(suggestion: string) {
  return suggestion.split('\n').map(systemText).join('\n');
}

/** Only translate the scanner's own headers. The remainder can be a verbatim
 * answer, code sample, formula, link, vocabulary record or user feedback. */
export function qualityEvidence({ rule, evidence }: Pick<QualityIssue, 'rule' | 'evidence'>) {
  if (locale() !== 'en' || !evidence) return evidence;
  switch (rule) {
    case 'rubric_format':
      return evidence.replace(
        /(^|\n\n)gradingRequirements(?: 第(\d+)行)?（([\w-]+)）：([^\n]*)/g,
        (_, gap: string, line: string | undefined, code: string, text: string) => {
          const location = line ? tr('第{0}行', line) : tr('判题要求');
          return gap + tr('{0}：{1}', location + ' (' + code + ')', rubricDiagnostic(text, line));
        },
      );
    case 'math_syntax':
      return evidence.replace(
        /(^|\n\n)(题干|参考答案|解析|判题要求 gradingRequirements|选项 [A-Z]+)（第(\d+)行，位置 (\d+)）：([^\n]*)/g,
        (_, gap: string, field: string, line: string, position: string, text: string) => {
          const label = field.startsWith('选项 ')
            ? tr('选项 ') + field.slice(3)
            : systemText(field);
          return gap + tr('{0}（第{1}行，位置 {2}）：{3}', label, line, position, systemText(text));
        },
      );
    case 'structure':
      return evidence
        .split('\n')
        .map((entry) => {
          const pair = /^(题目|[\w.[\]-]+)：(.*)$/.exec(entry);
          return pair
            ? tr('{0}：{1}', systemText(pair[1]), systemText(pair[2]))
            : systemText(entry);
        })
        .join('\n');
    case 'template_placeholder':
      return evidence.replace(/^位置 (\d+)：/gm, (_, index: string) =>
        tr('位置 {0}：{1}', index, ''),
      );
    case 'duplicate_options':
      return evidence.replace(
        /^选项 ([A-Z]+) 与 ([A-Z]+)：/gm,
        (_, first: string, second: string) => tr('选项 {0} 与 {1}：{2}', first, second, ''),
      );
    case 'empty_stem':
      return systemText(evidence);
    case 'answer_explanation_conflict': {
      const values = /^答案文字：([\s\S]*)；保存判定：(true|false)$/.exec(evidence);
      if (values)
        return tr('答案文字：{0}；保存判定：{1}', values[1], truthValueLabel(values[2], 'en'));
      return systemText(evidence);
    }
    default:
      return evidence;
  }
}
