import { detachPaperFilter, detachDraftFilters } from '../practice/paper-filter-references.js';
import { validateStoredRubrics } from '../practice/grading-requirements.js';
import {migrateFeedbackQualityIssues} from '../content-quality/feedback-links.js';
import {retireMissingSourceIssues,retireMissingExplanationIssues} from '../content-quality/maintenance.js';
import {qualityScanSchema,qualityIssueSchema} from '../content-quality/schema.js';
import {normalizeQuestionBlankStems} from '../../../shared/questions/blank-markers.js';
import { z } from 'zod';
import type { Category, Question } from '../../../shared/models/types.js';
import { Store, makeId, now, tables, type Table } from '../../core/store.js';
import { categorySchema, domainSchema, tagSchema, questionSchema, snapshotQuestionSchema, questionBankSchema, documentSchema, filtersSchema, answersSchema, storedScoringSchema, id, parse, fail, moneySchema, gradingRequirementsSchema, questionGradingRequirementsSchema } from '../../core/validation.js';
import { QUICK_PAPER_ID, validateAttemptSnapshot, type StoredAttempt, type StoredPaper } from '../practice/service.js';
import { normalizeScoring } from '../practice/scoring.js';
import { validatePaperAnswers } from '../questions/structure.js';
import { DEFAULT_SETTINGS } from '../../../shared/models/settings.js';
import { settingsSchema, getSettings } from '../settings/service.js';
import { assetRecordSchema, validateAssetRecord } from '../assets/schema.js';
import { collectAssetReferences, validateAllAssetReferences } from '../assets/service.js';
import { questionDraftSchema, questionRevisionSchema, validateQuestionDraft, validateQuestionRevision } from '../questions/maintenance-schema.js';
import { paperDraftSchema, validatePaperDraft } from '../practice/paper-drafts.js';
import type { PaperDraftState } from '../../../shared/practice/paper-drafts.js';
import { cleanLearningEnvelope } from '../../../shared/questions/learning-records.js';
import { studyPartKey } from '../../../shared/questions/study-state.js';
import { learningResultSchema, validateLearningResult, migrateLearningResults } from '../practice/learning-results.js';
import { validateConceptPaperSnapshot } from '../practice/concept-practice.js';
import { validateVocabularyPaperSnapshot } from '../practice/vocabulary-practice.js';
import { questionHistorySchema,validateQuestionHistory,migrateQuestionHistory } from '../questions/history-store.js';
import { dailyPushRecordSchema, validateDailyPushConfiguration } from '../daily-push/schema.js';
import { documentDraftSchema, validateDocumentDraftState } from '../library/document-draft-schema.js';
import { directionSchema, ratingSchema, reviewCardSchema, reviewEventSchema } from '../review-scheduler/schema.js';
import { mirrorReviewStudy, validateReviewImport } from '../review-scheduler/service.js';
import { questionFeedbackSchema } from '../quality-feedback/schema.js';
import { practiceTimingStateSchema } from '../practice/practice-timing.js';
import { aiWorkspaceDraftSchema } from '../ai/workspace-draft-schema.js';

import { learningDaySchema,learningTaskResultSchema,validatePlanResult,validateLearningDayMerge } from '../learning-plans/schema.js';
import { focusSessionSchema } from '../focus-review/schema.js';
import { documentVersionSchema } from '../library/source-schema.js';
import { validateStoredDocumentVersion,validateDocumentCitations } from '../library/sources.js';
import { validateFocusSession } from '../focus-review/service.js';

