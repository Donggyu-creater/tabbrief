import { useState } from 'react';
import { Check, Crown, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import type {
  AppSettings,
  BillingStatus,
  LLMProviderId,
  OutputLanguage,
  UILanguage,
} from '../../core/types';
import {
  getOutputLanguageLabel,
  MODEL_SUGGESTIONS,
  t,
} from '../../core/i18n';

interface SettingsViewProps {
  settings: AppSettings;
  billing: BillingStatus;
  onSave: (next: AppSettings) => Promise<void>;
  onOpenUpgrade: () => void;
}

const PROVIDERS: Array<{ id: LLMProviderId; label: string; tag?: string }> = [
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'managed_proxy', label: 'TabBrief Cloud', tag: 'FREE 3/day' },
];

export function SettingsView({
  settings,
  billing,
  onSave,
  onOpenUpgrade,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const lang = draft.uiLanguage;

  const activeApiKey = (() => {
    switch (draft.provider) {
      case 'openai':
        return draft.credentials.openaiApiKey;
      case 'anthropic':
        return draft.credentials.anthropicApiKey;
      case 'gemini':
        return draft.credentials.geminiApiKey;
      case 'managed_proxy':
        return draft.credentials.managedProxyUrl;
    }
  })();

  const updateActiveKey = (value: string) => {
    setDraft((prev) => ({
      ...prev,
      credentials: {
        ...prev.credentials,
        ...(prev.provider === 'openai' ? { openaiApiKey: value } : {}),
        ...(prev.provider === 'anthropic' ? { anthropicApiKey: value } : {}),
        ...(prev.provider === 'gemini' ? { geminiApiKey: value } : {}),
        ...(prev.provider === 'managed_proxy' ? { managedProxyUrl: value } : {}),
      },
    }));
  };

  const handleSave = async () => {
    await onSave(draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const suggestions = MODEL_SUGGESTIONS[draft.provider];

  return (
    <div className="flex flex-col gap-3.5 pb-8">
      {/* Provider Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
          <span>{t(lang, 'settingsProviderTitle')}</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          {t(lang, 'settingsProviderDesc')}
        </p>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {PROVIDERS.map((p) => {
            const active = draft.provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, provider: p.id }))}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{p.label}</span>
                {p.tag && (
                  <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-semibold text-slate-500">
                    {p.tag}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* API Key / Proxy URL input */}
        <div className="mt-3">
          <label className="block text-[11px] font-semibold text-slate-700">
            {draft.provider === 'managed_proxy'
              ? t(lang, 'settingsBackendUrlLabel')
              : t(lang, 'settingsApiKeyLabel')}
          </label>
          <div className="relative mt-1">
            <input
              type={showKey || draft.provider === 'managed_proxy' ? 'text' : 'password'}
              value={activeApiKey}
              onChange={(e) => updateActiveKey(e.target.value)}
              placeholder={
                draft.provider === 'managed_proxy'
                  ? 'https://api.tabbrief.app'
                  : t(lang, 'settingsApiKeyPlaceholder')
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pl-3 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
            {draft.provider !== 'managed_proxy' && (
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Model Selector */}
        <div className="mt-3">
          <label className="block text-[11px] font-semibold text-slate-700">
            {t(lang, 'settingsModelLabel')}
          </label>
          <input
            type="text"
            value={draft.models[draft.provider]}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                models: { ...prev.models, [prev.provider]: e.target.value },
              }))
            }
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {suggestions.map((modelName) => (
              <button
                key={modelName}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    models: { ...prev.models, [prev.provider]: modelName },
                  }))
                }
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] transition ${
                  draft.models[draft.provider] === modelName
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {modelName}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Backend URL (Notion OAuth + Lemon Squeezy) for BYOK users */}
      {draft.provider !== 'managed_proxy' && (
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <h3 className="text-xs font-bold text-slate-900">{t(lang, 'notionSectionTitle')}</h3>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            {t(lang, 'notionBackendNeeded')}
          </p>
          <label className="mt-2.5 block text-[11px] font-semibold text-slate-700">
            {t(lang, 'settingsBackendUrlLabel')}
          </label>
          <input
            type="text"
            value={draft.credentials.managedProxyUrl}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                credentials: { ...prev.credentials, managedProxyUrl: e.target.value },
              }))
            }
            placeholder="https://api.tabbrief.app"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        </section>
      )}

      {/* Language Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <h3 className="text-xs font-bold text-slate-900">
          {t(lang, 'settingsLanguageTitle')}
        </h3>

        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              {t(lang, 'settingsUiLangLabel')}
            </label>
            <select
              value={draft.uiLanguage}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  uiLanguage: e.target.value as UILanguage,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ko">한국어 (KO)</option>
              <option value="en">English (EN)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              {t(lang, 'settingsOutputLangLabel')}
            </label>
            <select
              value={draft.outputLanguage}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  outputLanguage: e.target.value as OutputLanguage,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {(['follow_ui', 'ko', 'en', 'auto'] as OutputLanguage[]).map((opt) => (
                <option key={opt} value={opt}>
                  {getOutputLanguageLabel(lang, opt)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Plan & Billing Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>{t(lang, 'settingsPlanTitle')}</span>
          </div>
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
          >
            <Crown className="h-3 w-3" />
            {t(lang, 'upgradeBtn')}
          </button>
        </div>

        <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {billing.dailyLimit === null
            ? t(lang, 'settingsByokUnlimited')
            : t(lang, 'settingsFreeUsage', {
                used: billing.usedToday,
                limit: billing.dailyLimit,
              })}
        </div>

        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
          <input
            type="checkbox"
            checked={draft.simulateFreeLimitInByok}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                simulateFreeLimitInByok: e.target.checked,
              }))
            }
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>{t(lang, 'settingsSimulateFree')}</span>
        </label>
      </section>

      {/* Save Button */}
      <button
        type="button"
        onClick={handleSave}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99]"
      >
        {savedToast ? (
          <>
            <Check className="h-4 w-4" />
            <span>{t(lang, 'settingsSavedToast')}</span>
          </>
        ) : (
          <span>{t(lang, 'settingsSaveBtn')}</span>
        )}
      </button>
    </div>
  );
}
