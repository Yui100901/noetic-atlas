import { tr } from '../../shared/i18n/locale';
import type { Question, QuestionInput } from '../../../shared/models/types';
import { typeLabels } from '../../shared/i18n/labels';
import { questionEditorValue } from './question-editor-state';

/** Draft identity belongs to its context, never to user-editable form content. */
export function questionDraftForm(form: QuestionInput): Omit<QuestionInput, 'id'> {
  const { id: _id, ...value } = questionEditorValue(form as Question);
  return structuredClone(value);
}

export const questionDraftSignature = (form: QuestionInput, sources: string, reason: string) => {
  const { id: _id, ...value } = questionEditorValue(form as Question);
  return JSON.stringify([value, sources, reason]);
};

/** Restore authoring content wholesale, so absent optional card/part fields
 * disappear; publication state and identity always come from the current item. */
export function questionRevisionForm(
  content: Omit<QuestionInput, 'id' | 'status'>,
  current: QuestionInput,
): QuestionInput {
  return {
    ...structuredClone(content),
    ...(current.id ? { id: current.id } : {}),
    status: current.status,
  };
}

const labels: Record<string, string> = {
  get title() {
    return tr('标题');
  },
  get type() {
    return tr('题型');
  },
  get stemMarkdown() {
    return tr('题干');
  },
  get answerMarkdown() {
    return tr('参考答案');
  },
  get explanationMarkdown() {
    return tr('解析');
  },
  get gradingRequirements() {
    return tr('判题要求');
  },
  get mathEnabled() {
    return tr('公式排版');
  },
  get options() {
    return tr('选项');
  },
  get correctAnswers() {
    return tr('客观答案');
  },
  get blanks() {
    return tr('填空答案');
  },
  get parts() {
    return tr('组合小题');
  },
  get vocabulary() {
    return tr('词汇卡');
  },
  get concept() {
    return tr('概念卡');
  },
  get categoryIds() {
    return tr('分类');
  },
  get tagIds() {
    return tr('标签');
  },
  get sourceRefs() {
    return tr('参考来源');
  },
  get sourceDocument() {
    return tr('原始资料');
  },
  get sourceAnchor() {
    return tr('来源位置');
  },
  get documentLinks() {
    return tr('原文关联');
  },
  get collection() {
    return tr('内容属性');
  },
  get difficulty() {
    return tr('难度');
  },
  get depth() {
    return tr('深度');
  },
  get frequency() {
    return tr('常见度');
  },
  get frequencyScope() {
    return tr('常见度范围');
  },
  get frequencyBasis() {
    return tr('常见度依据');
  },
};
export const questionRevisionFieldLabel = (field: string) => labels[field] || field;
const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, item]) => [key, canonical(item)]),
        )
      : value;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export function questionContentDifferences(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Array<{ field: string; before: unknown; after: unknown }> {
  const excluded = new Set([
    'id',
    'status',
    'createdAt',
    'updatedAt',
    'study',
    'partStudies',
    'feedbackSummary',
  ]);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((field) => !excluded.has(field) && !same(before[field], after[field]))
    .map((field) => ({ field, before: before[field], after: after[field] }));
}

export function questionRevisionFieldText(field: string, value: unknown): string {
  if (value === undefined || value === null) return tr('未设置');
  if (field === 'type') return typeLabels[value as Question['type']] || String(value);
  if (field === 'mathEnabled') return value ? tr('开启') : tr('关闭');
  if (field === 'collection') return value === 'personal' ? tr('个人专项') : tr('通用知识');
  if (field === 'options' && Array.isArray(value))
    return value.map((item) => `${item.key}. ${item.text}`).join('\n') || tr('无');
  if (field === 'sourceRefs' && Array.isArray(value))
    return value.map((item) => `${item.label} | ${item.url}`).join('\n') || tr('无');
  return typeof value === 'string' ? value || tr('空内容') : JSON.stringify(value, null, 2);
}

/** A linear prefix/suffix comparison avoids quadratic diff work for long
 * Markdown. The complete source remains available with an explicit expansion. */
export function questionDiffExcerpt(before: string, after: string) {
  const left = before.split('\n'),
    right = after.split('\n');
  let start = 0,
    end = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start++;
  while (
    end < left.length - start &&
    end < right.length - start &&
    left[left.length - 1 - end] === right[right.length - 1 - end]
  )
    end++;
  const from = Math.max(0, start - 2);
  const snippet = (lines: string[]) => {
    const to = Math.min(lines.length, lines.length - end + 2);
    const output = [
      ...(from ? [tr('…省略前{0}行…', from)] : []),
      ...lines.slice(from, Math.min(to, from + 80)),
      ...(to > from + 80 ? [tr('…中间内容较长，请展开完整内容…')] : []),
      ...(to < lines.length ? [tr('…省略后{0}行…', lines.length - to)] : []),
    ].join('\n');
    return output.slice(0, 12000) + (output.length > 12000 ? tr('\n…请展开完整内容…') : '');
  };
  return { before: snippet(left), after: snippet(right) };
}
