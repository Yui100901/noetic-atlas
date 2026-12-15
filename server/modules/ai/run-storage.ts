import { containsAiMath } from '../../../shared/ai/math.js';
import type { Store } from '../../core/store.js';
import { ApiError, fail, parse } from '../../core/validation.js';
import { validateAssetReferences } from '../assets/service.js';
import { storedCompletedAiRunSchema } from './run-schema.js';

/** Validate before the authoritative write. Callers applying a result use their
 * existing transaction to keep question/attempt changes and AI metadata atomic. */
export function putCompletedAiRun(store: Store, value: unknown) {
  const run = parse(storedCompletedAiRunSchema, value);
  if (!store.database.getRecord('ai_runs', run.id)) {
    try {
      validateAssetReferences(store, run.result);
    } catch (error) {
      if (error instanceof ApiError)
        fail(
          502,
          'AI_INVALID_ASSET',
          'AI 结果引用了不存在或无效的本地图片或附件，未保存本次结果。请补齐素材或要求模型不要引用图片后重试。',
        );
      throw error;
    }
    if (containsAiMath(run.result)) {
      run.mathEnabled = true;
      Object.assign(value as object, { mathEnabled: true });
    }
  }
  store.database.putRecord('ai_runs', run.id, run);
  return run;
}
