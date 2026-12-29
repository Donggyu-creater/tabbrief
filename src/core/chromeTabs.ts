import type { ExtractedTabContent, TabGroupInfo, TabItem } from './types';
import {
  computePerTabCharBudget,
  extractContentFromHtml,
  extractPageFromDom,
  normalizeExtractedTab,
  type RawDomExtraction,
} from '../content/domExtractor';
import { isSupportedTabUrl } from './textFragment';

const OPTIONAL_TAB_ORIGINS = ['https://*/*', 'http://*/*'];
const EXTRACTION_CONCURRENCY = 4;

export interface WindowTabsSnapshot {
  tabs: TabItem[];
  groups: Record<number, TabGroupInfo>;
}

export function isExtensionEnvironment(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.tabs?.query);
}

export async function hasTabReadPermission(): Promise<boolean> {
  if (!isExtensionEnvironment() || !chrome.permissions?.contains) {
    return true;
  }
  try {
    return await chrome.permissions.contains({ origins: OPTIONAL_TAB_ORIGINS });
  } catch {
    return false;
  }
}

export async function requestTabReadPermission(): Promise<boolean> {
  if (!isExtensionEnvironment() || !chrome.permissions?.request) {
    return true;
  }
  try {
    const already = await hasTabReadPermission();
    if (already) return true;
    return await chrome.permissions.request({ origins: OPTIONAL_TAB_ORIGINS });
  } catch {
    return false;
  }
}

export async function listCurrentWindowTabs(): Promise<WindowTabsSnapshot> {
  if (!isExtensionEnvironment()) {
    return { tabs: [], groups: {} };
  }

  const rawTabs = await chrome.tabs.query({ currentWindow: true });
  const groups: Record<number, TabGroupInfo> = {};

  if (chrome.tabGroups?.query && rawTabs[0]?.windowId !== undefined) {
    try {
      const rawGroups = await chrome.tabGroups.query({ windowId: rawTabs[0].windowId });
      for (const g of rawGroups) {
        groups[g.id] = {
          id: g.id,
          title: g.title || 'Group',
          color: g.color || 'grey',
        };
      }
    } catch {
      // Ignore if tabGroups permission isn't active in older browsers
    }
  }

  const tabs: TabItem[] = rawTabs
    .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number')
    .map((t) => {
      const url = t.url ?? '';
      const check = isSupportedTabUrl(url);
      return {
        id: t.id,
        title: t.title || url || 'Untitled Tab',
        url,
        favIconUrl: t.favIconUrl,
        groupId: typeof t.groupId === 'number' ? t.groupId : -1,
        active: Boolean(t.active),
        highlighted: Boolean(t.highlighted),
        discarded: Boolean(t.discarded),
        supported: check.supported,
        unsupportedReason: check.reason,
      };
    });

  return { tabs, groups };
}

export async function extractTabsContent(
  tabs: TabItem[],
  onProgress?: (completed: number, total: number) => void,
): Promise<ExtractedTabContent[]> {
  const maxChars = computePerTabCharBudget(tabs.length, 64_000);
  let completed = 0;
  const results = new Array<ExtractedTabContent>(tabs.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < tabs.length) {
      const idx = cursor;
      cursor += 1;
      const tab = tabs[idx];
      results[idx] = await extractSingleTab(tab, maxChars);
      completed += 1;
      onProgress?.(completed, tabs.length);
    }
  }

  const workers = Array.from(
    { length: Math.min(EXTRACTION_CONCURRENCY, tabs.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

async function extractSingleTab(
  tab: TabItem,
  maxChars: number,
): Promise<ExtractedTabContent> {
  // 1. Try live DOM injection first when the tab is loaded
  if (!tab.discarded && chrome.scripting?.executeScript) {
    try {
      const injectionResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractPageFromDom,
        args: [maxChars],
      });
      const raw = injectionResults?.[0]?.result as RawDomExtraction | undefined;
      if (raw && (raw.bodyText.length > 40 || raw.headings.length > 0 || raw.tables.length > 0)) {
        return normalizeExtractedTab(raw, tab.id, tab.url, 'dom');
      }
    } catch {
      // Fall through to HTML fetch fallback
    }
  }

  // 2. Discarded tab or scripting blocked -> attempt lightweight HTML fetch fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(tab.url, {
        credentials: 'omit',
        signal: controller.signal,
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html') || contentType.includes('text/plain')) {
          const html = await res.text();
          const parsed = extractContentFromHtml(html, tab.id, tab.url, tab.title, maxChars);
          if (parsed.bodyText.length > 40 || parsed.headings.length > 0) {
            return {
              ...parsed,
              warning: tab.discarded
                ? 'Extracted via background fetch (sleeping tab)'
                : 'Extracted via HTML fetch fallback',
            };
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to metadata-only fallback
  }

  // 3. Final graceful degradation: metadata only so the rest of the batch still succeeds
  return normalizeExtractedTab(
    {
      title: tab.title,
      description: '',
      headings: [],
      pricingHints: [],
      tables: [],
      bodyText: '',
    },
    tab.id,
    tab.url,
    'metadata_only',
    tab.discarded
      ? 'Sleeping tab could not be fetched (login/CORS required). Wake tab and retry for full details.'
      : 'Page content could not be read (restricted/SPA/PDF). Included title & URL only.',
  );
}

export async function openSourceHighlight(
  tabId: number,
  highlightUrl: string | undefined,
  fallbackUrl: string,
): Promise<void> {
  const targetUrl = highlightUrl || fallbackUrl;
  if (!isExtensionEnvironment()) {
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    return;
  }

  const hasTextFragment = targetUrl.includes(':~:text=');
  if (!hasTextFragment && tabId > 0) {
    try {
      await chrome.tabs.update(tabId, { active: true });
      return;
    } catch {
      // Tab may have been closed; open a new tab instead
    }
  }

  await chrome.tabs.create({ url: targetUrl, active: true });
}
