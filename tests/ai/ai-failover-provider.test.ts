import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { requestAiJson, type PrivateAiSettings } from '../../server/modules/ai/provider.js';
import { configureAiTransport, type AiTransportRequest } from '../../shared/ai/ai-transport.js';
import type {
  AiExecutionContext,
  AiProgressUpdate,
  AiTelemetryEvent,
} from '../../shared/ai/ai-progress.js';

function model(name: string, enabled = true) {
  return {
    modelId: name,
    model: name,
    baseUrl: `https://${name}.example/v1`,
    enabled,
    key: `private-${name}`,
    supportsImages: true,
    maxTokens: 1024,
    timeoutSeconds: 10,
  };
}
function settings(...fallbacks: ReturnType<typeof model>[]): PrivateAiSettings {
  return { ...model('first'), sendImages: true, updatedAt: new Date().toISOString(), fallbacks };
}
const run = (
  config: PrivateAiSettings,
  context?: AiExecutionContext,
  images: { label: string; url: string }[] = [],
) =>
  requestAiJson(
    config,
    'test',
    {},
    { text: 'private-input' },
    z.object({ ok: z.literal(true) }),
    images,
    context,
  );
const success = {
  status: 200,
  body: JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
};
const frame = (content: string, finish_reason: string | null = null) =>
  'data: ' + JSON.stringify({ choices: [{ delta: { content }, finish_reason }] }) + '\n\n';
function stream(options: AiTransportRequest, body: string, status = 200) {
  options.onChunk!(new TextEncoder().encode(body), { status, contentType: 'text/event-stream' });
  return { status, body: '', streamed: true };
}

test('each request starts at the primary, skips disabled and text-only fallbacks and stops on success', async (t) => {
  t.after(() => configureAiTransport());
  const backup = { ...model('backup'), maxTokens: 3000, timeoutSeconds: 7, key: '' };
  const config = settings(
    model('off', false),
    { ...model('text'), supportsImages: false },
    backup,
    model('last'),
  );
  const calls: unknown[] = [];
  configureAiTransport(async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push([
      url,
      body.model,
      options.headers.Authorization,
      body.max_tokens,
      options.timeoutMs,
      body.messages[1].content[2].image_url.url,
    ]);
    if (calls.length === 1) return { status: 429, body: '' };
    return success;
  });
  const images = [{ label: '图', url: 'data:image/png;base64,YQ==' }];
  await run(config, undefined, images);
  await run(config, undefined, images);
  const first = [
    'https://first.example/v1/chat/completions',
    'first',
    'Bearer private-first',
    1024,
    10000,
    images[0].url,
  ];
  assert.deepEqual(calls, [
    first,
    ['https://backup.example/v1/chat/completions', 'backup', undefined, 3000, 7000, images[0].url],
    first,
  ]);
});

test('network errors, timeout, quota and provider outages fall through in configured order', async (t) => {
  t.after(() => configureAiTransport());
  const telemetry: AiTelemetryEvent[] = [],
    updates: AiProgressUpdate[] = [];
  const config = settings(
    ...['second', 'third', 'fourth', 'fifth', 'sixth'].map((name) => model(name)),
  );
  configureAiTransport(async (_url, options) => {
    switch (JSON.parse(options.body).model) {
      case 'first':
        throw Error('private-network-error');
      case 'second':
        throw Error('AI_TIMEOUT');
      case 'third':
        return {
          status: 200,
          body: JSON.stringify({
            error: { code: 'insufficient_quota', message: 'private-message' },
          }),
        };
      case 'fourth':
        return { status: 402, body: 'private-balance' };
      case 'fifth':
        return { status: 503, body: 'private-body' };
      default:
        return success;
    }
  });
  assert.deepEqual(
    await run(config, {
      emit: (event) => updates.push(event),
      telemetry: (event) => telemetry.push(event),
    }),
    { ok: true },
  );
  assert.deepEqual(
    telemetry.filter((e) => e.type === 'provider_start').map((e) => e.model),
    ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'],
  );
  assert.deepEqual(
    telemetry.filter((e) => e.type === 'provider_end').map((e) => e.code),
    [
      'AI_CONNECTION_FAILED',
      'AI_TIMEOUT',
      'AI_PROVIDER_ERROR',
      'AI_PROVIDER_ERROR',
      'AI_PROVIDER_ERROR',
      undefined,
    ],
  );
  assert.equal(
    updates.filter((e) => e.type === 'status' && e.stage === 'model_fallback').length,
    5,
  );
  assert.doesNotMatch(JSON.stringify({ telemetry, updates }), /private-/);
});

