import { pdfQueueInputSchema,pdfControlInputSchema,pdfIngestInputSchema,pdfSearchQuerySchema,pdfJobSchema,pdfCacheSchema } from '../modules/library/pdf-index-schema.js';
import { migrationSelectionSchema, migrationDatabaseQuerySchema, migrationPreviewSchema } from '../modules/transfer/sqlite-migration.js';
import { shareImportPreviewInputSchema, shareImportInputSchema, shareSelectionSchema as shareSelection } from '../modules/sharing/schema.js';
import * as questionMaintenance from '../modules/questions/maintenance-schema.js';
import { contentExportSelectionSchema, contentExportBuildSchema, contentExportPreviewSchema, contentExportFileSchema } from '../modules/transfer/domain-export-schema.js';
import { exportPreflightSchema } from '../modules/transfer/export-preflight-schema.js';
import { packageExportSchema, packagePreviewInputSchema, packageImportInputSchema, packageFileSchema, packagePreviewSchema, packageImportResultSchema } from '../modules/transfer/package-schema.js';
import {explainInputSchema,gradeInputSchema} from '../modules/ai/reading-source.js';
import {healthOutputSchema,cleanupOutputSchema,resetOutputSchema,compactOutputSchema} from '../modules/maintenance/output-schema.js';
import {cleanupSelectionSchema} from '../modules/maintenance/cleanup.js';
import {resetSelectionSchema} from '../modules/maintenance/reset-plan.js';
import {cleanupInputSchema,resetInputSchema,maintenanceConfirmationSchema} from '../modules/maintenance/routes.js';
import {documentVersionSchema,documentSourceParamsSchema,relatedQuestionsQuerySchema} from '../modules/library/source-schema.js';
import {aiDocumentLinkSourcesSchema} from '../modules/ai/document-schema.js';
import {learningDaySchema,learningTaskResultSchema,planStartSchema} from '../modules/learning-plans/schema.js';
import { aiImportSelectionSchema, aiImportApplySchema } from '../modules/ai/import-apply-schema.js';
import { aiUsageStatisticsSchema } from '../modules/ai/usage-schema.js';
import { importDedupPreviewSchema, importDedupOptionsSchema } from '../modules/question-imports/schema.js';
import { createFocusSchema,focusActionSchema,focusSummarySchema } from '../modules/focus-review/schema.js';
import packageInfo from '../../package.json' with { type: 'json' };
import * as quality from '../modules/content-quality/schema.js';
import type { FastifyInstance, FastifySchema, FastifyRequest, FastifyReply } from 'fastify';
import type { Locale } from '../../shared/models/settings.js';
import { apiCopy } from './openapi-copy.js';
import { docsCsp, docsTheme } from './openapi-ui.js';
import { localizedSpec, requestedLanguage } from './openapi-language.js';
import { z } from 'zod';
import { DEFAULT_SETTINGS } from '../../shared/models/settings.js';
import * as validation from '../core/validation.js';
import { localePreferenceSchema, settingsSchema } from '../modules/settings/service.js';
import { configurationSchema, configurationPreviewInputSchema, configurationImportInputSchema, configurationExportQuerySchema, configurationPreviewSchema, configurationImportResultSchema } from '../modules/settings/configuration.js';
import { assetInputSchema, assetListQuerySchema } from '../modules/assets/schema.js';
import * as ai from '../modules/ai/schema.js';
import {aiQuestionEditInputSchema,aiQuestionEditResultSchema} from '../modules/ai/question-edit-schema.js';
import { aiFailedRunSchema } from '../modules/ai/audit-schema.js';
import { completedAiRunMetadataSchema, completedAiResultSchemas } from '../modules/ai/run-schema.js';
import { aiHistoryQuerySchema } from '../modules/ai/history.js';
import { aiDocumentCreateSchema, aiDocumentProcessSchema, aiDocumentImportSchema, storedAiDocumentJobSchema } from '../modules/ai/document-schema.js';
import { questionFeedbackSchema, questionFeedbackInputSchema, questionFeedbackResolveSchema, questionFeedbackAiInputSchema } from '../modules/quality-feedback/schema.js';
import { questionFeedbackQuerySchema, questionFeedbackSummariesSchema } from '../modules/quality-feedback/schema.js';
import { paperDraftStateSchema, paperDraftSchema } from '../modules/practice/paper-drafts.js';
import { paperListPageQuerySchema } from '../modules/practice/paper-list.js';
import { documentDraftSchema, documentDraftQuerySchema, createDocumentDraftSchema, updateDocumentDraftSchema, deleteDocumentDraftSchema, publishDocumentDraftSchema } from '../modules/library/document-drafts.js';
import { documentArchiveQuerySchema, documentDetailQuerySchema, documentListQuerySchema, documentRestoreSchema, documentStatusQuerySchema } from '../modules/library/list.js';
import { aiWorkspaceDraftSchema,aiWorkspaceDraftQuerySchema,aiWorkspaceDraftCreateSchema,aiWorkspaceDraftUpdateSchema,aiWorkspaceDraftDeleteSchema } from '../modules/ai/workspace-draft-schema.js';
import { paginationFields } from '../core/pagination.js';
import { questionQuerySchema } from '../modules/questions/query-schema.js';
import { taxonomyQuerySchema } from '../modules/taxonomy/schema.js';
import { vocabularyQuerySchema,vocabularyPromptMatchesSchema } from '../modules/questions/vocabulary.js';
import { learningSummaryQuerySchema, learningAttemptsQuerySchema, learningQuestionsQuerySchema, learningContextsQuerySchema } from '../modules/practice/learning.js';
import { globalLearningSummaryQuerySchema, globalLearningQuestionsQuerySchema, learningCardSummariesInputSchema } from '../modules/practice/global-learning.js';
import { learningResetInputSchema } from '../modules/study/reset.js';
import { questionHistoryQuerySchema } from '../modules/questions/history.js';
import { practiceTimingInputSchema, practiceTimingStateSchema } from '../modules/practice/practice-timing.js';
import { similarQuestionsQuerySchema, aiSimilarQuestionsInputSchema } from '../modules/questions/similar-schema.js';
import { dailyPushRecordSchema, dailyPushSettingsSchema } from '../modules/daily-push/schema.js';
import { analyticsQuerySchema, weeklyQuerySchema } from '../modules/analytics/schema.js';
import { analyticsReportOutputSchema, weeklyReportOutputSchema } from './analytics-schemas.js';
import { searchQuerySchema } from '../modules/search/schema.js';
import { searchResponseOutputSchema } from './search-schemas.js';
import { attemptRatingSchema, cardQuerySchema, changeCardSchema, manualReviewSchema, queueQuerySchema } from '../modules/review-scheduler/schema.js';
import { attemptReviewOutputSchema, reviewCardViewOutputSchema, reviewQueueOutputSchema } from './review-scheduler-schemas.js';

