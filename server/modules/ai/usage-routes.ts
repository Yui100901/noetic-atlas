import type { FastifyInstance } from 'fastify';
import type { Store } from '../../core/store.js';
import { parse } from '../../core/validation.js';
import { aiHistoryQuerySchema, aiHistorySelection } from './history.js';
import { aiProviderAttemptSchema } from './audit-schema.js';
import { aiUsageSummarySchema } from './usage-schema.js';
import {
  AI_TOKEN_FIELDS,
  addAiUsage,
  attemptAiUsage,
  emptyAiUsage,
  type AiUsageSummary,
  type AiUsageStatistics,
} from '../../../shared/ai/usage.js';

const attemptLog = aiProviderAttemptSchema.array().max(200);

// Older or capped logs may lack model names or some early calls. Split a record
// only when the breakdown accounts for the entire authoritative run summary.
function usageByAttempt(raw: string | null, summary: AiUsageSummary) {
  if (!raw) return;
  try {
    const attempts = attemptLog.parse(JSON.parse(raw));
    if (attempts.length !== summary.calls || !attempts.every((a) => a.model && a.provider)) return;
    const calls = attempts.map((a) => ({
      model: a.model!,
      provider: a.provider!,
      usage: attemptAiUsage(a.usage, a.usageFinal),
    }));
    const total = calls.reduce((sum, call) => addAiUsage(sum, call.usage), emptyAiUsage());
    if (
      total.reportedCalls === summary.reportedCalls &&
      total.completeCalls === summary.completeCalls &&
      AI_TOKEN_FIELDS.every((field) => total[field] === summary[field])
    )
      return calls;
  } catch {
    // Incomplete diagnostics must not make history statistics unavailable.
  }
}

/** Select diagnostic metadata only. Large model result bodies never need to be
 * materialized just to count tokens; pagination does not limit the summary. */
export function aiUsageStatistics(
  store: Store,
  input: Parameters<typeof aiHistorySelection>[1],
): AiUsageStatistics {
  const db = store.database,
    x = db.expressions;
  const calls = x.nestedField<number | null>('data', ['diagnostics', 'providerCalls']);
  const rows = db.all(
    aiHistorySelection(store, input).select([
      x.field<string>('data', 'kind').as('kind'),
      x.field<string>('data', 'model').as('model'),
      x.field<string>('data', 'status').as('status'),
      x.nestedField<string | null>('data', ['diagnostics', 'provider']).as('provider'),
      x.nestedField<string | null>('data', ['diagnostics', 'usage']).as('usage'),
      calls.as('calls'),
      (eb) =>
        eb
          .case()
          .when(calls, '>', 1)
          .then(x.nestedField<string>('data', ['diagnostics', 'attempts']))
          .else(null)
          .end()
          .as('attempts'),
    ]),
  );
  const groups = new Map<string, AiUsageStatistics['groups'][number]>();
  const report: AiUsageStatistics = {
    runs: 0,
    failedRuns: 0,
    cancelledRuns: 0,
    unknownCallRuns: 0,
    usage: emptyAiUsage(),
    groups: [],
  };
  for (const row of rows) {
    const kind = row.kind;
    let usage: AiUsageSummary | undefined;
    try {
      const parsed = aiUsageSummarySchema.safeParse(
        typeof row.usage === 'string' ? JSON.parse(row.usage) : row.usage,
      );
      if (parsed.success) usage = parsed.data;
    } catch {
      /* Legacy or corrupt metadata is unknown, never a zero-token success. */
    }
    const unknownCallRun =
      !usage &&
      !(typeof row.calls === 'number' && Number.isSafeInteger(row.calls) && row.calls > 0);
    usage ||= { ...emptyAiUsage(), calls: unknownCallRun ? 0 : row.calls! };
    const entries = usageByAttempt(row.attempts, usage) ?? [
      { provider: row.provider || 'unknown', model: row.model || 'unknown', usage },
    ];
    const counted = new Set<string>();
    for (const { provider, model, usage: contribution } of entries) {
      const key = JSON.stringify([provider, model, kind]);
      const group = groups.get(key) || {
        provider,
        model,
        kind,
        runs: 0,
        unknownCallRuns: 0,
        usage: emptyAiUsage(),
      };
      if (!counted.has(key)) {
        group.runs++;
        group.unknownCallRuns += Number(unknownCallRun);
        counted.add(key);
      }
      group.usage = addAiUsage(group.usage, contribution);
      groups.set(key, group);
    }
    report.runs++;
    report.unknownCallRuns += Number(unknownCallRun);
    report.failedRuns += Number(row.status === 'failed');
    report.cancelledRuns += Number(row.status === 'cancelled');
    report.usage = addAiUsage(report.usage, usage);
  }
  report.groups = [...groups.values()].sort(
    (a, b) => b.runs - a.runs || a.model.localeCompare(b.model) || a.kind.localeCompare(b.kind),
  );
  if (report.unknownCallRuns && report.usage.reportedCalls) report.usage.status = 'partial';
  for (const group of report.groups)
    if (group.unknownCallRuns && group.usage.reportedCalls) group.usage.status = 'partial';
  return report;
}
export function registerAiUsageRoutes(app: FastifyInstance, store: Store) {
  app.get('/api/ai/usage', async (request) =>
    aiUsageStatistics(store, parse(aiHistoryQuerySchema, request.query)),
  );
}
