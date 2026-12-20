import type { Locale } from '../../../shared/models/settings.js';
import {
  AI_GRADE_VERDICT_LABELS,
  type AiExplanation,
  type AiGradeResult,
  type AiRun,
} from '../../../shared/ai/ai.js';
import { aiWarnings } from '../../../shared/i18n/ai-warnings.js';
import { publicationText } from '../../../shared/i18n/publications.js';
import { compileSystemMessages } from '../../../shared/i18n/system-templates.js';

const renderWarning = compileSystemMessages(aiWarnings);
const bullets = (items: string[]) => items.map((value) => '- ' + value).join('\n');

/** Only localize the wrapper at the time of writing. Notes, criteria and model
 * output remain literal even if the interface language changes afterwards. */
export function renderAiNote(
  run: AiRun<AiExplanation | AiGradeResult>,
  itemId: string,
  locale: Locale,
) {
  const t = publicationText(locale);
  let text: string;
  if (run.kind === 'explain') {
    const explanation = run.result as AiExplanation;
    text = [
      explanation.explanationMarkdown,
      explanation.followUpsMarkdown && t('### 追问说明\n{0}', explanation.followUpsMarkdown),
      explanation.pitfallsMarkdown && t('### 误区说明\n{0}', explanation.pitfallsMarkdown),
    ]
      .filter(Boolean)
      .join('\n\n');
  } else {
    const result = run.result as AiGradeResult;
    const grade = result.items.find((item) => item.questionId === itemId)!;
    const verdict = grade.requiresRegrade
      ? t('未判定（旧记录需重新判题）')
      : t(AI_GRADE_VERDICT_LABELS[grade.verdict]);
    const score =
      grade.maxPoints != null
        ? t('建议得分：{0} / {1}。', grade.score, grade.maxPoints)
        : t('本次不计分。');
    text = [
      t('建议判定：{0}。{1}{2}', verdict, score, grade.comment),
      grade.gradingRequirements && t('本题判题要求：\n{0}', grade.gradingRequirements),
      result.gradingRequirements && t('本次全卷补充要求：\n{0}', result.gradingRequirements),
      grade.strengths.length && t('优点：\n{0}', bullets(grade.strengths)),
      grade.improvements.length && t('改进建议：\n{0}', bullets(grade.improvements)),
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  const heading = run.kind === 'grade' ? t('AI 作答评价') : t('AI 辅助解析');
  const warnings = run.warnings.map((value) =>
    locale === 'en'
      ? Object.hasOwn(aiWarnings, value)
        ? t(value)
        : renderWarning(value, t)
      : value,
  );
  return (
    '## ' +
    heading +
    ' · ' +
    run.createdAt.slice(0, 10) +
    '\n\n' +
    text +
    (warnings.length ? t('\n\n提示：{0}', warnings.join(t('；'))) : '')
  );
}
