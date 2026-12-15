import { focusSessionSignatures } from '../focus-review/retention.js';
import { readOnlyOperation } from '../../http/operation.js';
import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ConfigurationChange, ConfigurationExport, ConfigurationImportResult, ConfigurationPreview } from '../../../shared/models/configuration.js';
import { now, type Store } from '../../core/store.js';
import { fail, parse } from '../../core/validation.js';
import { portableAiSettingsSchema, publicAiSettingsSchema } from '../ai/schema.js';
import { getPublicAiSettings, prepareAiSettings, readPrivateSettings, saveAiSettings, validateAiSettings } from '../ai/settings.js';
import { getSettings, settingsSchema, settingsRetentionPlan, saveSettings } from './service.js';
import { validateDailyPushConfiguration } from '../daily-push/schema.js';

export { portableAiSettingsSchema };
export const configurationSchema = z.object({
  format: z.literal('noetic-atlas-configuration'), schemaVersion: z.literal(1),
  exportedAt: z.string().datetime({ offset: true }),
  system: settingsSchema.omit({ id: true, updatedAt: true }),
  ai: portableAiSettingsSchema.optional(),
}).strict();
export const configurationPreviewInputSchema = z.object({ data: configurationSchema }).strict();
export const configurationImportInputSchema = configurationPreviewInputSchema.extend({
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.literal(true), confirmedRetention: z.literal(true).optional(),
}).strict();
export const configurationExportQuerySchema = z.object({ includeAi: z.enum(['true', 'false']).default('true') }).strict();
export const configurationRetentionSchema = z.object({focusDrafts:z.number().int().nonnegative().optional(),focusHistory:z.number().int().nonnegative().optional(), drafts: z.number().int().nonnegative(), history: z.number().int().nonnegative(), authoring: z.number().int().nonnegative(), total: z.number().int().nonnegative(),questionHistory:z.number().int().nonnegative().optional(),documentDrafts:z.number().int().nonnegative().optional(),questionDrafts:z.number().int().nonnegative().optional(),questionRevisions:z.number().int().nonnegative().optional() }).strict();
const changeSchema = z.object({ key: z.string(), before: z.unknown(), after: z.unknown() }).strict();
export const configurationPreviewSchema = z.object({
  fingerprint: z.string(), systemChanges: z.array(changeSchema), aiChanges: z.array(changeSchema), retention: configurationRetentionSchema,
  warnings: z.array(z.string()), aiKey: z.object({ action: z.enum(['unchanged', 'preserve', 'clear', 'missing']), message: z.string() }).strict(),
}).strict();
export const configurationImportResultSchema = z.object({ settings: settingsSchema, ai: publicAiSettingsSchema, retention: configurationRetentionSchema }).strict();

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  return JSON.stringify(value);
}
function changes(before: Record<string, unknown>, after: Record<string, unknown>): ConfigurationChange[] {
  return Object.keys(after).filter(key => canonical(before[key]) !== canonical(after[key])).map(key => ({ key, before: before[key], after: after[key] }));
}
function systemFields(store: Store): ConfigurationExport['system'] {
  const { id: _id, updatedAt: _stamp, ...fields } = getSettings(store);
  return fields;
}
type PortableAi = NonNullable<ConfigurationExport['ai']>;
function aiFields(store: Store): PortableAi {
  const { hasKey: _key, updatedAt: _stamp, modelId, fallbacks, ...fields } = getPublicAiSettings(store);
  // Keep old single-model exports readable and reject unexpected fields at both levels.
  return parse(portableAiSettingsSchema, {
    ...fields,
    ...(fallbacks?.length || (modelId && modelId !== 'primary') ? { modelId: modelId ?? 'primary' } : {}),
    ...(fallbacks?.length ? { fallbacks: fallbacks.map(({ hasKey: _hasKey, ...model }) => model) } : {}),
  });
}

// Configuration imports replace the whole chain. In a legacy file the primary
// has a fixed identity and there are no backup destinations to retain.
function importedAi(input: PortableAi) {
  return { ...input, modelId: input.modelId ?? 'primary', fallbacks: input.fallbacks ?? [] };
}

export function exportConfiguration(store: Store, includeAi = true): ConfigurationExport {
  const data: ConfigurationExport = { format: 'noetic-atlas-configuration', schemaVersion: 1, exportedAt: now(), system: systemFields(store), ...(includeAi ? { ai: aiFields(store) } : {}) };
  if (data.ai) validateAiSettings(importedAi(data.ai));
  validateDailyPushConfiguration(store, data.system.dailyPush);
  return parse(configurationSchema, data);
}