const datetime = z.string().datetime({ offset: true });
const snapshotQuestion = snapshotQuestionSchema.refine(q => Boolean(q.id), '快照题目必须有题号');
const paperSchema = z.object({
  id, title: z.string().min(1).max(300), description: z.string().max(500000).default(''), gradingRequirements: gradingRequirementsSchema.optional(), questionGradingRequirements:questionGradingRequirementsSchema.optional(), inheritedGradingRequirements:questionGradingRequirementsSchema.optional(), mode: z.enum(['manual', 'random']), practiceKind: z.enum(['standard','vocabulary','concept']).optional(), legacyBankId: id.optional(), questionIds: z.array(id).max(50000).refine(a => new Set(a).size === a.length, '题集题号不能重复'), filters: filtersSchema.nullable().default(null),
  archived: z.boolean().default(false), version: z.number().int().min(1).default(1), createdAt: datetime.optional(), updatedAt: datetime.optional(), snapshot: z.array(snapshotQuestion).max(50000).optional(), scoring: storedScoringSchema.optional(),
  organization: z.enum(['domain', 'other']).default('other'), domainId: id.nullable().default(null),
});
const attemptSchema = z.object({
  id, paperId: id, paperTitle: z.string().max(300), gradingRequirements: gradingRequirementsSchema.optional(), paperVersion: z.number().int().min(1), source: z.enum(['paper','quick']).default('paper'), updatedAt: datetime.optional(), referenceViewedAt: datetime.nullable().optional(), status: z.enum(['in_progress', 'submitted']), questions: z.array(snapshotQuestion).min(1).max(500), answers: answersSchema,
  objectiveScore: moneySchema, objectiveMax: moneySchema, subjectiveScore: moneySchema, subjectiveMax: moneySchema, startedAt: datetime, submittedAt: datetime.nullable(), scoring: storedScoringSchema.optional(),
  learningDayId:id.optional(),learningGoalId:id.optional(),
  practiceKind: z.enum(['standard','vocabulary','concept']).optional(), vocabularyDirection: z.enum(['word_to_meaning','meaning_to_word']).optional(),
  focusSessionId: id.optional(),
  practiceMode: z.enum(['practice','exam']).optional(), durationMinutes: z.number().int().min(1).max(1440).nullable().optional(), deadlineAt: datetime.nullable().optional(), elapsedSeconds: z.number().int().nonnegative().optional(), autoSubmitted: z.boolean().optional(), practiceTiming: practiceTimingStateSchema.optional(),
});
const studySchema = z.object({ notesMathEnabled: z.boolean().optional(), questionId: id, favorite: z.boolean(), mastery: z.number().int().min(0).max(3).nullable(), notes: z.string().max(500000), nextReviewAt: datetime.nullable(), lastReviewedAt: datetime.nullable(), wrongCount: z.number().int().nonnegative() });
const partStudySchema = studySchema.extend({ partId: id, favorite: z.literal(false).default(false) });
const reviewSchema = z.object({ id: id.optional(), questionId: id, partId: id.optional(), mastery: z.number().int().min(0).max(3), reviewedAt: datetime, source: z.string().max(100).default('manual'), attemptId: id.optional(), rating: ratingSchema.optional(), schedulerEventId: z.string().min(1).max(1600).optional(), direction: directionSchema.optional(), learningDayId: id.optional() });
const envelopeSchema = z.object({
  schemaVersion: z.literal(1), generatedAt: z.string().optional(), exportedAt: z.string().optional(),
  domains: z.array(domainSchema.extend({ id })), categories: z.array(categorySchema.extend({ id })), tags: z.array(tagSchema.extend({ id })), questions: z.array(questionSchema), documents: z.array(documentSchema.extend({ _archived: z.boolean().optional() })), papers: z.array(paperSchema),
  study: z.array(studySchema).default([]), studyParts: z.array(partStudySchema).default([]), learningResults: z.array(learningResultSchema).default([]), reviews: z.array(reviewSchema).default([]), attempts: z.array(attemptSchema).default([]),
  focusSessions: z.array(focusSessionSchema).default([]),
  documentVersions: z.array(documentVersionSchema).default([]),
  learningDays:z.array(learningDaySchema).default([]),learningTaskResults:z.array(learningTaskResultSchema).default([]),
  questionBanks: z.array(questionBankSchema.safeExtend({ id })).max(0, '题库集合格式已移除，请使用题集格式').default([]),
  settings: z.array(settingsSchema).max(1).default([]), assets: z.array(assetRecordSchema).default([]),
  paperDrafts: z.array(paperDraftSchema).default([]),
  documentDrafts: z.array(documentDraftSchema).default([]),
  questionDrafts: z.array(questionDraftSchema).default([]),
  questionRevisions: z.array(questionRevisionSchema).default([]),
  aiWorkspaceDrafts: z.array(aiWorkspaceDraftSchema).default([]),
  questionHistory:z.array(questionHistorySchema).default([]),
  dailyPushes:z.array(dailyPushRecordSchema).default([]),
  reviewCards: z.array(reviewCardSchema).default([]), reviewEvents: z.array(reviewEventSchema).default([]),
  questionFeedback: z.array(questionFeedbackSchema).default([]),
  qualityScans: z.array(qualityScanSchema).default([]), qualityIssues: z.array(qualityIssueSchema).default([]),
});
export const migrationDataKey = (table: Table) => table === 'document_versions' ? 'documentVersions' : table==='learning_days'?'learningDays':table==='learning_task_results'?'learningTaskResults': table === 'focus_sessions' ? 'focusSessions' : table === 'question_banks' ? 'questionBanks' : table === 'paper_drafts' ? 'paperDrafts' : table === 'document_drafts' ? 'documentDrafts' : table === 'question_drafts' ? 'questionDrafts' : table === 'question_revisions' ? 'questionRevisions' : table === 'ai_workspace_drafts' ? 'aiWorkspaceDrafts' : table === 'study_parts' ? 'studyParts' : table === 'learning_results' ? 'learningResults' : table==='question_history'?'questionHistory':table==='daily_pushes'?'dailyPushes':table==='review_cards'?'reviewCards':table==='review_events'?'reviewEvents':table==='question_feedback'?'questionFeedback':table==='quality_scans'?'qualityScans':table==='quality_issues'?'qualityIssues':table;
const dataKey = migrationDataKey;
const recordKey = (table: Table, record: any) => table === 'study' ? record.questionId : table === 'study_parts' ? studyPartKey(record.questionId, record.partId) : record.id;

