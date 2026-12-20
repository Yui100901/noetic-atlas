import aiService from './en/ai-service.json';
import ai from './en/ai.json';
import analytics from './en/analytics.json';
import app from './en/app.json';
import common from './en/common.json';
import contentQuality from './en/content-quality.json';
import dailyPush from './en/daily-push.json';
import exportMessages from './en/export.json';
import help from './en/help.json';
import lib from './en/lib.json';
import library from './en/library.json';
import math from './en/math.json';
import media from './en/media.json';
import native from './en/native.json';
import packages from './en/packages.json';
import papers from './en/papers.json';
import practice from './en/practice.json';
import qualityFeedback from './en/quality-feedback.json';
import questions from './en/questions.json';
import reviewScheduler from './en/review-scheduler.json';
import search from './en/search.json';
import service from './en/service.json';
import settings from './en/settings.json';
import sharing from './en/sharing.json';
import studyService from './en/study-service.json';
import tasks from './en/tasks.json';
import taxonomy from './en/taxonomy.json';
import theme from './en/theme.json';
import ui from './en/ui.json';

import { planMessages } from '../../../shared/i18n/plans';
import { englishDocumentKinds } from '../../../shared/i18n/library';
import { noticeLabels } from '../../../shared/i18n/notice-labels';
import { aiWarnings } from '../../../shared/i18n/ai-warnings';
import { compileSystemMessages } from '../../../shared/i18n/system-templates';

export const renderSystemTemplate = compileSystemMessages({
  ...service,
  ...studyService,
  ...planMessages,
  ...aiService,
  ...aiWarnings,
  ...packages,
  ...native,
});

export default {
  ...englishDocumentKinds,
  ...noticeLabels,
  ...aiService,
  ...aiWarnings,
  ...ai,
  ...analytics,
  ...app,
  ...common,
  ...contentQuality,
  ...dailyPush,
  ...exportMessages,
  ...help,
  ...lib,
  ...library,
  ...math,
  ...media,
  ...native,
  ...packages,
  ...papers,
  ...practice,
  ...qualityFeedback,
  ...questions,
  ...reviewScheduler,
  ...search,
  ...service,
  ...settings,
  ...sharing,
  ...studyService,
  ...planMessages,
  ...tasks,
  ...taxonomy,
  ...theme,
  ...ui,
};
