import { labels, locale } from './locale';
import { answerKeyText, truthValueLabel } from '../../../shared/i18n/study';
import * as questions from '../../../shared/models/types';
import * as ai from '../../../shared/ai/ai';
import * as quality from '../../../shared/models/content-quality';
import * as attempts from '../../../shared/practice/attempt-timing';
import * as feedback from '../../../shared/models/question-feedback';
import * as reviews from '../../../shared/models/adaptive-review';
import * as maintenance from '../../../shared/models/maintenance';
import * as exportsModel from '../../../shared/models/export-types';
import * as settings from '../../../shared/models/settings';

export function formattedAnswerKeys(
  type: string | undefined,
  keys: readonly string[],
  compact = false,
) {
  return answerKeyText(type, keys, locale(), compact);
}

export function truthLabel(value: string) {
  return truthValueLabel(value, locale());
}

// The same Chinese word describes an action (Close) and a toggle state (Off).
export const actionLabels = labels({ close: '关闭' }, 'action');
export const typeLabels = labels(questions.typeLabels);
export const AI_GRADE_VERDICT_LABELS = labels(ai.AI_GRADE_VERDICT_LABELS);
export const QUALITY_RULE_LABELS = labels(quality.QUALITY_RULE_LABELS);
export const QUALITY_SEVERITY_LABELS = labels(quality.QUALITY_SEVERITY_LABELS);
export const QUALITY_STATUS_LABELS = labels(quality.QUALITY_STATUS_LABELS);
export const answerStateLabels = labels(attempts.answerStateLabels);
export const QUESTION_FEEDBACK_KIND_LABELS = labels(feedback.QUESTION_FEEDBACK_KIND_LABELS);
export const QUESTION_FEEDBACK_STATUS_LABELS = labels(feedback.QUESTION_FEEDBACK_STATUS_LABELS);
export const QUESTION_FEEDBACK_VERDICT_LABELS = labels(feedback.QUESTION_FEEDBACK_VERDICT_LABELS);
export const REVIEW_RATING_LABELS = labels(reviews.REVIEW_RATING_LABELS);
export const CLEANUP_LABELS = labels(maintenance.CLEANUP_LABELS);
export const exportModeLabels = labels(exportsModel.exportModeLabels);
export const THEME_LABELS = labels(settings.THEME_LABELS);
