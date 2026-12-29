import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Link2, X } from 'lucide-react';
import type { AppSettings, BriefResult, NotionPageOption, NotionStatus } from '../../core/types';
import { t } from '../../core/i18n';
import {
  buildNotionOAuthStartUrl,
  exportBriefToNotion,
  fetchNotionPages,
  fetchNotionStatus,
} from '../../core/notionClient';
import { getOrCreateClientId, saveSettings } from '../../core/storage';
import { isExtensionEnvironment } from '../../core/chromeTabs';

interface NotionExportPanelProps {
  settings: AppSettings;
  result: BriefResult;
  onClose: () => void;
}

export function NotionExportPanel({ settings, result, onClose }: NotionExportPanelProps) {
  const lang = settings.uiLanguage;
  const backendUrl = settings.credentials.managedProxyUrl.trim();
  const [clientId, setClientId] = useState('');
  const [status, setStatus] = useState<NotionStatus | null>(null);
  const [pages, setPages] = useState<NotionPageOption[]>([]);
  const [pageId, setPageId] = useState(settings.notionDefaultPageId || '');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);

  const refresh = async () => {
    if (!backendUrl) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const id = await getOrCreateClientId();
      setClientId(id);
      const st = await fetchNotionStatus(backendUrl, id);
      setStatus(st);
      if (st.connected) {
        const list = await fetchNotionPages(backendUrl, id);
        setPages(list);
        setPageId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0]?.id || ''));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendUrl]);

  const handleConnect = async () => {
    const id = clientId || (await getOrCreateClientId());
    const url = buildNotionOAuthStartUrl(backendUrl, id);
    if (isExtensionEnvironment()) {
      await chrome.tabs.create({ url, active: true });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleExport = async () => {
    if (!pageId) return;
    setExporting(true);
    setError(null);
    try {
      const out = await exportBriefToNotion(backendUrl, clientId, pageId, result);
      setCreatedUrl(out.notionUrl);
      await saveSettings({ ...settings, notionDefaultPageId: pageId });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-900">{t(lang, 'notionSectionTitle')}</span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {!backendUrl && (
        <p className="mt-2 text-[11px] text-amber-700">{t(lang, 'notionBackendNeeded')}</p>
      )}

      {backendUrl && loading && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {t(lang, 'notionLoadingPages')}
        </div>
      )}

      {backendUrl && !loading && status && !status.connected && status.configured === false && (
        <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/60 p-2.5 text-[11px] leading-relaxed text-indigo-900">
          {t(lang, 'notionComingSoon')}
        </div>
      )}

      {backendUrl && !loading && status && !status.connected && status.configured !== false && (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-[11px] leading-relaxed text-slate-500">{t(lang, 'notionSectionDesc')}</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Link2 className="h-3.5 w-3.5" />
              {t(lang, 'notionConnectBtn')}
            </button>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
            >
              {t(lang, 'refreshTabs')}
            </button>
          </div>
        </div>
      )}

      {backendUrl && !loading && status?.connected && (
        <div className="mt-2 flex flex-col gap-2">
          <span className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            {t(lang, 'notionConnectedBadge', { workspace: status.workspaceName || 'Notion' })}
          </span>

          {pages.length === 0 ? (
            <p className="text-[11px] text-slate-500">{t(lang, 'notionNoPagesFound')}</p>
          ) : (
            <>
              <label className="text-[11px] font-semibold text-slate-600">
                {t(lang, 'notionSelectPageLabel')}
              </label>
              <select
                value={pageId}
                onChange={(e) => setPageId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={exporting || !pageId}
                onClick={() => void handleExport()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
              >
                {exporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {exporting ? t(lang, 'notionExportingBtn') : t(lang, 'notionExportNowBtn')}
              </button>
            </>
          )}

          {createdUrl && (
            <a
              href={createdUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t(lang, 'notionExportSuccess')} {t(lang, 'notionOpenPageBtn')}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