test('exhaustion reports the last failure and number attempted, without response details', async (t) => {
  t.after(() => configureAiTransport());
  let calls = 0;
  configureAiTransport(async () => ({ status: ++calls === 1 ? 401 : 408, body: 'private-error' }));
  await assert.rejects(run(settings(model('off', false), model('second'))), {
    code: 'AI_PROVIDER_ERROR',
    message: /^(?!.*private).*2 个模型.*408/,
  });
  assert.equal(calls, 2);
});

test('cancelling during a switch prevents the next request', async (t) => {
  t.after(() => configureAiTransport());
  const controller = new AbortController();
  let calls = 0;
  configureAiTransport(async () => {
    calls++;
    return { status: 503, body: '' };
  });
  await assert.rejects(
    run(settings(model('second')), {
      signal: controller.signal,
      emit(e) {
        if (e.type === 'status' && e.stage === 'model_fallback') controller.abort();
      },
    }),
    { code: 'AI_CANCELLED' },
  );
  assert.equal(calls, 1);
});

test('ineligible responses never resubmit material to another provider', async (t) => {
  t.after(() => configureAiTransport());
  const cases = [
    [400, { error: { code: 'invalid_request_error' } }, 'AI_PROVIDER_ERROR'],
    [403, { error: { code: 'content_policy_violation' } }, 'AI_REFUSED'],
    [200, { choices: [{ finish_reason: 'length' }] }, 'AI_OUTPUT_TRUNCATED'],
    [200, { choices: [{ message: { refusal: 'private' } }] }, 'AI_REFUSED'],
    [200, { choices: [{ message: { content: 'broken' } }] }, 'AI_INVALID_JSON'],
    [200, { choices: [{ message: { content: '{"ok":false}' } }] }, 'AI_INVALID_OUTPUT'],
  ] as const;
  for (const [status, value, code] of cases) {
    let calls = 0;
    configureAiTransport(async () => {
      calls++;
      return { status, body: JSON.stringify(value) };
    });
    await assert.rejects(run(settings(model('second'))), { code });
    assert.equal(calls, 1);
  }
});

test('streaming compatibility retry stays on the same provider before quota and interrupted streams switch', async (t) => {
  t.after(() => configureAiTransport());
  const calls: unknown[] = [];
  const events: AiProgressUpdate[] = [];
  configureAiTransport(
    async (_url, options) => {
      const { model, stream_options } = JSON.parse(options.body);
      calls.push([model, !!stream_options]);
      switch (calls.length) {
        case 1:
          return stream(options, '{"error":{"message":"Unsupported stream_options"}}', 400);
        case 2:
          return stream(options, '{"error":{"message":"余额不足 private-balance"}}', 400);
        case 3:
          return stream(
            options,
            frame('partial') + 'data: {"error":{"type":"rate_limit_exceeded"}}\n\n',
          );
        case 4:
          return stream(options, frame('more partial'));
        default:
          return stream(options, frame('{"ok":true}', 'stop'));
      }
    },
    { streaming: true },
  );
  assert.deepEqual(
    await run(settings(model('second'), model('third'), model('fourth')), {
      emit: (e) => events.push(e),
    }),
    { ok: true },
  );
  assert.deepEqual(calls, [
    ['first', true],
    ['first', false],
    ['second', true],
    ['third', true],
    ['fourth', true],
  ]);
  assert.deepEqual(
    events.map((e) => (e.type === 'delta' ? e.text : e.stage)),
    [
      'model_start',
      'model_fallback',
      'partial',
      'model_fallback',
      'more partial',
      'model_fallback',
      '{"ok":true}',
    ],
  );
  assert.doesNotMatch(JSON.stringify(events), /private-/);
});
