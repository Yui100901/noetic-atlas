import { z } from 'zod';
import { MAX_AI_FALLBACKS } from '../../../shared/ai/ai.js';

const modelId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const model = z
  .object({
    modelId,
    enabled: z.boolean(),
    baseUrl: z.string().trim().max(2000),
    model: z.string().trim().max(200),
    supportsImages: z.boolean(),
    timeoutSeconds: z.number().int().min(5).max(180),
    maxTokens: z.number().int().min(256).max(32000),
  })
  .strict();

// Portable files never accept credentials or flags that affect local keys.
export const portableAiSettingsSchema = model.extend({
  modelId: modelId.optional(),
  sendImages: z.boolean(),
  fallbacks: z.array(model).max(MAX_AI_FALLBACKS).optional(),
});

export const publicAiSettingsSchema = portableAiSettingsSchema.extend({
  updatedAt: z.string().datetime({ offset: true }),
  hasKey: z.boolean(),
  fallbacks: z
    .array(model.extend({ hasKey: z.boolean() }))
    .max(MAX_AI_FALLBACKS)
    .optional(),
});

const credentials = {
  key: z
    .string()
    .trim()
    .max(8000)
    .refine((v) => !/[\r\n]/.test(v), '密钥不能包含换行')
    .optional(),
  clearKey: z.boolean().optional(),
};
const validKeyAction = (value: { key?: string; clearKey?: boolean }) =>
  !(value.clearKey && value.key);
const keyConflict = '不能同时设置与清空密钥';
const writableModel = model.extend(credentials).refine(validKeyAction, keyConflict);
export const aiSettingsSchema = portableAiSettingsSchema
  .extend({
    ...credentials,
    updatedAt: publicAiSettingsSchema.shape.updatedAt.optional(),
    fallbacks: z.array(writableModel).max(MAX_AI_FALLBACKS).optional(),
  })
  .refine(validKeyAction, keyConflict);
