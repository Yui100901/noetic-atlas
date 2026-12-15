import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AI_SETTINGS } from '../../shared/ai/ai.js';
import {
  moveModel,
  newFallback,
  settingsDraft,
  settingsInput,
} from '../../web/features/ai/ai-settings-state.js';

test('AI settings keep the global switch and credentials attached to the right models after promotion', () => {
  const draft = settingsDraft({
    ...DEFAULT_AI_SETTINGS,
    sendImages: true,
    model: 'original',
    baseUrl: 'https://primary.example',
    hasKey: true,
  });
  const first = {
    ...newFallback(),
    model: 'first',
    baseUrl: 'https://one.example',
    key: ' test-one ',
  };
  const second = {
    ...newFallback(),
    model: 'second',
    baseUrl: 'https://two.example',
    clearKey: true,
  };
  const models = [...draft.models, first, second];
  const sorted = moveModel(models, 2, 1);
  const input = settingsInput({ ...draft, models: moveModel(sorted, 2, 0) });
  assert.equal(input.enabled, false);
  assert.equal(input.sendImages, true);
  assert.equal(input.modelId, first.modelId);
  assert.equal(input.key, 'test-one');
  assert.deepEqual(
    input.fallbacks?.map(({ modelId, model, key, clearKey, enabled }) => [
      modelId,
      model,
      key,
      clearKey,
      enabled,
    ]),
    [
      ['primary', 'original', undefined, false, true],
      [second.modelId, 'second', undefined, true, true],
    ],
  );
  assert.ok(!JSON.stringify(input).includes('hasKey'));
  assert.equal(models[0].model, 'original');
  assert.equal(models[1], first);
});

test('promoting a new model on an empty installation leaves the blank backup disabled', () => {
  const draft = settingsDraft(DEFAULT_AI_SETTINGS);
  const model = { ...newFallback(), model: 'first', baseUrl: 'https://one.example' };
  const models = moveModel([...draft.models, model], 1, 0);
  assert.equal(models[0], model);
  assert.equal(models[1].enabled, false);
  assert.equal(settingsInput({ ...draft, models: models.slice(0, 1) }).fallbacks?.length, 0);
});
