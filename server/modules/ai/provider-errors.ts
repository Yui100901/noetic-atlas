import { ApiError, fail } from '../../core/validation.js';

/** Only upstream availability failures may trigger another submission. The
 * public error code alone cannot distinguish a network EOF from a token limit,
 * or exhausted quota from an invalid request. */
export class ModelUnavailable extends ApiError {}

const httpReasons = new Map([
  [401, '鉴权失败'],
  [402, '余额或额度不足'],
  [403, '无访问权限'],
  [404, '端点或模型不存在'],
  [408, '模型请求超时'],
  [429, '请求限流或额度不足'],
]);

// Compatible services sometimes use HTTP 400 or even 200 for quota failures.
// Inspect only the error envelope, never generated answer text. No provider
// strings are attached to exceptions, progress updates or history.
export function providerError(error: unknown, status?: number): never {
  const fields = error && typeof error === 'object' ? (error as Record<string, unknown>) : {};
  const code = [fields.code, fields.type, fields.status]
    .filter((value) => typeof value === 'string' || typeof value === 'number')
    .join(' ')
    .toLowerCase();
  const message =
    typeof error === 'string' ? error : typeof fields.message === 'string' ? fields.message : '';
  if (
    /content[_ -]?(filter|policy)|safety|moderation|responsibleaipolicyviolation|内容审核|敏感内容/i.test(
      code + ' ' + message,
    )
  )
    fail(422, 'AI_REFUSED', '模型拒绝了本次任务，请调整资料后重试');

  let reason = status && httpReasons.get(status);
  if (status && status >= 500 && status < 600) reason = '模型服务内部异常';
  if (
    !reason &&
    /insufficient[ _-](quota|balance|credit|funds)|quota[ _-](exceeded|exhausted)|exceeded your current quota|billing_hard_limit_reached|arrearage|rate[ _-]limit|余额不足|额度不足|配额不足|欠费/i.test(
      code + ' ' + message,
    )
  )
    reason = '请求限流或额度不足';
  if (
    !reason &&
    /\b(401|402|403|404|408|429|5\d\d|server_error|overloaded_error|model_not_found|model_unavailable|service_unavailable|resource_exhausted|invalid_api_key|authentication_error)\b/.test(
      code,
    )
  )
    reason = '模型服务不可用';

  const summary = status ? `模型服务返回 HTTP ${status}` : '模型服务未完成本次请求';
  if (reason)
    throw new ModelUnavailable(502, 'AI_PROVIDER_ERROR', `${summary}（${reason}），未保存本次结果`);
  return fail(502, 'AI_PROVIDER_ERROR', `${summary}，请检查请求内容与服务配置`);
}

export function httpProviderError(status: number, body: string): never {
  let error: unknown = body;
  try {
    const envelope = JSON.parse(body);
    error = envelope?.error ?? envelope;
  } catch {
    // Some gateways send plain text.
  }
  return providerError(error, status);
}
