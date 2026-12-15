import {
  DEFAULT_AI_SETTINGS,
  type AiSettings,
  type AiSettingsInput,
  type PrivateAiSettings,
} from '../../../shared/ai/ai.js';
import { nextStamp, type Store } from '../../core/store.js';
import { fail } from '../../core/validation.js';
import { completionEndpoint } from './provider.js';

export function readPrivateSettings(store: Store): PrivateAiSettings {
  const record = store.database.getRecord<PrivateAiSettings>('ai_settings', 'local');
  const { hasKey: _unused, fallbacks: _fallbacks, ...defaults } = DEFAULT_AI_SETTINGS;
  return record || { ...defaults, key: '' };
}

export function getPublicAiSettings(store: Store): AiSettings {
  const { key, fallbacks, ...settings } = readPrivateSettings(store);
  return {
    ...settings,
    hasKey: Boolean(key),
    ...(fallbacks && {
      fallbacks: fallbacks.map(({ key, ...model }) => ({ ...model, hasKey: Boolean(key) })),
    }),
  };
}

export function redactAiKeys(settings: PrivateAiSettings): PrivateAiSettings {
  return {
    ...settings,
    key: '',
    ...(settings.fallbacks && {
      fallbacks: settings.fallbacks.map((model) => ({ ...model, key: '' })),
    }),
  };
}

export function validateAiSettings(input: AiSettingsInput) {
  const ids = new Set<string>();
  for (const entry of [input, ...(input.fallbacks || [])]) {
    const id = entry.modelId ?? 'primary';
    if (ids.has(id)) fail(400, 'AI_DUPLICATE_MODEL_ID', '模型配置标识不能重复');
    ids.add(id);
    if (entry.baseUrl) completionEndpoint(entry.baseUrl);
    if (entry.enabled && (!entry.baseUrl || !entry.model))
      fail(400, 'AI_CONFIG_REQUIRED', '请为启用的模型填写 API 地址和模型名称');
  }
}

/** Share the exact same key matching between the import preview and the write.
 * An omitted key follows its id across promotions, but never to a new endpoint. */
export function prepareAiSettings(
  previous: PrivateAiSettings,
  input: AiSettingsInput,
): PrivateAiSettings {
  if (input.updatedAt && input.updatedAt !== previous.updatedAt)
    fail(409, 'AI_SETTINGS_VERSION_CONFLICT', 'AI 配置已被修改，请刷新后保存');
  const { fallbacks = previous.fallbacks, modelId = previous.modelId, ...fields } = input;
  validateAiSettings({ ...fields, modelId, fallbacks });
  const saved = new Map(
    [previous, ...(previous.fallbacks || [])].map((entry) => [entry.modelId ?? 'primary', entry]),
  );
  function withKey<
    T extends { baseUrl: string; modelId?: string; key?: string; clearKey?: boolean },
  >({ clearKey, key, ...entry }: T) {
    const old = saved.get(entry.modelId ?? 'primary');
    const sameEndpoint =
      old &&
      (old.baseUrl === entry.baseUrl ||
        (old.baseUrl &&
          entry.baseUrl &&
          completionEndpoint(old.baseUrl) === completionEndpoint(entry.baseUrl)));
    return { ...entry, key: clearKey ? '' : (key ?? (sameEndpoint ? old.key : '')) };
  }
  return {
    ...withKey({ ...fields, ...(modelId && { modelId }) }),
    ...(fallbacks && { fallbacks: fallbacks.map((entry) => withKey(entry)) }),
    updatedAt: nextStamp(previous.updatedAt),
  };
}

/** Input must first pass aiSettingsSchema (or the credential-free import schema). */
export function saveAiSettings(store: Store, input: AiSettingsInput): AiSettings {
  const next = prepareAiSettings(readPrivateSettings(store), input);
  store.database.putRecord('ai_settings', 'local', next);
  return getPublicAiSettings(store);
}
