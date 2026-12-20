import { createContext, useContext, useState, type ReactNode } from 'react';
import { Languages } from 'lucide-react';
import { DEFAULT_LOCALE, type Locale, type SystemSettings } from '../../../shared/models/settings';
import { send } from '../lib/api';
import { applyLocale, locale, prepareLocale, tr } from './locale';
import { useLocale } from './use-locale';
import './language.css';

const LanguageContext = createContext({
  busy: false,
  change: (_value: Locale) => {},
});

export function LanguageProvider({
  children,
  onSave,
  onError,
}: {
  children: ReactNode;
  onSave: (settings: SystemSettings) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function change(value: Locale) {
    if (busy || value === locale()) return;
    setBusy(true);
    try {
      // Fetch the offline bundle before persisting a language we might not be able to display.
      await prepareLocale(value);
      const saved = await send<SystemSettings>('/api/settings/locale', 'PUT', { locale: value });
      await applyLocale(saved.locale, true);
      onSave(saved);
    } catch (error) {
      onError(tr('无法切换界面语言，请重试。') + ' ' + (error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <LanguageContext.Provider value={{ busy, change }}>{children}</LanguageContext.Provider>;
}

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const current = useLocale();
  const { busy, change } = useContext(LanguageContext);
  const target = current === 'en' ? DEFAULT_LOCALE : 'en';
  if (compact)
    return (
      <button
        className="language-toggle"
        type="button"
        disabled={busy}
        aria-busy={busy}
        lang={target}
        aria-label={target === 'en' ? 'Switch to English' : '切换为简体中文'}
        title={target === 'en' ? 'Switch to English' : '切换为简体中文'}
        onClick={() => change(target)}
      >
        <Languages aria-hidden="true" size={17} />
        <span>{target === 'en' ? 'EN' : '中文'}</span>
      </button>
    );
  return (
    <label className="language-picker">
      <span className="field-label">
        <Languages size={16} aria-hidden="true" />
        {tr('界面语言')}
      </span>
      <select
        value={current}
        onChange={(event) => change(event.target.value as Locale)}
        disabled={busy}
        aria-busy={busy}
      >
        <option lang="zh-CN" value="zh-CN">
          简体中文
        </option>
        <option lang="en" value="en">
          English
        </option>
      </select>
      <small className="muted">{tr('切换后立即保存。题目、笔记和资料保留原文。')}</small>
    </label>
  );
}
