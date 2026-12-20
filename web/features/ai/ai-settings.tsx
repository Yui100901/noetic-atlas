import { tr } from '../../shared/i18n/locale';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Sparkles, Trash2, Unplug } from 'lucide-react';
import { request, send, useResource } from '../../shared/lib/api';
import type { AiSettingsView } from './ai-api';
import { ErrorNotice, Field, Loading, useApp } from '../../shared/ui/components';
import { MAX_AI_FALLBACKS } from '../../../shared/ai/ai';
import {
  moveModel,
  newFallback,
  settingsDraft,
  settingsInput,
  type ModelDraft,
  type SettingsDraft,
} from './ai-settings-state';
import './ai.css';
import './ai-settings.css';
import { AiProgressPanel, aiFailureMessage, useAiProgress } from './ai-progress';

export interface AiSettingsStatus {
  dirty: boolean;
  busy: boolean;
}
export function AiSettingsForm({
  active = true,
  refreshToken,
  onStatusChange,
}: {
  active?: boolean;
  refreshToken?: string;
  onStatusChange?: (status: AiSettingsStatus) => void;
} = {}) {
  const progress = useAiProgress();
  const resource = useResource<AiSettingsView>('/api/ai/settings');
  const { toast, reload } = useApp();
  const [externalSettings, setExternalSettings] = useState<AiSettingsView | null>(null);
  const [form, setForm] = useState<SettingsDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState<{ message: string; model: string }>();
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    // Only initialize here. A late read must not reset an input entered between
    // updating the resource baseline and running this passive effect.
    const saved = resource.data;
    if (saved) setForm((current) => current || settingsDraft(saved));
  }, [resource.data]);
  const savedDraft = resource.data && settingsDraft(resource.data);
  const dirty = !!form && !!savedDraft && JSON.stringify(form) !== JSON.stringify(savedDraft);
  const latest = useRef({ dirty, busy, stamp: form?.updatedAt });
  latest.current = { dirty, busy, stamp: form?.updatedAt };
  useEffect(() => {
    onStatusChange?.({ dirty, busy });
  }, [dirty, busy, onStatusChange]);
  useEffect(() => {
    if (!active || !resource.data) return;
    let cancelled = false;
    const requestedStamp = latest.current.stamp;
    void request<AiSettingsView>('/api/ai/settings')
      .then((value) => {
        if (cancelled || latest.current.busy) return;
        // Saving or explicitly adopting an external version invalidates a
        // previously started read, even if that read finishes after the save.
        if (latest.current.stamp !== requestedStamp && latest.current.stamp !== value.updatedAt)
          return;
        if (latest.current.dirty) {
          if (latest.current.stamp !== value.updatedAt) setExternalSettings(value);
        } else {
          resource.setData(value);
          setForm(settingsDraft(value));
          setExternalSettings(null);
        }
      })
      .catch(() => {
        /* Initial loading and save present actionable failures. */
      });
    return () => {
      cancelled = true;
    };
  }, [active, refreshToken, !!resource.data, resource.setData]);
  const discard = () => {
    const saved = externalSettings || resource.data;
    if (!saved || busy) return;
    resource.setData(saved);
    setForm(settingsDraft(saved));
    setExternalSettings(null);
    setError('');
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || busy) return;
    if (externalSettings) {
      setError(
        tr(
          'AI 配置已由导入或其他操作更新。当前输入已保留，请放弃 AI 修改以载入最新值，再重新编辑。',
        ),
      );
      return;
    }
    setBusy(true);
    setError('');
    setConnection(undefined);
    try {
      const result = await send<AiSettingsView>('/api/ai/settings', 'PUT', settingsInput(form));
      resource.setData(result);
      setForm(settingsDraft(result));
      setExternalSettings(null);
      reload();
      toast(tr('AI辅助配置已保存'));
    } catch (err) {
      setError(aiFailureMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setTesting(true);
    setBusy(true);
    setError('');
    setConnection(undefined);
    try {
      const result = await progress.run<{ ok: boolean; message: string; model: string }>(
        '/api/ai/test',
        {},
      );
      setConnection(result);
    } catch {
      // The progress panel already displays the request failure or cancellation.
    } finally {
      setBusy(false);
      setTesting(false);
    }
  };
  if (resource.loading) return <Loading />;
  if (resource.error || !form)
    return <ErrorNotice message={resource.error || tr('配置读取失败')} retry={resource.refresh} />;
  const { models } = form;
  const updateModels = (models: ModelDraft[]) => setForm({ ...form, models });
  return (
    <form className="ai-tools form-stack ai-settings-form" onSubmit={save}>
      <section className="card settings-section ai-settings-panel ui-stack">
        <div className="list-toolbar">
          <div>
            <h2>
              <Sparkles size={18} /> {tr('AI辅助')}
            </h2>
            <p className="muted">
              {tr(
                '接入兼容 OpenAI Chat Completions 的服务。仅在主动运行 AI 操作时发送所选题目、参考解析或作答。',
              )}
            </p>
          </div>
          <div className="action-row">
            <button
              className="button"
              disabled={busy || (!dirty && !externalSettings)}
              type="button"
              onClick={discard}
            >
              {tr('放弃 AI 修改')}
            </button>
            <button className="button primary" disabled={busy} type="submit">
              <Save size={15} />
              {busy && !testing ? tr('正在保存…') : tr('保存 AI 配置')}
            </button>
          </div>
        </div>
        {error && <ErrorNotice message={error} />}{' '}
        {externalSettings && (
          <div className="notice warning" role="status">
            {tr('AI 配置已更新，当前输入仍保留。请放弃 AI 修改以载入最新值，再重新编辑。')}
          </div>
        )}{' '}
        <div className="check-row">
          <label>
            <input
              disabled={busy}
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            {tr('开启 AI 辅助功能')}
          </label>
          <label>
            <input
              disabled={busy}
              type="checkbox"
              checked={form.sendImages}
              onChange={(e) => setForm({ ...form, sendImages: e.target.checked })}
            />
            {tr('允许发送题目中的本地图片')}
          </label>
        </div>
        <div>
          <h3>{tr('模型优先级')}</h3>
          <p className="ai-request-note">
            {tr(
              '优先请求主模型。额度不足、网络中断或服务暂不可用时，按顺序尝试已启用的备用模型。 备用服务可能收到同一份资料并产生费用，请仅启用可信服务。',
            )}
          </p>
        </div>
        {models.map((model, index) => {
          const saved = savedDraft?.models.find((item) => item.modelId === model.modelId);
          const title = index === 0 ? tr('主模型') : tr('备用模型 {0}', index);
          const change = (patch: Partial<ModelDraft>) =>
            updateModels(models.map((item) => (item === model ? { ...model, ...patch } : item)));
          const fields = (
            <ModelFields
              model={model}
              busy={busy}
              required={index === 0 ? form.enabled : model.enabled}
              saved={saved}
              change={change}
            />
          );
          return (
            <section className="ai-model" key={model.modelId} aria-label={title}>
              <div className="ai-model-heading">
                <strong>
                  {title}
                  {index > 0 && model.model && ` · ${model.model}`}
                </strong>
                {index > 0 && (
                  <div className="action-row">
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={model.enabled}
                        disabled={busy}
                        onChange={(e) => change({ enabled: e.target.checked })}
                      />
                      {tr('启用')}
                    </label>
                    <button
                      type="button"
                      className="button"
                      disabled={busy || !model.enabled}
                      onClick={() => updateModels(moveModel(models, index, 0))}
                    >
                      {tr('设为主模型')}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={tr('上移{0}', title)}
                      title={tr('上移')}
                      disabled={busy || index === 1}
                      onClick={() => updateModels(moveModel(models, index, index - 1))}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={tr('下移{0}', title)}
                      title={tr('下移')}
                      disabled={busy || index === models.length - 1}
                      onClick={() => updateModels(moveModel(models, index, index + 1))}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button danger-text"
                      aria-label={tr('移除{0}', title)}
                      title={tr('移除')}
                      disabled={busy}
                      onClick={() => updateModels(models.filter((item) => item !== model))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </div>
              {index === 0 ? (
                fields
              ) : (
                <details
                  open={!saved}
                  onInvalidCapture={(event) => {
                    event.currentTarget.open = true;
                  }}
                >
                  <summary>{tr('连接参数{0}', model.baseUrl && ` · ${model.baseUrl}`)}</summary>
                  {fields}
                </details>
              )}
            </section>
          );
        })}
        <div className="action-row">
          <button
            type="button"
            className="button"
            disabled={busy || models.length - 1 >= MAX_AI_FALLBACKS}
            onClick={() => updateModels([...models, newFallback()])}
          >
            <Plus size={15} />
            {tr('添加备用模型')}
          </button>
          <small className="muted">
            {models.length - 1} / {MAX_AI_FALLBACKS}
          </small>
        </div>
        <p className="ai-request-note">
          {tr(
            '仅在允许发送本地图片且主模型支持图片输入时发送图片。带图请求会跳过不支持图片的备用模型。 图片缺失时，AI 审核不会自动通过。凭据保存在本机数据库，请妥善保管完整 SQLite 副本。',
          )}
        </p>
        <AiProgressPanel value={progress.progress} cancel={progress.cancel} />
        {connection && (
          <div className="notice success" role="status">
            <span>{connection.message || tr('连接成功')}</span>
            {connection.model && <span> {tr('· 响应模型为 {0}', connection.model)}</span>}
          </div>
        )}
        <div className="ai-actions">
          <button className="button" disabled={busy} type="button" onClick={() => void test()}>
            <Unplug size={15} />
            {tr('测试已保存的配置')}
          </button>
          <a className="button" href="#/sharing?tab=import">
            {tr('AI 整理题目')}
          </a>
        </div>
        <p className="muted">
          {tr('先保存再测试。测试会按优先级发送简短请求，任一模型成功后即停止。')}
        </p>
      </section>
    </form>
  );
}

function ModelFields({
  model,
  busy,
  required,
  saved,
  change,
}: {
  model: ModelDraft;
  busy: boolean;
  required: boolean;
  saved?: ModelDraft;
  change: (patch: Partial<ModelDraft>) => void;
}) {
  const changedEndpoint = saved?.hasKey && saved.baseUrl !== model.baseUrl.trim();
  return (
    <div className="ui-stack">
      <div className="form-grid">
        <Field
          label={tr('API 端点 / Base URL')}
          hint={tr(
            '填写服务根地址或以 /v1 结尾的地址。HTTP 会明文发送内容和凭据，建议远程服务使用 HTTPS。',
          )}
        >
          <input
            disabled={busy}
            required={required}
            type="url"
            maxLength={2000}
            value={model.baseUrl}
            onChange={(e) => change({ baseUrl: e.target.value, key: '' })}
            placeholder="https://api.example.com/v1"
            autoComplete="off"
          />
        </Field>
        <Field label={tr('模型名称')}>
          <input
            disabled={busy}
            required={required}
            maxLength={200}
            value={model.model}
            onChange={(e) => change({ model: e.target.value })}
            placeholder={tr('服务提供方的模型 ID')}
          />
        </Field>
        <Field
          label="API Key / Token"
          hint={
            changedEndpoint
              ? tr('只有请求端点相同时才保留原凭据。如新服务需要鉴权，请填写对应凭据。')
              : model.hasKey
                ? tr('已保存凭据。留空保留，填写新值替换。界面不会读取原值。')
                : tr('尚未保存凭据；无鉴权的本地服务可以留空。')
          }
        >
          <input
            disabled={busy}
            type="password"
            maxLength={8000}
            value={model.key}
            onChange={(e) => {
              change({ key: e.target.value, clearKey: false });
            }}
            autoComplete="new-password"
            placeholder={
              !changedEndpoint && model.hasKey
                ? tr('•••••••• 已保存（留空保留）')
                : tr('输入 Key 或 Token')
            }
          />
        </Field>
        <Field label={tr('请求超时（秒）')}>
          <input
            disabled={busy}
            type="number"
            required
            min="5"
            max="180"
            value={model.timeoutSeconds}
            onChange={(e) => change({ timeoutSeconds: Number(e.target.value) })}
          />
        </Field>
        <Field
          label={tr('最大输出 Token')}
          hint={tr('默认 16384，按模型支持的范围设置单次输出上限。')}
        >
          <input
            disabled={busy}
            type="number"
            required
            min="256"
            max="32000"
            value={model.maxTokens}
            onChange={(e) => change({ maxTokens: Number(e.target.value) })}
          />
        </Field>
      </div>
      <div className="check-row">
        <label>
          <input
            disabled={busy}
            type="checkbox"
            checked={model.clearKey}
            onChange={(e) => {
              change({ clearKey: e.target.checked, key: '' });
            }}
          />
          {tr('保存时清除已有凭据')}
        </label>
        <label>
          <input
            disabled={busy}
            type="checkbox"
            checked={model.supportsImages}
            onChange={(e) => change({ supportsImages: e.target.checked })}
          />
          {tr('模型支持图片输入')}
        </label>
      </div>
    </div>
  );
}
