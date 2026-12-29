import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crown,
  KeyRound,
  LayoutGrid,
  Loader2,
  Settings,
  Shield,
  Sparkles,
} from 'lucide-react';
import type {
  AppSettings,
  BillingStatus,
  BriefResult,
  ComparisonPreset,
  ProgressUpdate,
  TabGroupInfo,
  TabItem,
  UILanguage,
} from '../core/types';
import { getPresetLabel, t, type TranslationKey } from '../core/i18n';
import {
  deleteBriefFromHistory,
  getDefaultSettings,
  getOrCreateClientId,
  loadBriefHistory,
  loadSettings,
  saveBriefToHistory,
  saveSettings,
} from '../core/storage';
import { defaultBillingProvider } from '../core/billing';
import {
  createLLMProvider,
  hasActiveProviderCredentials,
  LLMProviderError,
} from '../core/llmProvider';
import { runComparisonPipeline } from '../core/comparisonPipeline';
import {
  extractTabsContent,
  hasTabReadPermission,
  isExtensionEnvironment,
  listCurrentWindowTabs,
  requestTabReadPermission,
} from '../core/chromeTabs';
import { TabPicker } from './components/TabPicker';
import { BriefResultView } from './components/BriefResultView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { UpgradeModal } from './components/UpgradeModal';

type NavTab = 'compare' | 'history' | 'settings';

const PRESETS: ComparisonPreset[] = ['auto', 'saas', 'shopping', 'docs'];

