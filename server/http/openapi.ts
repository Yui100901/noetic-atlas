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
import type { FastifyInstance, FastifySchema } from 'fastify';
import { z } from 'zod';
import { DEFAULT_SETTINGS } from '../../shared/models/settings.js';
import * as validation from '../core/validation.js';
import { settingsSchema } from '../modules/settings/service.js';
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
  { type: 'object', required: ['type','text'], properties: { type: { const: 'delta' }, text: { type: 'string', description: '模型生成的答案片段，不包含模型的私有推理内容。结构化结果须等待 result 事件验证完成。' } } },
  { type: 'object', required: ['type','result'], properties: { type: { const: 'result' }, result: object } },
  { type: 'object', required: ['type','error'], properties: { type: { const: 'error' }, error: { type: 'object', required: ['code','message'], properties: { code: { type: 'string' }, message: { type: 'string' }, statusCode: { type: 'integer' } } } } },
] };
const streamingAiRoute = (method: string, url: string) => method === 'POST' && (/^\/api\/ai\/(?:test|explain|grade|import|review|paper-plan|similar-questions|question-edit)$/.test(url) || /^\/api\/ai\/document-jobs\/:id\/(?:plan|generate)$/.test(url) || url === '/api/attempts/:id/ai-review' || url === '/api/question-feedback/ai-review');
const id = validation.id;
const toJson = (schema: z.ZodType): JsonSchema => { const {$schema: _schema,...result} = z.toJSONSchema(schema,{io:'input',unrepresentable:'any'}) as JsonSchema; return result; };
const paged = (item: JsonSchema): JsonSchema => ({ anyOf: [{type:'array',items:item},{type:'object',required:['items','total','page','pageSize'],properties:{items:{type:'array',items:item},total:{type:'integer'},page:{type:'integer'},pageSize:{type:'integer'}}}] });
const dailyProgressOutput:JsonSchema={type:'object',required:['status','totalQuestions','answeredQuestions','answeredPoints','totalPoints','percent','omittedQuestions','pendingGradingCount','resumeAttemptId','resultAttemptId','submittedAt','historyAvailable','detailsAvailable'],properties:{status:{enum:['not_started','in_progress','submitted','completed','unavailable']},...Object.fromEntries(['totalQuestions','answeredQuestions','omittedQuestions','pendingGradingCount'].map(key=>[key,{type:'integer',minimum:0}])),...Object.fromEntries(['answeredPoints','totalPoints','percent'].map(key=>[key,{type:'number',minimum:0}])),resumeAttemptId:{type:['string','null']},resultAttemptId:{type:['string','null']},submittedAt:{type:['string','null']},historyAvailable:{type:'boolean'},detailsAvailable:{type:'boolean'}},description:'已答题目的满分覆盖，非实际得分；提交、漏答及主观待判分别表示。'};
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
aiDocumentJobOutput.properties.taxonomyUnavailable = { type: 'boolean', description: '旧任务分类或标签失效，新增题目与新保存的资料不自动归类' };
aiDocumentSummaryOutput.required = aiDocumentJobOutput.required.filter((key: string) => Object.hasOwn(aiDocumentSummaryOutput.properties,key));
const questionFeedbackViewOutput = toJson(questionFeedbackSchema.extend({ sourceAvailable: z.boolean(), sourceChanged: z.boolean() }));
const paperOutput: JsonSchema = {type:'object',properties:{...toJson(validation.paperInputSchema).properties,id:{type:'string'},questionCount:{type:'integer'},answerCount:{type:'integer'},version:{type:'integer'},archived:{type:'boolean'},createdAt:{type:'string',format:'date-time'},updatedAt:{type:'string',format:'date-time'},scoring:toJson(validation.storedScoringSchema),questions:{type:'array',items:{...object,description:'ExamQuestion：题干、选项、难度与分值；交卷前不含参考答案'}}}};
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
const globalLearningQuestionOutput:JsonSchema={...learningQuestionOutput,required:['key','question','origins','snapshotSource','wrongCount'],properties:{...learningQuestionOutput.properties,key:{type:'string'},snapshotSource:{enum:['attempt','library']},origins:{type:'array',description:'完整来源，不截断；错题为各仍错来源的最新已判错误，收藏/复习为当前成员关系及各来源最新历史。',items:learningOriginOutput}}};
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
  const schema:FastifySchema={...entry.schema,tags:[label],summary:`${method} · ${label}${parts.slice(2).join('/')?` / ${parts.slice(2).join('/')}`:''}`,description:'由当前已注册接口在启动时自动生成。输入结构来自共用校验器；ID引用、版本冲突、计分和内容规则由服务继续校验。写操作仅限同源请求；此本地服务默认不提供多用户鉴权。',operationId:`${method.toLowerCase()}_${url.replace(/[^a-zA-Z0-9]+/g,'_')}`,response:{200:list?paged(object):object,400:errorSchema,404:errorSchema,409:errorSchema,422:errorSchema,502:errorSchema}};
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
  if(url.startsWith('/api/pdf-index/')){schema.tags=['学习资料'];schema.description+=' PDF全文索引由前台PDF.js任务逐页提交，搜索仅查询派生FTS。扫描件返回needs_ocr；运行租约可取消、暂停及恢复。';if(url.endsWith('/search'))schema.querystring=toJson(pdfSearchQuerySchema);}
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
      schema.response={202:{description:'任务已进入设备队列',type:'object',properties:{id:{type:'string'},status:{type:'string'},total:{type:'integer'}}}};
      schema.description+=' 操作必须在允许的列表中。教材总结和生成支持使用 steps 分块提交；其他操作使用 body。';
    }else if(url==='/api/tasks'&&method==='GET'){
      schema.response={200:{type:'array',items:object}};
      schema.description+=' 返回任务状态摘要，不包含输入、结果文件或模型输出片段。';
    }else if(url.endsWith('/download')){
      schema.response={200:{description:'下载已经完成的二进制结果',content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}}};
    }
  }
  if(streamingAiRoute(method,url)) {
    schema.headers={type:'object',properties:{accept:{type:'string',description:'默认 application/json；Web/桌面传 text/event-stream 可实时接收执行阶段、答案片段和最终结果。'}}};
    schema.description+=' AI 流式模式：Accept: text/event-stream，逐帧 data: JSON + 两次换行；事件为 status、delta、result 或 error，注释心跳应忽略。result 仅在结构校验、版本校验与服务端写入成功后发送；delta 尚未验证，不代表已保存。流已建立时错误通过 error 事件的 statusCode/code/message 返回；建立流之前仍可能返回正常 HTTP 错误。取消或断开连接会中止模型请求，未完成的结果不保存。Android 使用同进程进度通道并等待 JSON 与本地持久化完成，不走 HTTP SSE。';
    schema.response={...(schema.response as Record<string,unknown>),200:{description:'默认 JSON；可通过 Accept 请求执行进度事件流。',content:{'application/json':{schema:success},'text/event-stream':{schema:{type:'string',description:'每个 data 帧的 JSON 遵循 AiProgressEvent；仅 result 是完整验证后的结果。',example:'data: {"type":"status","stage":"preparing","message":"正在准备 AI 任务"}\n\ndata: {"type":"result","result":{}}\n\n'}}}}};
  }
  if(url.startsWith('/api/settings/import')||url==='/api/settings/export') {
    schema.description+=' 独立配置迁移只处理常规偏好与可选 AI 非敏感设置，不含题目、笔记或 API 密钥。先 POST import/preview，再携带 fingerprint 与 confirmed:true 导入；若预览将清理历史/草稿，还须 confirmedRetention:true。配置或作答记录变化后须重新预览。更换服务端点会清除旧密钥，同端点保留本机密钥。';
    if(schema.body) (schema.body as JsonSchema).examples=[url.endsWith('/preview')?{data:configurationExample}:{data:configurationExample,fingerprint:'0'.repeat(64),confirmed:true}];
  }
  if(url.startsWith('/api/migrations/')) { schema.tags=['数据迁移']; schema.summary=url.endsWith('/preview')?'预览整体或领域SQLite迁移范围':'下载完整SQLite迁移数据库'; schema.description+=' domainIds为空表示整体迁移，否则保留指定领域及相关完整历史和必要引用。导出必须携带最新预览fingerprint，源数据变化返回409。数据库下载返回application/vnd.sqlite3二进制，包含学习记录、作答、草稿及AI分析历史，清除AI密钥。导出只处理独立副本。'; }
  if(url.startsWith('/api/content-exports')) { schema.tags=['数据迁移']; schema.summary=url.endsWith('/preview')?'预览按领域导出范围与目录计数':'生成领域题库数据包'; schema.description+=' 只读领域内容导出。domainIds为空只预览目录，build必须携带同scope的expectedFingerprint。两种组织方式都返回一个ZIP，包内manifest.json决定迁移或分享用途，按清单整包导入。combined合并去重，per_domain在包内按领域分片。响应dataBase64为ZIP字节。'; }
  if(url.startsWith('/api/packages/')) { schema.tags=['数据迁移']; schema.description+=' ZIP根目录manifest.json描述包用途、分片与SHA256。导入先预览，再携带fingerprint确认，可信迁移需confirmedTrusted，超限清理需confirmedRetention。'; }
  if(url.startsWith('/api/learning/'))schema.description+=' 学习记录按题集或随机练习来源隔离。错误状态、必要题目快照及来源摘要独立于整卷历史保留；按交卷时间取最近已判结果，未判主观题不覆盖已有判定。历史已清理时historyAvailable=false，不提供失效的复盘链接。收藏属于整题，组合小题独立掌握、笔记与复习。读取只加载当前页正文，不写入缓存。重置学习进度另需预览指纹与显式确认，保留收藏、笔记、历史成绩和草稿。';
  if(area==='analytics')schema.description+=' 只读学习统计，按配置时区的提交日期和复习日期归属。真实已答次数、去重知识项、漏答、未判与旧记录未知状态分开；正确率为正确/(正确+部分正确+错误)，无已判时为null。时长仅汇总实际答过且具有计时记录的提交，包含可能的停留时间。周报周一至周日；本周对比上周相同已过时段。历史裁剪保留学习摘要，主动重置后不借旧卷面重新灌入统计。';
  if(area==='search')schema.description+=' 统一检索题目、题集、资料、学习笔记、领域、分类和标签，NFKC规范化并忽略大小写，多词取交集，SQL特殊字符按字面匹配。counts为所有类型命中量，total为当前类型，totalAll为总量。默认排除归档及未发布题目，可显式包含待审核和草稿题；不检索未保存草稿、历史回答、AI配置或密钥。PDF仅元数据，Markdown可检索正文，题目答案解析仅用于匹配不返回原文。分页结果仅返回安全文本摘要，空词返回空结果；搜索派生索引可按需维护但不修改业务记录。考试期间受统一访问锁定。';
  if(area==='review-scheduler'){schema.tags=['自适应复习'];schema.description+=' FSRS-6调度，固定ts-fsrs 5.4.2；按原题、小题和词汇方向独立记录。默认复习目标90%，参数变更影响之后的事件。客观真实已答自动评级，主观判定后安排；漏答、未判、旧重置记录不推进。again/hard/good/easy为回忆质量，与掌握程度独立。手动新复习requestId幂等，作答评级更正重放原事件，不增加复习次数；GET预览和队列不建卡、不写入日期。暂停排除到期队列，dueAt:null清除手工改期恢复算法日期。';}
  if(url.startsWith('/api/learning/global/'))schema.description+=' 特殊题集是只读聚合视图，不创建实体题集。全部错题按原题和叶题合并，来源A答对不会清除来源B仍错的题；展示最近错误快照，完整origins记录各仍错来源及历史版本。全部收藏/待复习覆盖未入集或未练习的存活原题，展示当前内容，origins保留当前题集成员关系及各来源最近保留作答，无关联来源标记library。';
  if(url==='/api/learning/card-summaries')schema.description+=' 只读批量统计，最多100个不重复题集ID，返回顺序与请求一致。已删除题集按保留历史统计；完全不存在的ID返回零计数。';
  if(url==='/api/questions/metadata')schema.description+=' 只读批量查询题目元数据，最多50000个唯一题号；按输入顺序返回 id/title/type/status，含待审核与归档题。不存在的题号列入 missingIds，不查询题干、答案、笔记。';
  if(url==='/api/questions/:id/history'||url==='/api/questions/:id/statistics')schema.description+=' 单题统计仅计入真正填写并提交的作答，整卷漏答与草稿不计。正确、部分正确、错误、未判分别统计；answered为四类总和。组合题可按partId查小题，未指定时汇总整组。详情默认每个叶题保留最近10次，maxQuestionHistory可配置，0关闭详情保留；整卷仍保留时共享原回答，整卷裁剪前只归档仍在单题保留范围内的完整快照。详情裁剪不清累计统计或整卷。重置进度后旧详情标beforeReset，不参与重置后的统计。unknown表示旧内容已清理且不能确认是否实际填写，不计入answered。history传summary=false时省略累计统计且不执行统计查询，适用于侧栏已经单独读取statistics的页面。';
  if(url==='/api/ai/grade'||url==='/api/attempts/:id/ai-review')schema.description+=' gradingRequirements为可选本次判题覆盖（最多10000字符）；省略时继承已提交作答冻结的要求，或指定题集版本的要求；显式空字符串取消本次额外要求。实际使用要求与题目、参考解析及作答一起发送，并写入AI结果，原题不受影响。结果verdict为correct/partial/incorrect；计分题与建议分数一致，不计分题仍返回判定。结果须经用户显式应用才改变作答、单题统计和错题状态。旧无分数且无明确判定的分析标记requiresRegrade，须重新判题后应用。';
  if(url==='/api/attempts/:id/timing')schema.description+=' 普通练习累计活跃时长，GET不会启动或推进计时。resume需带当前expectedSessionId（首次为null），checkpoint/pause的elapsedMilliseconds为本session从零开始的单调累计毫秒；重复、过期checkpoint及旧session暂停不会重复计时。考试保持绝对截止时间，不支持此接口。';
  if(url==='/api/papers/preview'||url==='/api/papers/:id/preview')schema.description+=' 全卷创作预览：questions仅导航元数据，previewQuestions仅本页完整题干、参考答案、解析及有效判题标准；inheritedGradingRequirements仅本页原标准，questionVersions为全卷源题版本。随机保存传previewQuestionIds与expectedQuestionVersions锁定预览选题，原题修改或不再符合筛选时409，绝不静默重新抽题。';
  if(url==='/api/papers/:id/restore')schema.description+=' 恢复前确认所有成员原题已审核发布且题集非空。首次恢复且未经编辑的旧集合无分题集按原顺序重新读取已审核题目，保持无分数并产生新版本；其他题集保留原快照、版本和分值。恢复均不改写历史作答。';
  if(url==='/api/papers/:id/questions/:questionId')schema.description+=' 返回这份题集保存的单题快照与解析，含组合题公共材料；不从当前题库替换历史内容。';
  if(url==='/api/papers/:id'&&method==='GET')schema.description+=' summary=true 仅返回答题导航所需信息，省略题干、选项与材料正文，适用于大型题集浏览。';
  if(url==='/api/papers/page')schema.description+=' 题集卡片专用分页接口，数据库筛选、计数并仅解码当前页；说明最多1000字符，不包含成员题号、快照、筛选条件或逐题分值表。按更新时间降序、原始插入次序稳定排序。archived=true表示包含已归档；越界页收敛到最后一页。';
  if(url==='/api/papers/:id/metadata')schema.description+=' 仅按ID查询题集是否存在及名称、归档状态和版本，不展开题目或计算分值。';
  if(url.includes('/export')||url.endsWith('/content')){schema.description+=' 文件导出可能按格式返回Markdown、PDF或二进制；JSON导出返回完整封包。';}
  return schema;
}
const configurationExample = { format:'noetic-atlas-configuration', schemaVersion:1, exportedAt:'2026-10-23T00:00:00.000Z', system:Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([key])=>key!=='id'&&key!=='updatedAt')) };
function baseDocument(){return {components:{schemas:{QuestionInput:toJson(validation.questionSchema),PaperInput:toJson(validation.paperWriteSchema),DocumentInput:toJson(validation.documentSchema),SystemSettings:toJson(settingsSchema),ConfigurationExport:toJson(configurationSchema),ConfigurationPreview:toJson(configurationPreviewSchema),ConfigurationImportResult:toJson(configurationImportResultSchema),PaperDraft:toJson(paperDraftSchema),PaperDraftState:toJson(paperDraftStateSchema),Paper:paperOutput,PaperPreview:paperPreviewOutput,Attempt:attemptOutput,AiRun:aiRunOutput,AiQuestionEditInput:toJson(aiQuestionEditInputSchema),AiQuestionEditResult:toJson(aiQuestionEditResultSchema),AiProgressEvent:aiProgressEvent,AiRecommendationInput:toJson(ai.aiPaperPlanInputSchema),AiRecommendationOutput:toJson(ai.aiPaperPlanOutputSchema),ApiError:errorSchema}},openapi:'3.1.0',info:{title:'认知星图 · Noetic Atlas API',version:packageInfo.version,description:'运行时自动生成的本地学习站API。AI密钥仅用于请求服务商，不进入文档、AI记录与分享包。交互文档在本机运行，可直接试用接口。'},servers:[{url:'/'}]};}
function nativeDocument(routes:RouteEntry[]){
  const paths:Record<string,any>={};
  for(const entry of routes){if(!entry.url.startsWith('/api/')||entry.url.startsWith('/api/docs')||entry.url==='/api/openapi.json'||entry.method==='HEAD')continue;const schema=documentationSchema(entry) as any;const path=entry.url.replace(/:([A-Za-z0-9_]+)/g,'{$1}');const operation:any={tags:schema.tags,summary:schema.summary,operationId:schema.operationId,description:schema.description,parameters:[],responses:Object.fromEntries(Object.entries(schema.response).map(([code,value])=>[code,{description:Number(code)<400?'成功':'请求失败',content:(value as any).content||{'application/json':{schema:value}}}]))};for(const [where,shape] of [['path',schema.params],['query',schema.querystring],['header',schema.headers]] as const){for(const [name,value] of Object.entries(shape?.properties||{}))operation.parameters.push({in:where,name,required:where==='path'||shape.required?.includes(name)||false,schema:value});}if(schema.body)operation.requestBody={required:true,content:{'application/json':{schema:schema.body}}};(paths[path]||={})[entry.method.toLowerCase()]=operation;}
  return {...baseDocument(),paths};
}
export async function registerApiDocs(app:FastifyInstance,options:{native?:boolean}={}) {
  const routes:RouteEntry[]=[];
  app.addHook('onRoute', route=>{for(const method of Array.isArray(route.method)?route.method:[route.method])routes.push({method,url:route.url,schema:route.schema});});
  if(options.native){app.get('/api/openapi.json',async()=>nativeDocument(routes));return;}
  const swagger=(await import('@fastify/swagger')).default;const swaggerUi=(await import('@fastify/swagger-ui')).default;
  await app.register(swagger,{openapi:baseDocument(),transform:({schema,url,route})=>({schema:url.startsWith('/api/')&&!url.startsWith('/api/docs')&&url!=='/api/openapi.json'?documentationSchema({method:Array.isArray(route.method)?route.method[0]!:route.method,url,schema}):{...schema,hide:true},url})});
  await app.register(swaggerUi,{routePrefix:'/api/docs',uiConfig:{docExpansion:'none',deepLinking:true},staticCSP:true});
  app.get('/api/openapi.json',async()=>app.swagger());
}