interface RouteEntry { method: string; url: string; schema?: FastifySchema }
type JsonSchema = Record<string, any>;
const object: JsonSchema = { type: 'object', additionalProperties: true };
const errorSchema: JsonSchema = { type: 'object', required: ['error'], properties: { error: { type: 'object', required: ['code','message'], properties: { code: {type:'string'}, message: {type:'string'}, details: {} } } } };
const aiProgressEvent: JsonSchema = { oneOf: [
  { type: 'object', required: ['type','stage','message'], properties: { type: { const: 'status' }, stage: { type: 'string' }, message: { type: 'string' }, current: { type: 'number' }, total: { type: 'number' } } },
  { type: 'object', required: ['type','text'], properties: { type: { const: 'delta' }, text: { type: 'string', description: apiCopy.answerFragment.zh } } },
  { type: 'object', required: ['type','result'], properties: { type: { const: 'result' }, result: object } },
  { type: 'object', required: ['type','error'], properties: { type: { const: 'error' }, error: { type: 'object', required: ['code','message'], properties: { code: { type: 'string' }, message: { type: 'string' }, statusCode: { type: 'integer' } } } } },
] };
const streamingAiRoute = (method: string, url: string) => method === 'POST' && (/^\/api\/ai\/(?:test|explain|grade|import|review|paper-plan|similar-questions|question-edit)$/.test(url) || /^\/api\/ai\/document-jobs\/:id\/(?:plan|generate)$/.test(url) || url === '/api/attempts/:id/ai-review' || url === '/api/question-feedback/ai-review');
const id = validation.id;
const toJson = (schema: z.ZodType): JsonSchema => { const {$schema: _schema,...result} = z.toJSONSchema(schema,{io:'input',unrepresentable:'any'}) as JsonSchema; return result; };
const paged = (item: JsonSchema): JsonSchema => ({ anyOf: [{type:'array',items:item},{type:'object',required:['items','total','page','pageSize'],properties:{items:{type:'array',items:item},total:{type:'integer'},page:{type:'integer'},pageSize:{type:'integer'}}}] });
const dailyProgressOutput:JsonSchema={type:'object',required:['status','totalQuestions','answeredQuestions','answeredPoints','totalPoints','percent','omittedQuestions','pendingGradingCount','resumeAttemptId','resultAttemptId','submittedAt','historyAvailable','detailsAvailable'],properties:{status:{enum:['not_started','in_progress','submitted','completed','unavailable']},...Object.fromEntries(['totalQuestions','answeredQuestions','omittedQuestions','pendingGradingCount'].map(key=>[key,{type:'integer',minimum:0}])),...Object.fromEntries(['answeredPoints','totalPoints','percent'].map(key=>[key,{type:'number',minimum:0}])),resumeAttemptId:{type:['string','null']},resultAttemptId:{type:['string','null']},submittedAt:{type:['string','null']},historyAvailable:{type:'boolean'},detailsAvailable:{type:'boolean'}},description:apiCopy.dailyPoints.zh};
const dailyRecordOutput=toJson(dailyPushRecordSchema);
const dailyViewOutput:JsonSchema={...dailyRecordOutput,required:[...(dailyRecordOutput.required||[]),'paperAvailable','progress'],properties:{...dailyRecordOutput.properties,paperAvailable:{type:'boolean'},progress:dailyProgressOutput}};
const planProgressOutput:JsonSchema={type:'object',required:['total','completed','answered','reviewed','completedPoints','totalPoints','percent'],properties:Object.fromEntries(['total','completed','answered','reviewed','completedPoints','totalPoints','percent'].map(key=>[key,{type:'number',minimum:0}]))};
const learningDayOutput=toJson(learningDaySchema);
const planViewProperties:Record<string,JsonSchema>={progress:planProgressOutput,goalProgress:{type:'object',additionalProperties:planProgressOutput},focusDrafts:{type:'array',items:{type:'object',properties:{id:{type:'string'},title:{type:'string'},rated:{type:'integer'},total:{type:'integer'},updatedAt:{type:'string',format:'date-time'},goalId:{type:'string'}}}},practiceDrafts:{type:'array',items:{type:'object',properties:{id:{type:'string'},title:{type:'string'},updatedAt:{type:'string'},goalId:{type:'string'}}}},paperAvailability:{type:'object',additionalProperties:{type:'boolean'}}};
const learningPlanSummaryOutput:JsonSchema={...learningDayOutput,required:[...(learningDayOutput.required||[]).filter((key:string)=>key!=='tasks'),...Object.keys(planViewProperties)],properties:{...Object.fromEntries(Object.entries(learningDayOutput.properties||{}).filter(([key])=>key!=='tasks')),...planViewProperties}};
const learningPlanDetailOutput:JsonSchema={...learningDayOutput,required:[...(learningDayOutput.required||[]),...Object.keys(planViewProperties),'taskProgress'],properties:{...learningDayOutput.properties,...planViewProperties,taskProgress:{type:'object',additionalProperties:toJson(learningTaskResultSchema)}}};
const dailyOverviewOutput:JsonSchema={type:'object',required:['config','today','recent','recentLimit','unreadCount','nextDateKey'],properties:{plan:{anyOf:[learningPlanSummaryOutput,{type:'null'}]},config:toJson(dailyPushSettingsSchema),today:{anyOf:[dailyViewOutput,{type:'null'}]},recent:{type:'array',items:dailyViewOutput},recentLimit:{type:'integer'},unreadCount:{type:'integer'},nextDateKey:{type:'string'}}};
const questionStatisticsOutput:JsonSchema={type:'object',required:['answered','correct','partial','incorrect','ungraded','lastAnsweredAt','unknown'],properties:{...Object.fromEntries(['answered','correct','partial','incorrect','ungraded','unknown'].map(key=>[key,{type:'integer',minimum:0}])),lastAnsweredAt:{type:['string','null'],format:'date-time'}}};
const qualityIssueOutput=toJson(quality.qualityIssueSchema);
const qualityIssueViewOutput:JsonSchema={...qualityIssueOutput,required:[...(qualityIssueOutput.required||[]),'sourceAvailable','sourceChanged','relatedChanged'],properties:{...qualityIssueOutput.properties,sourceAvailable:{type:'boolean'},sourceChanged:{type:'boolean'},relatedChanged:{type:'boolean'}}};
const feedbackViewOutput=toJson(questionFeedbackSchema.extend({sourceAvailable:z.boolean(),sourceChanged:z.boolean()}));
const qualityReviewContextOutput:JsonSchema={type:'object',required:['issue','feedback'],properties:{issue:qualityIssueViewOutput,feedback:feedbackViewOutput}};
const questionHistoryOutput:JsonSchema={type:'object',required:['retention','items','total','page','pageSize'],properties:{summary:questionStatisticsOutput,retention:{type:'object',properties:{limit:{type:'integer',minimum:0},available:{type:'integer',minimum:0}}},total:{type:'integer',minimum:0},page:{type:'integer',minimum:1},pageSize:{type:'integer'},items:{type:'array',items:{type:'object',required:['id','attemptId','source','paperId','paperTitle','paperVersion','submittedAt','historyAvailable','question','answer','verdict','points','score'],properties:{id:{type:'string'},attemptId:{type:'string'},source:{enum:['paper','quick']},paperId:{type:'string'},paperTitle:{type:'string'},gradingRequirements:toJson(validation.gradingRequirementsSchema),paperVersion:{type:'integer'},submittedAt:{type:'string',format:'date-time'},historyAvailable:{type:'boolean'},beforeReset:{type:'boolean'},question:toJson(validation.snapshotQuestionSchema.safeExtend({id:validation.leafId})),answer:toJson(validation.answerSchema),verdict:{enum:['correct','partial','incorrect','ungraded']},points:{type:['number','null']},score:{type:['number','null']}}}}}};
const completedAiRunOutput = toJson(completedAiRunMetadataSchema.omit({ _context: true }));
// Keep the public response catalog and restore/write contracts on the same
// per-kind result registry. Provider repair schemas are intentionally separate.
completedAiRunOutput.properties.result = { oneOf: Object.values(completedAiResultSchemas).map(toJson) };
const aiRunOutput: JsonSchema = { oneOf: [completedAiRunOutput, toJson(aiFailedRunSchema.omit({ _context: true }))] };
const aiDocumentJobOutput = toJson(storedAiDocumentJobSchema);
delete aiDocumentJobOutput.properties.blocks.items.properties.text;
aiDocumentJobOutput.properties.blocks.items.required = aiDocumentJobOutput.properties.blocks.items.required.filter((key: string) => key !== 'text');
const aiDocumentSummaryOutput: JsonSchema = { ...aiDocumentJobOutput, properties: Object.fromEntries(Object.entries(aiDocumentJobOutput.properties).filter(([key]) => !['blocks','mode','requirements','questionTypes','difficulty','categoryIds','tagIds','questionsPerBlock','maxQuestions'].includes(key))) };
aiDocumentJobOutput.properties.taxonomyUnavailable = { type: 'boolean', description: apiCopy.missingTaxonomy.zh };
aiDocumentSummaryOutput.required = aiDocumentJobOutput.required.filter((key: string) => Object.hasOwn(aiDocumentSummaryOutput.properties,key));
const questionFeedbackViewOutput = toJson(questionFeedbackSchema.extend({ sourceAvailable: z.boolean(), sourceChanged: z.boolean() }));
const paperOutput: JsonSchema = {type:'object',properties:{...toJson(validation.paperInputSchema).properties,id:{type:'string'},questionCount:{type:'integer'},answerCount:{type:'integer'},version:{type:'integer'},archived:{type:'boolean'},createdAt:{type:'string',format:'date-time'},updatedAt:{type:'string',format:'date-time'},scoring:toJson(validation.storedScoringSchema),questions:{type:'array',items:{...object,description:apiCopy.examQuestion.zh}}}};
for(const key of ['previewQuestionIds','expectedQuestionVersions','previewPage','previewPageSize'])delete paperOutput.properties[key];
paperOutput.properties.inheritedGradingRequirements=toJson(validation.questionGradingRequirementsSchema);
const paperPreviewOutput:JsonSchema={...paperOutput,properties:{...paperOutput.properties,previewPage:{type:'integer',minimum:1},previewPageSize:{enum:[5,10,20]},previewTotal:{type:'integer',minimum:0},previewQuestions:{type:'array',maxItems:20,items:toJson(validation.questionSchema)},questionVersions:toJson(validation.questionVersionsSchema),inheritedGradingRequirements:toJson(validation.questionGradingRequirementsSchema)}};
const paperListItemOutput: JsonSchema = {type:'object',additionalProperties:false,required:['id','title','description','mode','questionCount','practiceKind','organization','domainId','archived','version','createdAt','updatedAt','scoring'],properties:{...Object.fromEntries(['id','title','description','mode','questionCount','practiceKind','organization','domainId','archived','version','createdAt','updatedAt'].map(key=>[key,paperOutput.properties[key]])),description:{type:'string',maxLength:1000},practiceKind:{enum:['standard','vocabulary','concept']},organization:{enum:['domain','other']},domainId:{type:['string','null']},scoring:{type:'object',additionalProperties:false,required:['enabled','scheme','totalPoints','objectivePoints','subjectivePoints'],properties:Object.fromEntries(['enabled','scheme','totalPoints','objectivePoints','subjectivePoints'].map(key=>[key,toJson(validation.storedScoringSchema).properties[key]]))}}};
const attemptOutput: JsonSchema = {type:'object',properties:{gradingRequirements:toJson(validation.gradingRequirementsSchema),id:{type:'string'},paperId:{type:'string'},paperTitle:{type:'string'},paperVersion:{type:'integer'},source:{enum:['paper','quick']},status:{enum:['in_progress','submitted']},practiceMode:{enum:['practice','exam']},durationMinutes:{type:'integer'},deadlineAt:{type:['string','null'],format:'date-time'},startedAt:{type:'string',format:'date-time'},submittedAt:{type:['string','null'],format:'date-time'},updatedAt:{type:'string',format:'date-time'},elapsedSeconds:{type:'integer',minimum:0},autoSubmitted:{type:'boolean'},answers:{type:'object',additionalProperties:toJson(validation.answerSchema)},questions:{type:'array',items:object},scoring:toJson(validation.storedScoringSchema),objectiveScore:{type:'number'},objectiveMax:{type:'number'},subjectiveScore:{type:'number'},subjectiveMax:{type:'number'},totalScore:{type:['number','null']},pendingSubjectiveCount:{type:'integer'},gradingStatus:{enum:['pending','partial','complete','not_applicable']}}};
attemptOutput.properties.contentVersion = toJson(validation.attemptVersionSchema);
attemptOutput.properties.practiceTiming = toJson(practiceTimingStateSchema);
attemptOutput.properties.practiceKind = { enum: ['standard','vocabulary','concept'] };
const learningSummaryOutput:JsonSchema={type:'object',properties:{source:{enum:['paper','quick']},paperId:{type:'string'},title:{type:'string'},deleted:{type:'boolean'},archived:{type:'boolean'},counts:{type:'object',properties:Object.fromEntries(['drafts','submitted','wrong','due','favorite'].map(key=>[key,{type:'integer',minimum:0}]))},suggestions:{type:'array',items:{type:'string'}}}};
const learningHistoryOutput:JsonSchema={type:'object',additionalProperties:false,properties:{id:{type:'string'},source:{enum:['paper','quick']},paperId:{type:'string'},paperTitle:{type:'string'},paperVersion:{type:'integer'},status:{enum:['in_progress','submitted']},practiceMode:{enum:['practice','exam']},startedAt:{type:'string'},updatedAt:{type:'string'},submittedAt:{type:['string','null']},referenceViewedAt:{type:['string','null']},elapsedSeconds:{type:'integer'},durationMinutes:{type:['integer','null']},deadlineAt:{type:['string','null']},autoSubmitted:{type:'boolean'},questionCount:{type:'integer'},answeredCount:{type:'integer'},scoringEnabled:{type:'boolean'},totalPoints:{type:'number'},objectiveScore:{type:'number'},objectiveMax:{type:'number'},subjectiveScore:{type:'number'},subjectiveMax:{type:'number'},totalScore:{type:['number','null']},pendingSubjectiveCount:{type:'integer'},gradingStatus:{enum:['not_applicable','pending','partial','complete']}}};
const learningQuestionOutput:JsonSchema={type:'object',properties:{question:toJson(validation.snapshotQuestionSchema),attemptId:{type:'string'},historyAvailable:{type:'boolean'},answerState:{enum:['incorrect','unanswered']},wrongCount:{type:'integer'},lastPracticedAt:{type:'string'},study:object}};
const learningOriginOutput:JsonSchema={type:'object',required:['source','paperTitle'],properties:{source:{enum:['paper','quick','library']},paperId:{type:'string'},paperTitle:{type:'string'},deleted:{type:'boolean'},archived:{type:'boolean'},attemptId:{type:'string'},historyAvailable:{type:'boolean'},paperVersion:{type:'integer'},startedAt:{type:'string'},submittedAt:{type:['string','null']},questionId:{type:'string'},answerState:{enum:['incorrect','unanswered']},wrongCount:{type:'integer',minimum:0}}};
const globalLearningQuestionOutput:JsonSchema={...learningQuestionOutput,required:['key','question','origins','snapshotSource','wrongCount'],properties:{...learningQuestionOutput.properties,key:{type:'string'},snapshotSource:{enum:['attempt','library']},origins:{type:'array',description:apiCopy.originList.zh,items:learningOriginOutput}}};
const globalLearningSummaryOutput:JsonSchema={type:'object',required:['counts'],properties:{counts:{type:'object',required:['wrong','favorite','due'],properties:Object.fromEntries(['wrong','favorite','due'].map(key=>[key,{type:'integer',minimum:0}]))}}};
const learningPage=(item:JsonSchema):JsonSchema=>({type:'object',required:['items','total','page','pageSize'],properties:{items:{type:'array',items:item},total:{type:'integer'},page:{type:'integer'},pageSize:{type:'integer'}}});
const learningResetPreviewOutput:JsonSchema={type:'object',required:['fingerprint','counts','retained'],properties:{fingerprint:{type:'string',pattern:'^[a-f0-9]{64}$'},counts:{type:'object',properties:Object.fromEntries(['states','partStates','reviews','results'].map(key=>[key,{type:'integer',minimum:0}]))},retained:{type:'object',properties:{attempts:{type:'integer',minimum:0},drafts:{type:'integer',minimum:0}}}}};
const pathBodies: Record<string,z.ZodType> = {
  '/api/pdf-index/jobs':pdfQueueInputSchema,'/api/pdf-index/jobs/:id/claim':z.object({}).strict(),'/api/pdf-index/jobs/:id/control':pdfControlInputSchema,'/api/pdf-index/jobs/:id/pages':pdfIngestInputSchema,
  '/api/content-quality/scans':quality.qualityScanCreateSchema,
  '/api/content-quality/scans/:id/process':quality.qualityScanProcessSchema,
  '/api/content-quality/scans/:id/cancel':z.object({}).strict(),
  '/api/content-quality/issues/:id/resolve':quality.qualityResolveSchema,
  '/api/content-quality/issues/resolve':quality.qualityBulkResolveSchema,
  '/api/content-quality/issues/:id/review-context':quality.qualityReviewContextSchema,
  '/api/content-quality/review-contexts':quality.qualityReviewContextsSchema,
  '/api/daily-push/check': z.object({}).strict(), '/api/daily-push/:id/read': z.object({}).strict(),
  '/api/questions': questionMaintenance.questionSaveSchema, '/api/domains': validation.domainSchema, '/api/categories': validation.categorySchema,
  '/api/documents/:id/restore': documentRestoreSchema,
  '/api/tags': validation.tagSchema, '/api/documents': validation.documentSchema,
  '/api/papers': validation.paperWriteSchema, '/api/papers/preview': validation.paperInputSchema,
  '/api/questions/metadata': validation.questionMetadataInputSchema,
  '/api/learning/card-summaries': learningCardSummariesInputSchema,
  '/api/learning/reset': learningResetInputSchema,
  '/api/maintenance/cleanup-preview':cleanupSelectionSchema,
  '/api/maintenance/cleanup':cleanupInputSchema,
  '/api/maintenance/reset-preview':resetSelectionSchema,
  '/api/maintenance/reset':resetInputSchema,
  '/api/maintenance/compact':maintenanceConfirmationSchema,
  '/api/maintenance/reindex':maintenanceConfirmationSchema,
  '/api/questions/bulk-import': validation.bulkQuestionImportSchema.extend({dedup:importDedupOptionsSchema.optional()}), '/api/questions/review': validation.questionReviewSchema,
  '/api/questions/import-preview':z.object({data:validation.newQuestionEnvelopeSchema,dedup:importDedupOptionsSchema.optional()}).strict(),
  '/api/ai/runs/:id/import-preview':aiImportSelectionSchema,
  '/api/ai/runs/:id/import':aiImportApplySchema,
  '/api/vocabulary/prompt-matches':vocabularyPromptMatchesSchema,
  '/api/ai/settings': ai.aiSettingsSchema, '/api/ai/paper-plan': ai.aiPaperPlanInputSchema,
  '/api/attempts/:id/timing': practiceTimingInputSchema,
  '/api/ai/similar-questions': aiSimilarQuestionsInputSchema,
  '/api/ai/import': ai.aiImportInputSchema,
  '/api/ai/document-jobs': aiDocumentCreateSchema,
  '/api/ai/document-jobs/:id/plan': aiDocumentProcessSchema,
  '/api/ai/document-jobs/:id/generate': aiDocumentProcessSchema,
  '/api/ai/document-jobs/:id/import': aiDocumentImportSchema,
  '/api/ai/document-jobs/:id/import-preview': aiDocumentImportSchema,
  '/api/ai/document-jobs/:id/link-sources':aiDocumentLinkSourcesSchema,
  '/api/question-feedback': questionFeedbackInputSchema,
  '/api/question-feedback/summaries': questionFeedbackSummariesSchema,
  '/api/question-feedback/:id/resolve': questionFeedbackResolveSchema,
  '/api/question-feedback/ai-review': questionFeedbackAiInputSchema,
  '/api/ai/explain': explainInputSchema,
  '/api/ai/question-edit': aiQuestionEditInputSchema,
  '/api/ai/grade': gradeInputSchema,
  '/api/assets': assetInputSchema,
  '/api/sharing/export':shareSelection,'/api/sharing/export-document':shareSelection,'/api/sharing/preview':shareImportPreviewInputSchema,'/api/sharing/import':shareImportInputSchema,
  '/api/migrations/preview':migrationSelectionSchema,
  '/api/import':z.object({data:z.unknown(),mode:z.literal('merge')}).strict(),
  '/api/packages/export-preview':packageExportSchema,'/api/packages/export':packageExportSchema,'/api/packages/preview':packagePreviewInputSchema,'/api/packages/import':packageImportInputSchema,
  '/api/content-exports/preview':contentExportSelectionSchema,'/api/content-exports':contentExportBuildSchema,
  '/api/settings/import/preview': configurationPreviewInputSchema, '/api/settings/import': configurationImportInputSchema,
  '/api/settings/locale': localePreferenceSchema,
  '/api/settings': z.object({settings:settingsSchema,confirmedRetention:z.literal(true).optional(),expectedRetention:z.object({drafts:z.number().int(),history:z.number().int(),total:z.number().int(),authoring:z.number().int().optional(),documentDrafts:z.number().int().optional(),questionHistory:z.number().int().optional()}).optional()}),
};
const summaries: Record<string,string> = {'learning-plans':'学习计划','focus-sessions':'专注复习',questions:'题目',domains:'知识领域',categories:'分类',tags:'标签',documents:'学习资料','document-drafts':'资料编辑草稿','question-drafts':'题目编辑草稿',papers:'题集',learning:'题集学习记录',analytics:'学习统计与周报',search:'统一搜索',attempts:'作答记录',study:'学习状态',reviews:'复习事件',settings:'系统配置',assets:'文件资源',ai:'AI辅助',share:'内容分享',data:'数据迁移',backup:'数据备份',maintenance:'数据维护',health:'健康检查',bootstrap:'初始信息','paper-drafts':'组卷草稿',exams:'考试会话'};
function bodyFor(method:string,url:string): JsonSchema|undefined {
  if(url==='/api/learning-plans/:id/start')return toJson(planStartSchema);
  if(url==='/api/focus-sessions'&&method==='POST')return toJson(createFocusSchema);
  if(url==='/api/focus-sessions/:id/current')return toJson(focusActionSchema);
  if(url==='/api/focus-sessions/:id/timing')return toJson(practiceTimingInputSchema);
  if(url==='/api/focus-sessions/:id/finish')return toJson(z.object({revision:z.number().int().positive()}).strict());
  if(url==='/api/review-scheduler/card'&&method==='PATCH')return toJson(changeCardSchema);
  if(url==='/api/review-scheduler/review'&&method==='POST')return toJson(manualReviewSchema);
  if(url==='/api/review-scheduler/attempts/:id/rating'&&method==='POST')return toJson(attemptRatingSchema);
  if(url==='/api/question-drafts'&&method==='POST')return toJson(questionMaintenance.createQuestionDraftSchema);
  if(url==='/api/question-drafts/:id')return method==='PUT'?toJson(questionMaintenance.updateQuestionDraftSchema):method==='DELETE'?toJson(questionMaintenance.deleteQuestionDraftSchema):undefined;
  if(url==='/api/questions/:id/revisions/:revisionId/restore')return toJson(questionMaintenance.restoreQuestionRevisionSchema);
  if(url==='/api/document-drafts'&&method==='POST')return toJson(createDocumentDraftSchema);
  if(url==='/api/document-drafts/:id')return method==='PUT'?toJson(updateDocumentDraftSchema):method==='DELETE'?toJson(deleteDocumentDraftSchema):undefined;
  if(url==='/api/document-drafts/:id/publish'&&method==='POST')return toJson(publishDocumentDraftSchema);
  if(url==='/api/paper-drafts/:id'&&method==='DELETE')return toJson(validation.paperDraftVersionSchema);
  if(url==='/api/ai/workspace-drafts'&&method==='POST')return toJson(aiWorkspaceDraftCreateSchema);
  if(url==='/api/ai/workspace-drafts/:id')return method==='PUT'?toJson(aiWorkspaceDraftUpdateSchema):method==='DELETE'?toJson(aiWorkspaceDraftDeleteSchema):undefined;
  if(url==='/api/quick-practice')return toJson(z.object({questionId:id.optional(),excludeQuestionId:id.optional(),filters:validation.filtersSchema.optional()}).strict());
  if (!['POST','PUT','PATCH'].includes(method)) return undefined;
  if (/^\/api\/(?:exams\/sync|attempts\/:id\/(?:sync|reveal))$/.test(url)) return undefined;
  if (url==='/api/papers/:id/attempts')return toJson(z.object({mode:z.enum(['practice','exam']).optional(),durationMinutes:z.number().int().min(1).max(1440).optional(),count:z.number().int().min(1).max(500).optional(),selection:z.enum(['ordered','random']).optional(),vocabularyDirection:z.enum(['word_to_meaning','meaning_to_word']).optional()}).strict());
  if (url==='/api/papers/:id/restore')return toJson(z.object({confirmed:z.literal(true)}).strict());
  if (url==='/api/paper-drafts'&&method==='POST')return toJson(z.object({context:z.string().min(1).max(160),state:paperDraftStateSchema}).strict());
  if (url==='/api/paper-drafts/:id'&&method==='PUT')return toJson(z.object({expectedUpdatedAt:z.string().datetime({offset:true}),state:paperDraftStateSchema}).strict());
  if (/\/ai\/runs\/:id\/paper$/.test(url)) return toJson(ai.aiPaperPlanApplySchema);
  if (/\/ai\/runs\/:id\/apply$/.test(url)) return toJson(ai.applySchema);
  if (url==='/api/attempts/:id/ai-review') return toJson(z.object({questionIds:ai.aiLeafIds.optional(),gradingRequirements:ai.gradingRequirementsSchema.optional()}).strict());
  if (url==='/api/attempts/:id/submit') return toJson(validation.submitAnswersSchema);
  if (url === '/api/attempts/:id' || /\/attempts\/:id\/save$/.test(url)) return toJson(validation.saveAnswersSchema);
  if (/\/attempts\/:id\/(?:review|grade)$/.test(url)) return toJson(validation.scoreSchema);
  if (/\/study\/:id$/.test(url)) return toJson(validation.studySchema);
  if (/\/study\/:id\/review$/.test(url)) return toJson(validation.reviewSchema);
  const schema = pathBodies[url] || (method==='PUT'?pathBodies[url.replace(/\/:id$/,'')]:undefined);
  return schema?toJson(schema):object;
}
/** The registered route catalog is the source of paths. Shared Zod validators
 * supply input shapes; the transform does not add a second runtime validator. */
