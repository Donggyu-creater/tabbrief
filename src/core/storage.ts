import type { AppSettings, BriefResult, DailyUsage } from './types';
import { DEFAULT_MODELS, detectBrowserLanguage } from './i18n';

const STORAGE_KEYS = {
  settings: 'tabbrief_settings_v1',
  history: 'tabbrief_history_v1',
  dailyUsage: 'tabbrief_daily_usage_v1',
  clientId: 'tabbrief_client_id_v1',
} as const;

const MAX_HISTORY_ITEMS = 40;
export const DEFAULT_BACKEND_URL: string =
  (import.meta.env?.VITE_TABBRIEF_BACKEND_URL as string | undefined) || 'http://localhost:8787';

export function getDefaultSettings(): AppSettings {
  return {
    uiLanguage: detectBrowserLanguage(),
    outputLanguage: 'follow_ui',
    provider: 'openai',
    models: { ...DEFAULT_MODELS },
    credentials: {
      openaiApiKey: '',
      anthropicApiKey: '',
      geminiApiKey: '',
      managedProxyUrl: DEFAULT_BACKEND_URL,
      managedAuthToken: '',
      licenseKey: '',
    },
    simulateFreeLimitInByok: false,
    notionDefaultPageId: '',
  };
}

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

async function getRaw<T>(key: string): Promise<T | undefined> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
}

async function setRaw<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in non-extension fallback
  }
}

export async function loadSettings(): Promise<AppSettings> {
  const defaults = getDefaultSettings();
  const saved = await getRaw<Partial<AppSettings>>(STORAGE_KEYS.settings);
  if (!saved) return defaults;

  const mergedModels = {
    ...defaults.models,
    ...(saved.models ?? {}),
  };
  if (mergedModels.gemini === 'gemini-2.5-flash') {
    mergedModels.gemini = defaults.models.gemini;
  }

  return {
    ...defaults,
    ...saved,
    models: mergedModels,
    credentials: {
      ...defaults.credentials,
      ...(saved.credentials ?? {}),
    },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await setRaw(STORAGE_KEYS.settings, settings);
}

export async function loadBriefHistory(): Promise<BriefResult[]> {
  const saved = await getRaw<BriefResult[]>(STORAGE_KEYS.history);
  return Array.isArray(saved) ? saved : [];
}

export async function saveBriefToHistory(brief: BriefResult): Promise<BriefResult[]> {
  const existing = await loadBriefHistory();
  const next = [brief, ...existing.filter((item) => item.id !== brief.id)].slice(
    0,
    MAX_HISTORY_ITEMS,
  );
  await setRaw(STORAGE_KEYS.history, next);
  return next;
}

export async function deleteBriefFromHistory(id: string): Promise<BriefResult[]> {
  const existing = await loadBriefHistory();
  const next = existing.filter((item) => item.id !== id);
  await setRaw(STORAGE_KEYS.history, next);
  return next;
}

export function getTodayDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function loadDailyUsage(now = new Date()): Promise<DailyUsage> {
  const today = getTodayDateKey(now);
  const saved = await getRaw<DailyUsage>(STORAGE_KEYS.dailyUsage);
  if (!saved || saved.dateKey !== today) {
    return { dateKey: today, count: 0 };
  }
  return saved;
}

export async function incrementDailyUsage(now = new Date()): Promise<DailyUsage> {
  const current = await loadDailyUsage(now);
  const next: DailyUsage = { dateKey: current.dateKey, count: current.count + 1 };
  await setRaw(STORAGE_KEYS.dailyUsage, next);
  return next;
}

export async function getOrCreateClientId(): Promise<string> {
  const existing = await getRaw<string>(STORAGE_KEYS.clientId);
  if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
    return existing;
  }
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  const created = `tb_${randomPart}`;
  await setRaw(STORAGE_KEYS.clientId, created);
  return created;
}