/** Apply the same content normalization to internal and manifest imports. */
export const migrationEnvelopeSchema = z.preprocess(
  cleanLearningEnvelope,
  envelopeSchema,
);

export function exportData(store: Store) {
  const records = Object.fromEntries(tables.map(table => [dataKey(table), store.all(table)]));
  const paperIds = new Set(records.papers.map(paper => paper.id));
  const missing = (id: string) => !paperIds.has(id);
  for (const paper of records.papers) detachPaperFilter(paper.filters, missing);
  for (const draft of records.paperDrafts) detachDraftFilters(draft.state, missing);
  return { schemaVersion: 1, exportedAt: now(), ...records };
}
/** A new installation may already have a default row. Preview and merge must
 * agree on whether to restore the one system settings record in the backup. */
export function migrationSettingsCounts(store: Store, settings: readonly unknown[]) {
  if (!settings.length) return { added: 0, skipped: 0 };
  const { updatedAt: _defaultTime, ...defaults } = DEFAULT_SETTINGS;
  const { updatedAt: _currentTime, ...current } = getSettings(store);
  return JSON.stringify(current) === JSON.stringify(defaults)
    ? { added: 1, skipped: 0 }
    : { added: 0, skipped: 1 };
}

export function importData(store: Store, raw: unknown) {
  if (raw && typeof raw === 'object' && Object.hasOwn(raw, 'format')) fail(400, 'CONTENT_IMPORT_PURPOSE_MISMATCH', '此入口只接受可信迁移备份。分享包或新增题目包请使用对应导入入口，新增题目仍须审核');
  const data = parse(migrationEnvelopeSchema, raw);
  const revisionSequences = data.questionRevisions.map(value => JSON.stringify([value.questionId, value.sequence]));
  if (new Set(revisionSequences).size !== revisionSequences.length) fail(400, 'DUPLICATE_QUESTION_REVISION_SEQUENCE', '导入数据包含相同题目的重复修订序号');
  for (const table of tables) {
    const records = data[dataKey(table)];
    const keys = records.map((r: any) => recordKey(table, r)).filter(Boolean);
    if (new Set(keys).size !== keys.length) fail(400, 'DUPLICATE_IMPORT_ID', `导入数据包含重复 ID：${table}`);
    if (table !== 'reviews' && keys.length !== records.length) fail(400, 'IMPORT_ID_REQUIRED', `导入数据缺少 ID：${table}`);
  }
  const result: Record<string, { added: number; skipped: number }> = {};
  return store.transaction(() => {
    function insert(table: Table, records: any[], key: string | ((record: any) => string) = 'id') {
      const counts = result[dataKey(table)] = { added: 0, skipped: 0 };
      for (const value of records) {
        const entityId = (typeof key === 'function' ? key(value) : value[key]) || makeId(table.slice(0, -1));
        if (store.get(table, entityId)) { counts.skipped++; continue; }
        store.insert(table, entityId, table === 'reviews' ? { ...value, id: entityId } : value); counts.added++;
      }
    }
    const maintenanceAssets = collectAssetReferences([
      ...data.questionDrafts.filter(value => !store.get('question_drafts', value.id)).map(value => ({ form: value.state.form, sources: value.state.sources })),
      ...data.questionRevisions.filter(value => !store.get('question_revisions', value.id)).map(value => value.content),
    ]);
    for (const asset of data.assets) {
      validateAssetRecord(asset);
      const existing=store.get<any>('assets',asset.id);
      if(existing&&existing.dataBase64!==asset.dataBase64&&data.documentVersions.some(version=>version.assetId===asset.id))fail(409,'DOCUMENT_SOURCE_ASSET_CONFLICT','资料原文附件ID与本机不同文件冲突，请在独立数据库恢复此备份，未合并任何数据');
      if(existing&&existing.dataBase64!==asset.dataBase64&&maintenanceAssets.has(asset.id))fail(409,'QUESTION_MAINTENANCE_ASSET_CONFLICT','题目草稿或修订附件ID与本机不同文件冲突，请使用独立数据库完整恢复，未合并任何数据');
    }
    insert('assets', data.assets);
    result.settings = migrationSettingsCounts(store, data.settings);
    if (result.settings.added) store.put('settings', 'system', data.settings[0]!);
    insert('domains', data.domains); insert('tags', data.tags);
    // Parent records may appear in any order. Validate all inserted categories
    // only after the full set exists; any failure rolls back every table.
    insert('categories', data.categories);
    for (const c of store.all<Category>('categories')) store.validateCategory(c);
    const newQuestionIds=new Set(data.questions.filter(question=>!store.get('questions',question.id!)).map(question=>question.id));
    insert('questions', data.questions.map(raw => { const q=normalizeQuestionBlankStems(raw); return ({ ...q, createdAt: q.createdAt || now(), updatedAt: q.updatedAt || now() }); }));
    insert('documents', data.documents.map(d => ({ ...d, updatedAt: d.updatedAt || now() })));
    insert('document_versions',data.documentVersions.map(version=>validateStoredDocumentVersion(store,version)));
    const sourceCache=new Map();
    for(const question of data.questions) if(newQuestionIds.has(question.id)) validateDocumentCitations(store,question,true,sourceCache);
    for(const paper of data.papers)for(const question of paper.snapshot||[])validateDocumentCitations(store,question,true,sourceCache);
    for(const attempt of data.attempts)for(const question of attempt.questions)validateDocumentCitations(store,question,true,sourceCache);
    store.validateTaxonomyReferences();
    validateDailyPushConfiguration(store, getSettings(store).dailyPush);
    const papers: StoredPaper[] = [];
    const paperIds = new Set(data.papers.map(paper => paper.id));
    const missingPaper = (id: string) => !paperIds.has(id) && !store.get('papers', id);
    for (const p of data.papers) {
      if (p.id === QUICK_PAPER_ID) fail(400, 'RESERVED_PAPER_ID', '随机单题标识不能用作题集ID');
      if (p.organization === 'domain' && !p.domainId) fail(400, 'PAPER_DOMAIN_REQUIRED', '领域专项题集缺少领域');
      if (p.organization === 'other' && p.domainId) fail(400, 'PAPER_DOMAIN_MISMATCH', '其他题集不能指定所属领域');
      if (p.domainId) store.require('domains', p.domainId);
      if (store.get('papers', p.id)) { papers.push(p as unknown as StoredPaper); continue; }
      if (p.filters) {
        if (p.filters.domainId) store.require('domains', p.filters.domainId);
        if (p.filters.categoryId) store.require('categories', p.filters.categoryId);
        // Cross-set selection is only an authoring convenience; the snapshot
        // remains authoritative if its source set is later removed.
        detachPaperFilter(p.filters, missingPaper);
        for (const t of p.filters.tagIds || []) store.require('tags', t);
      }
      const snapshot = p.snapshot || p.questionIds.map(qid => store.require<Question>('questions', qid));
      if (snapshot.length !== p.questionIds.length || snapshot.some((q, i) => q.id !== p.questionIds[i])) fail(400, 'INVALID_SNAPSHOT', '题集快照必须与题号及顺序一致');
      validatePaperAnswers(snapshot as Question[], 1_500_000);
      validateStoredRubrics({...p,snapshot:snapshot as Question[]});
      if (p.practiceKind === 'vocabulary') validateVocabularyPaperSnapshot(snapshot as Question[], true);
      if (p.practiceKind === 'concept') validateConceptPaperSnapshot(snapshot as Question[]);
      for (const qid of p.questionIds) store.require('questions', qid);
      const scoring = normalizeScoring(snapshot as Question[], p.scoring as any);
      papers.push({ ...p, snapshot: snapshot as Question[], scoring, questionCount: snapshot.length, createdAt: p.createdAt || now(), updatedAt: p.updatedAt || now() });
    }
    insert('papers', papers);
    insert('daily_pushes', data.dailyPushes);
    for (const draft of data.paperDrafts) {
      detachDraftFilters(draft.state, missingPaper);
      validatePaperDraft(store, draft.state as PaperDraftState, { allowUnpublished: true });
    }
    insert('paper_drafts', data.paperDrafts);
    for (const draft of data.documentDrafts) if (!store.get('document_drafts', draft.id)) validateDocumentDraftState(store, draft.state, true);
    insert('document_drafts', data.documentDrafts);
    for (const draft of data.questionDrafts) if (!store.get('question_drafts', draft.id)) validateQuestionDraft(store, draft);
    insert('question_drafts', data.questionDrafts);
    for (const revision of data.questionRevisions) if (!store.get('question_revisions', revision.id)) validateQuestionRevision(store, revision);
    insert('question_revisions', data.questionRevisions);
    insert('ai_workspace_drafts', data.aiWorkspaceDrafts);
    for (const state of data.study) store.require('questions', state.questionId);
    insert('study', data.study, 'questionId');
    // Keep removed-part history in a backup without assigning it to another
    // current part. Readers validate current membership before using it.
    for (const state of data.studyParts) store.require('questions', state.questionId);
    insert('study_parts', data.studyParts, value => studyPartKey(value.questionId, value.partId));
    const sessions = new Map(data.focusSessions.map(validateFocusSession).map(session => [session.id, session]));
    const days = new Map(data.learningDays.map(day => [day.id, validateLearningDayMerge(store, day)]));
    for (const a of data.attempts) {
      if (a.source === 'quick') {
        if (a.paperId !== QUICK_PAPER_ID || a.paperVersion !== 1) fail(400, 'INVALID_ATTEMPT_SOURCE', '随机单题来源与固定标识不一致');
        const roots = new Set(a.questions.map(q => q.sourceQuestionId || q.id));
        if (roots.size !== 1) fail(400, 'INVALID_ATTEMPT_SOURCE', '随机单题会话只能包含一道来源题及其子题');
      } else {
        if (a.paperId === QUICK_PAPER_ID || a.referenceViewedAt) fail(400, 'INVALID_ATTEMPT_SOURCE', '题集会话不能使用随机单题标识或提前查看解析');
        const paper = store.get<StoredPaper>('papers', a.paperId);
        if (paper && a.paperVersion > paper.version) fail(400, 'INVALID_ATTEMPT', '作答版本高于题集版本');
      }
      const questionIds = a.questions.map(q => q.id!);
      if (new Set(questionIds).size !== questionIds.length || Object.keys(a.answers).some(qid => !questionIds.includes(qid))) fail(400, 'INVALID_ATTEMPT', '作答题号不属于快照或重复');
      if ((a.status === 'in_progress') !== (a.submittedAt === null)) fail(400, 'INVALID_ATTEMPT', '作答状态与交卷时间不一致');
      // Historical attempts own complete snapshots. A source question may have
      // been deleted after a later paper version stopped referencing it.
      validateAttemptSnapshot(a as StoredAttempt, {
        day: a.learningDayId ? days.get(a.learningDayId) || store.get('learning_days', a.learningDayId) : undefined,
        session: a.focusSessionId ? sessions.get(a.focusSessionId) || store.get('focus_sessions', a.focusSessionId) : undefined,
      });
      a.scoring = normalizeScoring(a.questions as Question[], a.scoring as any);
      if (a.source === 'quick' && a.scoring.enabled) fail(400, 'INVALID_ATTEMPT_SOURCE', '随机单题会话不使用题集计分');
      a.updatedAt = a.updatedAt || a.submittedAt || a.startedAt;
    }
    insert('attempts', data.attempts);
    insert('focus_sessions', [...sessions.values()]);
    insert('learning_days', [...days.values()]);
    insert('learning_task_results',data.learningTaskResults.map(result=>validatePlanResult(store.require('learning_days',result.dayId),result)));
    const importedAttempts = new Map(data.attempts.map(value => [value.id, value as StoredAttempt]));
    insert('learning_results', data.learningResults.map(value => validateLearningResult(store, value, importedAttempts.get(value.id))));
    migrateLearningResults(store);
    // The envelope already checked every row's schema. A colliding index keeps
    // its local version, which may reflect a newer grade than this backup.
    insert('question_history',data.questionHistory.map(value=>store.get('question_history',value.id)?value:validateQuestionHistory(store,value)));
    migrateQuestionHistory(store,true,!(raw&&typeof raw==='object'&&Object.hasOwn(raw,'questionHistory')));
    // Reviews remain useful study events after retention removes their attempt.
    for (const r of data.reviews) store.require('questions', r.questionId);
    insert('reviews', data.reviews);
    insert('question_feedback', data.questionFeedback);
    insert('quality_scans', data.qualityScans); insert('quality_issues', data.qualityIssues);
    retireMissingSourceIssues(store);retireMissingExplanationIssues(store);migrateFeedbackQualityIssues(store);
    // A memory card and its complete event chain are one import unit. Keeping
    // the local aggregate avoids mixing incompatible grades or replay baselines.
    const adaptive = validateReviewImport(data.reviewCards, data.reviewEvents);
    const localCards = new Set(adaptive.cards.filter(card => store.get('review_cards', card.id)).map(card => card.id));
    const newEvents = adaptive.events.filter(event => !localCards.has(event.cardId));
    for (const event of newEvents) if (store.get('review_events', event.id)) fail(409, 'REVIEW_EVENT_COLLISION', '导入复习事件与本机其他记忆卡冲突，请使用完整SQLite恢复或保留本机版本');
    insert('review_cards', adaptive.cards);
    insert('review_events', newEvents);
    result.reviewEvents!.skipped += adaptive.events.length - newEvents.length;
    if (getSettings(store).reviewScheduling.strategy === 'fsrs') for (const card of adaptive.cards) if (!localCards.has(card.id) && store.get('questions', card.questionId)) mirrorReviewStudy(store, card);
    validateAllAssetReferences(store);
    return { mode: 'merge', counts: result };
  });
}