function documentationSchema(entry:RouteEntry):FastifySchema {
  const {method,url}=entry; const parts=url.split('/').filter(Boolean); const area=parts[1]||'api';
  const label=summaries[area]||area; const list=method==='GET'&&!url.includes('/:')&&['questions','domains','categories','tags','documents','papers','attempts','study','reviews','assets'].includes(area);
  const schema:FastifySchema={...entry.schema,tags:[label],summary:`${method} · ${label}${parts.slice(2).join('/')?` / ${parts.slice(2).join('/')}`:''}`,description:apiCopy.overview.zh,operationId:`${method.toLowerCase()}_${url.replace(/[^a-zA-Z0-9]+/g,'_')}`,response:{200:list?paged(object):object,400:errorSchema,404:errorSchema,409:errorSchema,422:errorSchema,502:errorSchema}};
  const parameters=[...url.matchAll(/:([A-Za-z0-9_]+)/g)].map(match=>match[1]!);
  if(parameters.length)schema.params={type:'object',properties:Object.fromEntries(parameters.map(name=>[name,{type:'string'}])),required:parameters};
  if(list)schema.querystring=toJson(z.object({...paginationFields}));
  if(url==='/api/assets')schema.querystring=toJson(assetListQuerySchema);
  if(url==='/api/papers/:id/preview')schema.querystring=toJson(z.object({page:z.coerce.number().int().min(1).max(100000).optional(),pageSize:z.coerce.number().refine(value=>[5,10,20].includes(value)).optional()}).strict());
  if(url==='/api/papers/:id')schema.querystring=toJson(z.object({summary:z.enum(['true','false']).optional()}).strict());
  if(url==='/api/papers/page')schema.querystring=toJson(paperListPageQuerySchema);
  if(url==='/api/papers/:id/metadata')schema.querystring=toJson(z.object({}).strict());
  const learningQueries:Record<string,z.ZodType>={'/api/learning/summary':learningSummaryQuerySchema,'/api/learning/attempts':learningAttemptsQuerySchema,'/api/learning/questions':learningQuestionsQuerySchema,'/api/learning/contexts':learningContextsQuerySchema,'/api/learning/global/summary':globalLearningSummaryQuerySchema,'/api/learning/global/questions':globalLearningQuestionsQuerySchema};
  if(learningQueries[url])schema.querystring=toJson(learningQueries[url]!);
  if(url==='/api/question-drafts'&&method==='GET')schema.querystring=toJson(questionMaintenance.questionDraftQuerySchema);
  if(url==='/api/questions/:id'&&method==='DELETE')schema.querystring=toJson(questionMaintenance.deleteQuestionSchema);
  if(url==='/api/questions/:id/revisions'&&method==='GET')schema.querystring=toJson(questionMaintenance.questionRevisionQuerySchema);
  if(url==='/api/questions/:id/history')schema.querystring=toJson(questionHistoryQuerySchema);
  if(url==='/api/questions/:id/similar')schema.querystring=toJson(similarQuestionsQuerySchema);
  if(url==='/api/questions/:id/statistics')schema.querystring=toJson(z.object({partId:id.optional()}).strict());
  if(url==='/api/analytics')schema.querystring=toJson(analyticsQuerySchema);
  if(url==='/api/analytics/weekly')schema.querystring=toJson(weeklyQuerySchema);
  if(url==='/api/search')schema.querystring=toJson(searchQuerySchema);
  if(url.startsWith('/api/pdf-index/')){schema.tags=['学习资料'];schema.description+='\n\n'+apiCopy.pdfIndex.zh;if(url.endsWith('/search'))schema.querystring=toJson(pdfSearchQuerySchema);}
  if(url==='/api/review-scheduler/card'&&method==='GET')schema.querystring=toJson(cardQuerySchema);
  if(url==='/api/review-scheduler/queue')schema.querystring=toJson(queueQuerySchema);
  if(url==='/api/maintenance/health')schema.querystring=toJson(z.object({integrity:z.enum(['true','false']).default('false')}).strict());
  if(url==='/api/learning/reset-preview')schema.querystring=toJson(z.object({}).strict());
  if(url==='/api/migrations/database')schema.querystring=toJson(migrationDatabaseQuerySchema);
  if(url==='/api/settings/export')schema.querystring=toJson(configurationExportQuerySchema);
  if(url==='/api/vocabulary'){schema.querystring=toJson(vocabularyQuerySchema);schema.summary='按英语词头查找词义引用';}
  if(url==='/api/vocabulary/prompt-matches')schema.summary='查找同语言使用相同逆向释义提示的词卡';
  if(url==='/api/documents/:id/questions')schema.querystring=toJson(relatedQuestionsQuerySchema);
  if(url==='/api/documents/:id/versions/:versionId')schema.params=toJson(documentSourceParamsSchema);
  if(url==='/api/documents/kinds')schema.querystring=toJson(documentStatusQuerySchema);
  if((url==='/api/documents/:id'||url==='/api/documents/:id/detail')&&method==='GET')schema.querystring=toJson(documentDetailQuerySchema);
  if(url==='/api/documents/:id'&&method==='DELETE')schema.querystring=toJson(documentArchiveQuerySchema);
  if(url==='/api/documents'||url==='/api/documents/page')schema.querystring=toJson(documentListQuerySchema);
  if(url==='/api/questions')schema.querystring=toJson(questionQuerySchema);
  if(['/api/domains','/api/categories','/api/tags'].includes(url))schema.querystring=toJson(taxonomyQuerySchema);
  if(url==='/api/reviews')schema.querystring=toJson(z.object({...paginationFields,questionId:id.optional(),partId:id.optional(),whole:z.enum(['true','false']).optional()}));
  if(url==='/api/paper-drafts')schema.querystring=toJson(z.object({context:z.string().min(1).max(160).optional()}));
  if(url==='/api/document-drafts')schema.querystring=toJson(documentDraftQuerySchema);
  if(url==='/api/attempts')schema.querystring=toJson(z.object({...paginationFields,paperId:id.optional(),source:z.enum(['paper','quick']).optional(),status:z.enum(['in_progress','submitted']).optional()}));
  if(url==='/api/ai/runs')schema.querystring=toJson(aiHistoryQuerySchema);
  if(url==='/api/ai/usage')schema.querystring=toJson(aiHistoryQuerySchema);
  if(url==='/api/packages/import-question')schema.querystring=toJson(z.object({fingerprint:z.string().regex(/^[a-f0-9]{64}$/),index:z.coerce.number().int().nonnegative()}).strict());
  if(url==='/api/learning-plans/week')schema.querystring=toJson(z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict());
  if(url==='/api/ai/document-jobs')schema.querystring=toJson(z.object(paginationFields));
  if(url==='/api/ai/workspace-drafts')schema.querystring=toJson(aiWorkspaceDraftQuerySchema);
  if(url==='/api/question-feedback')schema.querystring=toJson(questionFeedbackQuerySchema);
  if(url==='/api/content-quality/issues'||url==='/api/content-quality/questions')schema.querystring=toJson(quality.qualityIssueQuerySchema);
  if(url==='/api/content-quality/scans'&&method==='GET')schema.querystring=toJson(quality.qualityScanQuerySchema);
  const outputs:Record<string,JsonSchema>={questions:toJson(validation.questionSchema),documents:toJson(validation.documentSchema),domains:toJson(validation.domainSchema),categories:toJson(validation.categorySchema),tags:toJson(validation.tagSchema),papers:paperOutput,attempts:attemptOutput,'paper-drafts':toJson(paperDraftSchema)};
  let success:JsonSchema=outputs[area]||object;
  if(url==='/api/maintenance/health')success=toJson(healthOutputSchema);
  if(url==='/api/migrations/preview')success=toJson(migrationPreviewSchema);
  if(url==='/api/migrations/database')success={type:'string',format:'binary'};
  if(url==='/api/content-exports/preview')success=toJson(contentExportPreviewSchema);
  if(url==='/api/content-exports')success=toJson(contentExportFileSchema);
  if(url==='/api/packages/export')success=toJson(packageFileSchema);
  if(url==='/api/packages/export-preview')success=toJson(exportPreflightSchema);
  if(url==='/api/packages/preview')success=toJson(packagePreviewSchema);
  if(url==='/api/packages/import')success=toJson(packageImportResultSchema);
  if(url==='/api/packages/import-question')success=toJson(validation.questionSchema);
  if(url==='/api/questions/import-preview'||url==='/api/ai/runs/:id/import-preview'||url==='/api/ai/document-jobs/:id/import-preview')success=toJson(importDedupPreviewSchema);
  if(url==='/api/ai/usage')success=toJson(aiUsageStatisticsSchema);
  if(url==='/api/learning-plans/week')success=toJson(z.object({from:z.string(),to:z.string(),timeZone:z.string(),targetMinutes:z.number().nonnegative(),targetSource:z.enum(['explicit','daily_budgets','none']),elapsedSeconds:z.number().nonnegative(),remainingSeconds:z.number().nonnegative(),percent:z.number().nonnegative(),timedSessions:z.number().int().nonnegative(),missingTimeSessions:z.number().int().nonnegative(),inProgressSeconds:z.number().nonnegative(),daily:z.array(z.object({date:z.string(),targetMinutes:z.number().nonnegative(),elapsedSeconds:z.number().nonnegative()})),note:z.string()}).strict());
  if(url==='/api/maintenance/cleanup-preview')success=toJson(cleanupOutputSchema);
  if(url==='/api/maintenance/cleanup')success=toJson(cleanupOutputSchema.extend({ok:z.literal(true)}));
  if(url==='/api/maintenance/reset-preview')success=toJson(resetOutputSchema);
  if(url==='/api/maintenance/reset')success=toJson(resetOutputSchema.extend({ok:z.literal(true)}));
  if(url==='/api/maintenance/compact'||url==='/api/maintenance/reindex')success=toJson(compactOutputSchema);
  if(url==='/api/content-quality/issues'&&method==='GET')success=learningPage(qualityIssueViewOutput);
  if(url==='/api/content-quality/questions'&&method==='GET')success=learningPage(toJson(quality.qualityQuestionGroupSchema));
  if(url==='/api/content-quality/overview'&&method==='GET')success=toJson(quality.qualityOverviewSchema);
  if(url==='/api/content-quality/issues/:id'&&method==='GET')success={type:'object',required:['issue','question','relatedQuestions','feedbacks'],properties:{issue:qualityIssueViewOutput,question:{anyOf:[toJson(validation.questionSchema),{type:'null'}]},relatedQuestions:{type:'array',items:toJson(validation.questionSchema)},feedbacks:{type:'array',items:feedbackViewOutput}}};
  if(url==='/api/content-quality/issues/:id/review-context')success=qualityReviewContextOutput;
  if(url==='/api/content-quality/review-contexts')success={type:'object',required:['items'],properties:{items:{type:'array',items:qualityReviewContextOutput,maxItems:20}}};
  if(url==='/api/content-quality/issues/:id/resolve')success=qualityIssueViewOutput;
  if(url==='/api/content-quality/issues/resolve')success={type:'object',required:['items'],properties:{items:{type:'array',items:qualityIssueViewOutput}}};
  if(url==='/api/content-quality/scans')success=method==='GET'?learningPage(toJson(quality.qualityScanSchema)):toJson(quality.qualityScanSchema);
  if(/^\/api\/content-quality\/scans\/:id(?:\/(?:process|cancel))?$/.test(url))success=toJson(quality.qualityScanSchema);
  if(url==='/api/learning/summary')success=learningSummaryOutput;
  if(url==='/api/learning/attempts')success=learningPage(learningHistoryOutput);
  if(url==='/api/learning/questions')success=learningPage(learningQuestionOutput);
  if(url==='/api/learning/contexts')success=learningPage(learningSummaryOutput);
  if(url==='/api/learning/reset-preview')success=learningResetPreviewOutput;
  if(url==='/api/learning/reset')success={...learningResetPreviewOutput,properties:{...learningResetPreviewOutput.properties,ok:{const:true}}};
  if(url==='/api/learning/global/summary')success=globalLearningSummaryOutput;
  if(url==='/api/learning/global/questions')success=learningPage(globalLearningQuestionOutput);
  if(url==='/api/learning/card-summaries')success={type:'object',required:['items'],properties:{items:{type:'array',items:{type:'object',required:['paperId','counts'],properties:{paperId:{type:'string'},counts:learningSummaryOutput.properties.counts}}}}};
  if(list)success=paged(success);
  if(url==='/api/questions'&&method==='GET')success=(paged(outputs.questions!) as any).anyOf[1];
  if(url==='/api/papers/preview'||url==='/api/papers/:id/preview')success=paperPreviewOutput;
  if(url==='/api/papers/page')success=learningPage(paperListItemOutput);
  if(url==='/api/documents/page')success=learningPage(toJson(validation.documentSchema.omit({bodyMarkdown:true}).extend({excerpt:z.string(),_archived:z.boolean().optional()})));
  if(url==='/api/papers/:id/metadata')success={type:'object',additionalProperties:false,required:['id','title','version','archived'],properties:Object.fromEntries(['id','title','version','archived'].map(key=>[key,paperOutput.properties[key]]))};
  if(url==='/api/question-drafts')success=method==='GET'?learningPage(toJson(z.object({id,questionId:id.nullable(),title:z.string(),baseUpdatedAt:z.string().nullable(),createdAt:z.string(),updatedAt:z.string(),conflict:z.boolean()}).strict())):toJson(questionMaintenance.questionDraftSchema.safeExtend({conflict:z.boolean()}));
  if(url==='/api/question-drafts/:id'&&method!=='DELETE')success=toJson(questionMaintenance.questionDraftSchema.safeExtend({conflict:z.boolean()}));
  if(url==='/api/questions/:id/revisions')success=learningPage(toJson(questionMaintenance.questionRevisionSchema.omit({content:true}).extend({title:z.string()})));
  if(url==='/api/questions/:id/revisions/:revisionId')success=toJson(questionMaintenance.questionRevisionSchema.extend({title:z.string(),diff:z.array(z.object({field:z.string(),before:z.unknown(),after:z.unknown()}))}));
  if(url==='/api/questions/:id/revisions/:revisionId/restore')success=toJson(validation.questionSchema);
  if(url==='/api/questions/:id/statistics')success=questionStatisticsOutput;
  if(url==='/api/questions/:id/history')success=questionHistoryOutput;
  if(url==='/api/questions/metadata')success=toJson(z.object({items:z.array(z.object({id,title:z.string(),type:validation.types,status:z.enum(['published','pending','draft','archived'])})),missingIds:z.array(id)}));
  if(url==='/api/papers/:id/questions/:questionId')success=toJson(validation.snapshotQuestionSchema);
  if(url==='/api/ai/runs')success=paged(aiRunOutput);
  if(/^\/api\/ai\/runs\/:id$/.test(url)||/^\/api\/ai\/(?:explain|grade|import|review|paper-plan|similar-questions|question-edit)$/.test(url))success=aiRunOutput;
  if(url==='/api/questions/:id/similar')success={type:'object',required:['items','total','page','pageSize','query','scope'],properties:{items:{type:'array',items:{type:'object',required:['question','reason','score'],properties:{question:toJson(validation.questionSchema),reason:{type:'string'},score:{type:'number'}}}},total:{type:'integer',minimum:0},page:{type:'integer',minimum:1},pageSize:{type:'integer',minimum:1},query:{type:'string'},scope:{type:'string'}}};
  if(url==='/api/attempts/:id/ai-review')success=aiRunOutput;
  if(url==='/api/ai/test')success={type:'object',required:['ok','message','model'],properties:{ok:{const:true},message:{type:'string'},model:{type:'string'}}};
  if(url==='/api/ai/runs/:id/paper')success={type:'object',properties:{paper:paperOutput,run:aiRunOutput}};
  if(url==='/api/ai/settings')success=toJson(ai.publicAiSettingsSchema);
  if(url==='/api/ai/document-jobs')success=method==='GET'?paged(aiDocumentSummaryOutput):aiDocumentJobOutput;
  if(/^\/api\/ai\/document-jobs\/:id(?:\/(?:plan|generate))?$/.test(url))success=aiDocumentJobOutput;
  if(url==='/api/ai/document-jobs/:id/import')success={type:'object',required:['added','items','job'],properties:{added:{type:'integer'},items:{type:'array',items:toJson(validation.questionSchema)},job:aiDocumentJobOutput}};
  if(url==='/api/question-feedback')success=method==='GET'?paged(questionFeedbackViewOutput):questionFeedbackViewOutput;
  if(url==='/api/question-feedback/:id'||url==='/api/question-feedback/:id/resolve')success=questionFeedbackViewOutput;
  if(url==='/api/question-feedback/summaries')success={type:'object',required:['summaries'],properties:{summaries:object}};
  if(url==='/api/question-feedback/:id/candidates')success={type:'object',required:['feedbackId','sourceCurrent','sourceChanged','items','limit','scope'],properties:{feedbackId:{type:'string'},sourceCurrent:{type:'boolean'},sourceChanged:{type:'boolean'},items:{type:'array',items:object},limit:{type:'integer'},scope:{type:'string'}}};
  if(url==='/api/question-feedback/ai-review')success={type:'object',required:['status','completed','failed','items'],properties:{status:{enum:['completed','partial','failed']},completed:{type:'integer'},failed:{type:'integer'},items:{type:'array',items:object}}};
  if(url==='/api/settings/locale')success=toJson(settingsSchema);
  if(url==='/api/settings')success=method==='GET'?toJson(settingsSchema):{type:'object',properties:{settings:toJson(settingsSchema),retention:{type:'object',properties:{drafts:{type:'integer'},history:{type:'integer'},authoring:{type:'integer'},documentDrafts:{type:'integer'},questionHistory:{type:'integer'},total:{type:'integer'}}}}};
  if(url==='/api/settings/export')success=toJson(configurationSchema);
  if(url==='/api/settings/import/preview')success=toJson(configurationPreviewSchema);
  if(url==='/api/settings/import')success=toJson(configurationImportResultSchema);
  if(url==='/api/health')success={type:'object',properties:{ok:{const:true},application:{const:'noetic-atlas'}}};
  if(url==='/api/vocabulary')success={type:'object',required:['word','matches'],properties:{word:{type:'string'},matches:{type:'array',items:{type:'object',required:['id','title','status'],properties:{id:{type:'string'},title:{type:'string'},status:{enum:['published','pending','draft','archived']}}}}}};
  if(url==='/api/vocabulary/prompt-matches')success={type:'object',additionalProperties:false,required:['total','items'],properties:{total:{type:'integer',minimum:0},items:{type:'array',maxItems:5,items:{type:'object',additionalProperties:false,required:['id','title','headword'],properties:{id:{type:'string'},title:{type:'string'},headword:{type:'string'}}}}}};
  if((url==='/api/documents/:id'||url==='/api/documents/:id/detail')&&method==='GET')success=toJson(validation.documentSchema.extend({contentVersion:validation.documentVersionIdSchema,_archived:z.boolean().optional()}));
  if(url==='/api/documents/:id/versions/:versionId')success=toJson(documentVersionSchema.extend({currentVersionId:validation.documentVersionIdSchema.nullable(),currentTitle:z.string().nullable(),archived:z.boolean()}));
  if(url==='/api/documents/:id/questions')success=learningPage(toJson(z.object({id:validation.id,title:z.string(),type:validation.types,status:z.string(),documentLinks:z.array(validation.documentCitationSchema)})));
  if(url==='/api/ai/document-jobs/:id/link-sources')success={type:'object',required:['job','linked'],properties:{job:aiDocumentJobOutput,linked:{type:'integer',minimum:0},skipped:{type:'integer',minimum:0}}};
  if(url==='/api/pdf-index/jobs')success=method==='GET'?toJson(z.array(pdfJobSchema.omit({lease:true}).extend({cache:pdfCacheSchema.optional()}))):{};
  if(url.startsWith('/api/pdf-index/jobs/')&&method==='POST')success=toJson(pdfJobSchema);
  if(url==='/api/pdf-index/assets/:id/search')success=toJson(z.object({job:pdfJobSchema.omit({lease:true}).nullable(),cache:pdfCacheSchema.nullable(),total:z.number().int(),hits:z.array(z.object({pageNumber:z.number().int(),excerpt:z.string()})),page:z.number().int(),pageSize:z.number().int()}));
  if(url==='/api/documents/kinds')success={type:'array',items:{type:'string'}};
  if(url==='/api/study')success={type:'object',properties:{items:{type:'array',items:object},reviews:{type:'array',items:object}}};
  if(url==='/api/exams/active'||url==='/api/exams/sync')success={type:'object',properties:{attempt:{anyOf:[attemptOutput,{type:'null'}]}}};
  if(url==='/api/papers/:id/attempts'||url==='/api/quick-practice'||/^\/api\/attempts\/:id\/(?:sync|submit|review|reveal|timing)$/.test(url))success=attemptOutput;
  if(url==='/api/papers/:id/drafts'||url==='/api/paper-drafts')success={type:'array',items:url.includes('/drafts')?attemptOutput:toJson(paperDraftSchema)};
  if(area==='document-drafts')success=url.endsWith('/publish')?toJson(validation.documentSchema):method==='GET'?{type:'array',items:toJson(documentDraftSchema)}:toJson(documentDraftSchema);
  if(url.startsWith('/api/ai/workspace-drafts'))success=url==='/api/ai/workspace-drafts'&&method==='GET'?{type:'array',items:toJson(aiWorkspaceDraftSchema)}:toJson(aiWorkspaceDraftSchema);
  if(url==='/api/daily-push')success=dailyOverviewOutput;
  if(url==='/api/daily-push/check')success={type:'object',required:['generated','record','overview'],properties:{generated:{type:'boolean'},record:{anyOf:[dailyRecordOutput,{type:'null'}]},overview:dailyOverviewOutput}};
  if(url==='/api/daily-push/:id/read')success=dailyRecordOutput;
  if(url==='/api/analytics')success=toJson(analyticsReportOutputSchema);
  if(url==='/api/analytics/weekly')success=toJson(weeklyReportOutputSchema);
  if(url==='/api/search')success=toJson(searchResponseOutputSchema);
  if(url==='/api/review-scheduler/card'||url==='/api/review-scheduler/review')success=toJson(reviewCardViewOutputSchema);
  if(url==='/api/review-scheduler/queue')success=toJson(reviewQueueOutputSchema);
  if(url==='/api/review-scheduler/attempts/:id'||url==='/api/review-scheduler/attempts/:id/rating')success=toJson(attemptReviewOutputSchema);
  if(method==='DELETE')success=object;
  schema.response={...(schema.response as Record<string,unknown>),200:success};
  if(url==='/api/focus-sessions'&&method==='GET'){schema.querystring=toJson(z.object({page:paginationFields.page,pageSize:paginationFields.pageSize,paperId:id.optional(),status:z.enum(['in_progress','submitted']).optional()}).strict());success=paged(toJson(focusSummarySchema));}
  if(url==='/api/learning-plans'&&method==='GET'){schema.querystring=toJson(z.object({...paginationFields}).strict());success=paged(learningPlanSummaryOutput);}
  if(url==='/api/learning-plans/:id'&&method==='GET')success=learningPlanDetailOutput;
  if(url==='/api/learning-plans/:id/start'&&method==='POST')success={type:'object',required:['id','kind','resumed'],properties:{id:{type:'string'},kind:{enum:['focus','practice']},resumed:{type:'boolean'}}};
  const body=bodyFor(method,url); if(body)schema.body=body;
  if(method==='POST')schema.response={...(schema.response as Record<string,unknown>),201:success};
  if(url.startsWith('/api/tasks')) {
    schema.tags=['后台任务'];
    if(url==='/api/tasks'&&method==='POST'){
      schema.body=toJson(z.object({operation:z.string(),method:z.enum(['GET','POST']).optional(),body:z.unknown().optional(),steps:z.array(z.unknown()).min(1).max(2000).optional(),title:z.string().max(160).optional(),returnTo:z.string().max(4000).optional()}).strict());
      schema.response={202:{description:apiCopy.taskQueued.zh,type:'object',properties:{id:{type:'string'},status:{type:'string'},total:{type:'integer'}}}};
      schema.description+='\n\n'+apiCopy.taskStart.zh;
    }else if(url==='/api/tasks'&&method==='GET'){
      schema.response={200:{type:'array',items:object}};
      schema.description+='\n\n'+apiCopy.taskList.zh;
    }else if(url.endsWith('/download')){
      schema.response={200:{description:apiCopy.taskDownload.zh,content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}}};
    }
  }
  if(streamingAiRoute(method,url)) {
    schema.headers={type:'object',properties:{accept:{type:'string',description:apiCopy.acceptStream.zh}}};
    schema.description+='\n\n'+apiCopy.aiStream.zh;
    schema.response={...(schema.response as Record<string,unknown>),200:{description:apiCopy.streamResponse.zh,content:{'application/json':{schema:success},'text/event-stream':{schema:{type:'string',description:apiCopy.eventSchema.zh,example:apiCopy.streamExample.zh}}}}};
  }
  if(url.startsWith('/api/settings/import')||url==='/api/settings/export') {
    schema.description+='\n\n'+apiCopy.configuration.zh;
    if(schema.body) (schema.body as JsonSchema).examples=[url.endsWith('/preview')?{data:configurationExample}:{data:configurationExample,fingerprint:'0'.repeat(64),confirmed:true}];
  }
  if(url.startsWith('/api/migrations/')) { schema.tags=['数据迁移']; schema.summary=url.endsWith('/preview')?'预览整体或领域SQLite迁移范围':'下载完整SQLite迁移数据库'; schema.description+='\n\n'+apiCopy.databaseMigration.zh; }
  if(url.startsWith('/api/content-exports')) { schema.tags=['数据迁移']; schema.summary=url.endsWith('/preview')?'预览按领域导出范围与目录计数':'生成领域题库数据包'; schema.description+='\n\n'+apiCopy.contentExport.zh; }
  if(url.startsWith('/api/packages/')) { schema.tags=['数据迁移']; schema.description+='\n\n'+apiCopy.packageManifest.zh; }
  if(url.startsWith('/api/learning/'))schema.description+='\n\n'+apiCopy.learning.zh;
  if(area==='analytics')schema.description+='\n\n'+apiCopy.statistics.zh;
  if(area==='search')schema.description+='\n\n'+apiCopy.search.zh;
  if(area==='review-scheduler'){schema.tags=['自适应复习'];schema.description+='\n\n'+apiCopy.reviewSchedule.zh;}
  if(url.startsWith('/api/learning/global/'))schema.description+='\n\n'+apiCopy.specialSets.zh;
  if(url==='/api/learning/card-summaries')schema.description+='\n\n'+apiCopy.cardCounts.zh;
  if(url==='/api/questions/metadata')schema.description+='\n\n'+apiCopy.questionMetadata.zh;
  if(url==='/api/questions/:id/history'||url==='/api/questions/:id/statistics')schema.description+='\n\n'+apiCopy.questionHistory.zh;
  if(url==='/api/ai/grade'||url==='/api/attempts/:id/ai-review')schema.description+='\n\n'+apiCopy.grading.zh;
  if(url==='/api/attempts/:id/timing')schema.description+='\n\n'+apiCopy.timing.zh;
  if(url==='/api/papers/preview'||url==='/api/papers/:id/preview')schema.description+='\n\n'+apiCopy.setPreview.zh;
  if(url==='/api/papers/:id/restore')schema.description+='\n\n'+apiCopy.restoreSet.zh;
  if(url==='/api/papers/:id/questions/:questionId')schema.description+='\n\n'+apiCopy.snapshot.zh;
  if(url==='/api/papers/:id'&&method==='GET')schema.description+='\n\n'+apiCopy.navigation.zh;
  if(url==='/api/papers/page')schema.description+='\n\n'+apiCopy.setCards.zh;
  if(url==='/api/papers/:id/metadata')schema.description+='\n\n'+apiCopy.setMetadata.zh;
  if(url.includes('/export')||url.endsWith('/content')){schema.description+='\n\n'+apiCopy.download.zh;}
  return schema;
}
const configurationExample = { format:'noetic-atlas-configuration', schemaVersion:1, exportedAt:'2026-10-23T00:00:00.000Z', system:Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([key])=>key!=='id'&&key!=='updatedAt')) };
function baseDocument(){return {components:{schemas:{QuestionInput:toJson(validation.questionSchema),PaperInput:toJson(validation.paperWriteSchema),DocumentInput:toJson(validation.documentSchema),SystemSettings:toJson(settingsSchema),ConfigurationExport:toJson(configurationSchema),ConfigurationPreview:toJson(configurationPreviewSchema),ConfigurationImportResult:toJson(configurationImportResultSchema),PaperDraft:toJson(paperDraftSchema),PaperDraftState:toJson(paperDraftStateSchema),Paper:paperOutput,PaperPreview:paperPreviewOutput,Attempt:attemptOutput,AiRun:aiRunOutput,AiQuestionEditInput:toJson(aiQuestionEditInputSchema),AiQuestionEditResult:toJson(aiQuestionEditResultSchema),AiProgressEvent:aiProgressEvent,AiRecommendationInput:toJson(ai.aiPaperPlanInputSchema),AiRecommendationOutput:toJson(ai.aiPaperPlanOutputSchema),ApiError:errorSchema}},openapi:'3.1.0',info:{title:apiCopy.apiTitle.zh,version:packageInfo.version,description:apiCopy.about.zh},servers:[{url:'/'}]};}
function nativeDocument(routes:RouteEntry[]){
  const paths:Record<string,any>={};
  for(const entry of routes){if(!entry.url.startsWith('/api/')||entry.url.startsWith('/api/docs')||entry.url==='/api/openapi.json'||entry.method==='HEAD')continue;const schema=documentationSchema(entry) as any;const path=entry.url.replace(/:([A-Za-z0-9_]+)/g,'{$1}');const operation:any={tags:schema.tags,summary:schema.summary,operationId:schema.operationId,description:schema.description,parameters:[],responses:Object.fromEntries(Object.entries(schema.response).map(([code,value])=>[code,{description:Number(code)<400?apiCopy.success.zh:apiCopy.failure.zh,content:(value as any).content||{'application/json':{schema:value}}}]))};for(const [where,shape] of [['path',schema.params],['query',schema.querystring],['header',schema.headers]] as const){for(const [name,value] of Object.entries(shape?.properties||{}))operation.parameters.push({in:where,name,required:where==='path'||shape.required?.includes(name)||false,schema:value});}if(schema.body)operation.requestBody={required:true,content:{'application/json':{schema:schema.body}}};(paths[path]||={})[entry.method.toLowerCase()]=operation;}
  return {...baseDocument(),paths};
}
export async function registerApiDocs(
  app: FastifyInstance,
  options: { native?: boolean; locale?: () => Locale } = {},
) {
  const documentFor = (document: object, request: FastifyRequest, reply: FastifyReply) => {
    const language = requestedLanguage(request.query, options.locale);
    reply.header('Content-Language', language).header('Cache-Control', 'no-store');
    return localizedSpec(document, language);
  };
  if (options.native) {
    const routes: RouteEntry[] = [];
    app.addHook('onRoute', (route) => {
      for (const method of Array.isArray(route.method) ? route.method : [route.method])
        routes.push({method, url:route.url, schema:route.schema});
    });
    app.get('/api/openapi.json', async (request, reply) =>
      documentFor(nativeDocument(routes), request, reply));
    return;
  }

  const swagger = (await import('@fastify/swagger')).default;
  const swaggerUi = (await import('@fastify/swagger-ui')).default;
  await app.register(swagger, {
    openapi:baseDocument(),
    transform:({schema, url, route})=>({
      schema:url.startsWith('/api/') && !url.startsWith('/api/docs') && url!=='/api/openapi.json'
        ? documentationSchema({method:Array.isArray(route.method) ? route.method[0]! : route.method,url,schema})
        : {...schema,hide:true},
      url,
    }),
  });
  await app.register(swaggerUi, {
    routePrefix:'/api/docs',
    theme:docsTheme,
    transformStaticCSP:docsCsp,
    uiConfig:{
      docExpansion:'none',deepLinking:true,
      urls:[
        {name:'Auto',url:'/api/openapi.json'},
        {name:'English',url:'/api/openapi.json?lang=en'},
        {name:'简体中文',url:'/api/openapi.json?lang=zh-CN'},
      ],
    },
    staticCSP:true,
    transformSpecification:documentFor,
    // documentFor never mutates the Swagger cache.
    transformSpecificationClone:false,
  });
  app.get('/api/openapi.json', async (request,reply)=>documentFor(app.swagger(), request, reply));
}
