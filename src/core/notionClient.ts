import type { BriefResult, NotionPageOption, NotionStatus } from './types';

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function fetchNotionStatus(
  backendUrl: string,
  clientId: string,
  fetchFn: typeof fetch = fetch,
): Promise<NotionStatus> {
  const base = normalizeBaseUrl(backendUrl);
  if (!base) {
    return { connected: false, configured: false };
  }
  const res = await fetchFn(`${base}/v1/notion/status`, {
    headers: { 'X-TabBrief-Client-Id': clientId },
  });
  if (!res.ok) {
    throw new Error(`Failed to check Notion status (${res.status})`);
  }
  return (await res.json()) as NotionStatus;
}

export function buildNotionOAuthStartUrl(backendUrl: string, clientId: string): string {
  const base = normalizeBaseUrl(backendUrl);
  return `${base}/v1/notion/oauth/start?clientId=${encodeURIComponent(clientId)}`;
}

export async function disconnectNotionWorkspace(
  backendUrl: string,
  clientId: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const base = normalizeBaseUrl(backendUrl);
  const res = await fetchFn(`${base}/v1/notion/disconnect`, {
    method: 'POST',
    headers: { 'X-TabBrief-Client-Id': clientId },
  });
  if (!res.ok) {
    throw new Error(`Failed to disconnect Notion (${res.status})`);
  }
}

export async function fetchNotionPages(
  backendUrl: string,
  clientId: string,
  fetchFn: typeof fetch = fetch,
): Promise<NotionPageOption[]> {
  const base = normalizeBaseUrl(backendUrl);
  const res = await fetchFn(`${base}/v1/notion/pages`, {
    headers: { 'X-TabBrief-Client-Id': clientId },
  });
  if (!res.ok) {
    throw new Error(`Failed to load Notion pages (${res.status})`);
  }
  const data = (await res.json()) as { pages?: NotionPageOption[] };
  return Array.isArray(data.pages) ? data.pages : [];
}

export async function exportBriefToNotion(
  backendUrl: string,
  clientId: string,
  parentPageId: string,
  brief: BriefResult,
  fetchFn: typeof fetch = fetch,
): Promise<{ pageId: string; notionUrl: string }> {
  const base = normalizeBaseUrl(backendUrl);
  const res = await fetchFn(`${base}/v1/notion/export`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-TabBrief-Client-Id': clientId,
    },
    body: JSON.stringify({ parentPageId, brief }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    pageId?: string;
    notionUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.notionUrl) {
    throw new Error(data.error || `Notion export failed (${res.status})`);
  }
  return {
    pageId: data.pageId || '',
    notionUrl: data.notionUrl,
  };
}