export function previewConfiguration(store: Store, raw: unknown): ConfigurationPreview {
  const data = parse(configurationSchema, raw);
  validateDailyPushConfiguration(store, data.system.dailyPush);
  const currentAi = readPrivateSettings(store);
  const retention = settingsRetentionPlan(store, { ...getSettings(store), ...data.system }).retention;
  const incomingAi = data.ai && importedAi(data.ai);
  const nextAi = incomingAi && prepareAiSettings(currentAi, incomingAi);
  const keyCount = (settings: typeof currentAi) =>
    Number(Boolean(settings.key)) + (settings.fallbacks?.filter(model => model.key).length ?? 0);
  const preserved = nextAi ? keyCount(nextAi) : 0;
  const cleared = nextAi ? keyCount(currentAi) - preserved : 0;
  const action: ConfigurationPreview['aiKey']['action'] = !nextAi ? 'unchanged' : cleared ? 'clear' : preserved ? 'preserve' : 'missing';
  const messages: Record<typeof action, string> = {
    unchanged: '文件不包含 AI 配置，本机 AI 配置和密钥保持不变。',
    preserve: `模型配置标识与服务端点相同，保留本机已有的 ${preserved} 份密钥。配置文件不包含密钥。`,
    clear: `模型配置被移除或服务端点发生变化，将清除 ${cleared} 份旧密钥，保留 ${preserved} 份匹配的密钥。请按新服务需要重新填写。`,
    missing: '配置文件不包含密钥，本机目前也没有可保留的密钥。',
  };
  const warnings: string[] = [];
  if (retention.total) warnings.push(`导入后将按保留规则清理 ${retention.total} 条记录，必须另行确认。`);
  if (cleared) warnings.push(messages.clear);
  if (nextAi?.enabled) {
    const backups = nextAi.fallbacks?.filter(model => model.enabled) ?? [];
    if (backups.length) warnings.push('导入后将启用自动降级。主模型不可用时，同一份资料可能发送到备用服务，请核对端点和顺序。');
    if (!nextAi.key || backups.some(model => !model.key))
      warnings.push('导入后有启用的 AI 模型没有密钥。免密钥的本地服务可直接使用，其他服务请先补充密钥，再手动测试连接。');
  }
  // Include the imported payload, both preference versions and every affected
  // record. Same-count replacements or edits must invalidate an old preview too.
  const fingerprint = createHash('sha256').update(canonical({
    data, system: getSettings(store), ai: currentAi,
    attempts: store.all('attempts').sort((a, b) => a.id.localeCompare(b.id)),
    paperDrafts: store.all('paper_drafts').sort((a, b) => a.id.localeCompare(b.id)),
    focusSessions:focusSessionSignatures(store),
    documentDrafts: store.all('document_drafts').sort((a, b) => a.id.localeCompare(b.id)),
    questionMaintenance: ['question_drafts','question_revisions'].map(table => ({table,records:store.database.all(store.database.query.selectFrom(table as 'question_drafts' | 'question_revisions').select('id').select(store.database.recordFingerprint('data').as('fingerprint')).orderBy('id'))})),
    questionHistory:store.all('question_history').sort((a,b)=>a.id.localeCompare(b.id)),
  })).digest('hex');
  return {
    fingerprint, systemChanges: changes(systemFields(store), data.system), aiChanges: incomingAi ? changes(importedAi(aiFields(store)), incomingAi) : [],
    retention: { ...retention, authoring: retention.authoring || 0 }, warnings, aiKey: { action, message: messages[action] },
  };
}

export function importConfiguration(store: Store, raw: unknown): ConfigurationImportResult {
  const input = parse(configurationImportInputSchema, raw);
  return store.transaction(() => {
    const plan = previewConfiguration(store, input.data);
    if (input.fingerprint !== plan.fingerprint) fail(409, 'CONFIGURATION_PREVIEW_STALE', '配置或学习记录在预览后已变化，请重新预览后确认');
    if (plan.retention.total && !input.confirmedRetention) fail(409, 'RETENTION_CONFIRMATION_REQUIRED', '导入此配置会清理超出保留上限的记录，请单独确认', plan.retention);
    const saved = saveSettings(store, { ...getSettings(store), ...input.data.system }, { confirmedRetention: input.confirmedRetention, expectedRetention: plan.retention });
    const ai = input.data.ai ? saveAiSettings(store, importedAi(input.data.ai)) : getPublicAiSettings(store);
    return { settings: saved.settings, ai, retention: plan.retention };
  });
}

export function registerConfigurationRoutes(app: FastifyInstance, store: Store) {
  app.get('/api/settings/export', async request => {
    const query = parse(configurationExportQuerySchema, request.query);
    return exportConfiguration(store, query.includeAi === 'true');
  });
  app.post('/api/settings/import/preview', { ...readOnlyOperation, bodyLimit: 1024 * 1024 }, async request => {
    const { data } = parse(configurationPreviewInputSchema, request.body);
    return previewConfiguration(store, data);
  });
  app.post('/api/settings/import', { bodyLimit: 1024 * 1024 }, async request => importConfiguration(store, request.body));
}