export function App() {
  const [nav, setNav] = useState<NavTab>('compare');
  const [settings, setSettings] = useState<AppSettings>(getDefaultSettings);
  const [billing, setBilling] = useState<BillingStatus>({
    plan: 'byok',
    dailyLimit: null,
    usedToday: 0,
    remainingToday: null,
    canGenerate: true,
  });

  const [tabs, setTabs] = useState<TabItem[]>([]);
  const [groups, setGroups] = useState<Record<number, TabGroupInfo>>({});
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);

  const [preset, setPreset] = useState<ComparisonPreset>('auto');
  const [customCriteria, setCustomCriteria] = useState('');

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<ProgressUpdate | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeBrief, setActiveBrief] = useState<BriefResult | null>(null);
  const [history, setHistory] = useState<BriefResult[]>([]);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const initializedSelectionRef = useRef(false);

  const lang: UILanguage = settings.uiLanguage;

  const refreshTabs = useCallback(async (preserveSelection = true) => {
    setLoadingTabs(true);
    try {
      const snapshot = await listCurrentWindowTabs();
      setTabs(snapshot.tabs);
      setGroups(snapshot.groups);

      const supported = snapshot.tabs.filter((tab) => tab.supported);
      const validIdSet = new Set(supported.map((tab) => tab.id));

      setSelectedIds((prev) => {
        if (!preserveSelection || !initializedSelectionRef.current) {
          initializedSelectionRef.current = true;
          const highlighted = supported.filter((tab) => tab.highlighted);
          if (highlighted.length > 1) {
            return new Set(highlighted.map((tab) => tab.id));
          }
          // Pre-select up to 10 supported tabs by default for instant 1-click flow
          return new Set(supported.slice(0, 10).map((tab) => tab.id));
        }

        const next = new Set<number>();
        for (const id of prev) {
          if (validIdSet.has(id)) next.add(id);
        }
        return next;
      });
    } finally {
      setLoadingTabs(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const [loadedSettings, loadedHistory, perm] = await Promise.all([
        loadSettings(),
        loadBriefHistory(),
        hasTabReadPermission(),
      ]);
      setSettings(loadedSettings);
      setHistory(loadedHistory);
      setHasPermission(perm);

      const status = await defaultBillingProvider.getStatus(loadedSettings);
      setBilling(status);

      await refreshTabs(false);
    })();
  }, [refreshTabs]);

  // Keep tab list in sync when Chrome tabs open/close/navigate
  useEffect(() => {
    if (!isExtensionEnvironment()) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshTabs(true);
      }, 300);
    };

    chrome.tabs.onCreated.addListener(scheduleRefresh);
    chrome.tabs.onRemoved.addListener(scheduleRefresh);
    chrome.tabs.onUpdated.addListener(scheduleRefresh);

    return () => {
      if (timer) clearTimeout(timer);
      chrome.tabs.onCreated.removeListener(scheduleRefresh);
      chrome.tabs.onRemoved.removeListener(scheduleRefresh);
      chrome.tabs.onUpdated.removeListener(scheduleRefresh);
    };
  }, [refreshTabs]);

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
    const status = await defaultBillingProvider.getStatus(next);
    setBilling(status);
  };

  const handleToggleLanguage = async () => {
    const nextLang: UILanguage = lang === 'ko' ? 'en' : 'ko';
    await handleSaveSettings({ ...settings, uiLanguage: nextLang });
  };

  const handleToggleTab = (tabId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tabId)) next.delete(tabId);
      else next.add(tabId);
      return next;
    });
  };

  const handleSelectIds = (ids: number[]) => {
    setSelectedIds(new Set(ids));
  };

  const selectedTabs = useMemo(
    () => tabs.filter((tab) => tab.supported && selectedIds.has(tab.id)),
    [tabs, selectedIds],
  );

  const hasCredentials = hasActiveProviderCredentials(settings);

  const handleGenerate = async () => {
    setErrorMsg(null);

    if (selectedTabs.length === 0) return;

    if (settings.provider === 'managed_proxy' && !settings.credentials.managedProxyUrl.trim()) {
      setErrorMsg(t(lang, 'managedProxyNotReadyError'));
      return;
    }

    if (!hasCredentials) {
      setNav('settings');
      return;
    }

    const currentBilling = await defaultBillingProvider.getStatus(settings);
    setBilling(currentBilling);
    if (!currentBilling.canGenerate) {
      setErrorMsg(t(lang, 'quotaExceededError'));
      setUpgradeOpen(true);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);

    try {
      setProgress({ stage: 'checking_permissions' });
      const granted = await requestTabReadPermission();
      setHasPermission(granted);
      if (!granted) {
        setErrorMsg(t(lang, 'permissionDeniedError'));
        return;
      }

      setProgress({
        stage: 'extracting_tabs',
        current: 0,
        total: selectedTabs.length,
      });

      const extracted = await extractTabsContent(selectedTabs, (current, total) => {
        setProgress({ stage: 'extracting_tabs', current, total });
      });

      if (extracted.length === 0) {
        setErrorMsg(t(lang, 'noTabsExtractedError'));
        return;
      }

      const clientId = await getOrCreateClientId();
      const llmProvider = createLLMProvider(settings, clientId);
      const brief = await runComparisonPipeline({
        tabs: extracted,
        preset,
        customCriteria,
        outputLanguage: settings.outputLanguage,
        uiLanguage: settings.uiLanguage,
        provider: llmProvider,
        onProgress: (update) => setProgress(update),
        signal: controller.signal,
      });

      const updatedHistory = await saveBriefToHistory(brief);
      setHistory(updatedHistory);

      const nextBilling = await defaultBillingProvider.recordGeneration(settings);
      setBilling(nextBilling);

      setActiveBrief(brief);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return;
      }
      if (err instanceof LLMProviderError && err.message === 'MANAGED_PROXY_NOT_CONFIGURED') {
        setErrorMsg(t(lang, 'managedProxyNotReadyError'));
      } else if (err instanceof LLMProviderError && err.message === 'CLOUD_NOT_CONFIGURED') {
        setErrorMsg(t(lang, 'cloudNotConfiguredError'));
      } else if (err instanceof LLMProviderError && err.message === 'QUOTA_EXCEEDED') {
        setErrorMsg(t(lang, 'quotaExceededError'));
        setUpgradeOpen(true);
      } else {
        setErrorMsg((err as Error).message || 'Unexpected error during brief generation.');
      }
    } finally {
      setGenerating(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleDeleteHistory = async (id: string) => {
    const next = await deleteBriefFromHistory(id);
    setHistory(next);
    if (activeBrief?.id === id) {
      setActiveBrief(null);
    }
  };

  const progressText = progress
    ? t(lang, `stage_${progress.stage}` as TranslationKey, {
        current: progress.current ?? 0,
        total: progress.total ?? 0,
      })
    : '';

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-xs">
              <LayoutGrid className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900">
                TabBrief
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/80 transition hover:bg-amber-100"
            >
              <Crown className="h-2.5 w-2.5" />
              <span>
                {billing.plan === 'pro_lifetime'
                  ? 'LIFETIME'
                  : billing.plan === 'pro_monthly'
                    ? 'PRO'
                    : billing.dailyLimit === null
                      ? 'BYOK'
                      : `${billing.usedToday}/${billing.dailyLimit}`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleLanguage}
              className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              title="Switch UI language"
            >
              {lang.toUpperCase()}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setNav('compare')}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition ${
              nav === 'compare'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t(lang, 'navCompare')}</span>
          </button>

          <button
            type="button"
            onClick={() => setNav('history')}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition ${
              nav === 'history'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'navHistory')}
              {history.length > 0 ? ` (${history.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setNav('settings')}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition ${
              nav === 'settings'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{t(lang, 'navSettings')}</span>
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-3 pt-3">
        {nav === 'compare' && activeBrief && (
          <BriefResultView
            lang={lang}
            result={activeBrief}
            settings={settings}
            onBack={() => setActiveBrief(null)}
          />
        )}

        {nav === 'compare' && !activeBrief && (
          <div className="flex flex-col gap-3 pb-6">
            {/* API Key Missing Banner */}
            {!hasCredentials && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    {t(lang, 'missingApiKeyBanner', {
                      provider: settings.provider.toUpperCase(),
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setNav('settings')}
                  className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  {t(lang, 'openSettingsBtn')}
                </button>
              </div>
            )}

            {/* Permission Status Pill */}
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                hasPermission
                  ? 'border-emerald-200/70 bg-emerald-50/50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {hasPermission ? (
                <>
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="font-medium">{t(lang, 'permissionGrantedBadge')}</span>
                </>
              ) : (
                <>
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <div>
                    <div className="font-semibold text-slate-800">
                      {t(lang, 'permissionBannerTitle')}
                    </div>
                    <p className="mt-0.5 leading-relaxed text-slate-500">
                      {t(lang, 'permissionBannerBody')}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Tab Picker */}
            <TabPicker
              lang={lang}
              tabs={tabs}
              groups={groups}
              selectedIds={selectedIds}
              onToggleTab={handleToggleTab}
              onSelectIds={handleSelectIds}
              onRefresh={() => void refreshTabs(true)}
              loadingTabs={loadingTabs}
            />

            {/* Preset Picker */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {t(lang, 'presetLabel')}
              </label>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {PRESETS.map((item) => {
                  const active = preset === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPreset(item)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {getPresetLabel(lang, item)}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3">
                <label className="block text-[11px] font-semibold text-slate-600">
                  {t(lang, 'customCriteriaLabel')}
                </label>
                <textarea
                  rows={2}
                  value={customCriteria}
                  onChange={(e) => setCustomCriteria(e.target.value)}
                  placeholder={t(lang, 'customCriteriaPlaceholder')}
                  className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
            </div>

            {/* Error Banner */}
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}

            {/* Progress Card */}
            {generating && progress && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                    <span>{progressText}</span>
                  </div>
                </div>
                {progress.total && progress.total > 0 ? (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/70">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(((progress.current ?? 0) / progress.total) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                ) : null}
              </div>
            )}

            {/* Primary Generate CTA */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled={generating || selectedTabs.length === 0}
                onClick={() => void handleGenerate()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t(lang, 'generatingBtn')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {t(lang, 'generateBtn', { count: selectedTabs.length })}
                    </span>
                  </>
                )}
              </button>

              {selectedTabs.length < 2 && (
                <p className="text-center text-[11px] text-slate-400">
                  {t(lang, 'needTwoTabsHint')}
                </p>
              )}
            </div>
          </div>
        )}

        {nav === 'history' && (
          <HistoryView
            lang={lang}
            items={history}
            onOpen={(item) => {
              setActiveBrief(item);
              setNav('compare');
            }}
            onDelete={(id) => void handleDeleteHistory(id)}
          />
        )}

        {nav === 'settings' && (
          <SettingsView
            settings={settings}
            billing={billing}
            onSave={handleSaveSettings}
            onOpenUpgrade={() => setUpgradeOpen(true)}
          />
        )}
      </main>

      <UpgradeModal
        settings={settings}
        billing={billing}
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        onLicenseActivated={async (licenseKey) => {
          await handleSaveSettings({
            ...settings,
            credentials: { ...settings.credentials, licenseKey },
          });
        }}
      />
    </div>
  );
}
