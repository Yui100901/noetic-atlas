import {
  DEFAULT_AI_SETTINGS,
  type AiFallbackModel,
  type AiSettings,
  type AiSettingsInput,
} from '../../../shared/ai/ai';

export type ModelDraft = AiFallbackModel & { key: string; clearKey: boolean };

export function newFallback(): ModelDraft {
  return {
    modelId: crypto.getRandomValues(new Uint32Array(4)).join('-'),
    enabled: true,
    baseUrl: '',
    model: '',
    supportsImages: false,
    timeoutSeconds: DEFAULT_AI_SETTINGS.timeoutSeconds,
    maxTokens: DEFAULT_AI_SETTINGS.maxTokens,
    hasKey: false,
    key: '',
    clearKey: false,
  };
}

// Keep credentials on the model, even when it changes position or becomes primary.
export function settingsDraft(settings: AiSettings) {
  const {
    enabled,
    sendImages,
    updatedAt,
    fallbacks = [],
    modelId = 'primary',
    ...primary
  } = settings;
  const models: ModelDraft[] = [{ ...primary, modelId, enabled: true }, ...fallbacks].map(
    (model) => ({ ...model, key: '', clearKey: false }),
  );
  return { enabled, sendImages, updatedAt, models };
}

export type SettingsDraft = ReturnType<typeof settingsDraft>;

export function settingsInput({ models, ...global }: SettingsDraft): AiSettingsInput {
  const [{ enabled: _alwaysEnabled, ...primary }, ...fallbacks] = models.map(
    ({ hasKey: _private, key, ...fields }) => ({
      ...fields,
      ...(key.trim() ? { key: key.trim() } : {}),
    }),
  );
  return { ...global, ...primary, fallbacks };
}

export function moveModel(models: ModelDraft[], from: number, to: number) {
  const next = models.slice();
  const [model] = next.splice(from, 1);
  // A blank primary on a new installation must not become an active backup.
  if (to === 0 && (!next[0].baseUrl.trim() || !next[0].model.trim()))
    next[0] = { ...next[0], enabled: false };
  next.splice(to, 0, model);
  return next;
}
