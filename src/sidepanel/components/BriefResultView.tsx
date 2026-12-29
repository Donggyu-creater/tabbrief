import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  BookOpen,
  Sparkles,
  Table2,
} from 'lucide-react';
import type { AppSettings, BriefResult, UILanguage } from '../../core/types';
import { NotionExportPanel } from './NotionExportPanel';
import { getPresetLabel, t } from '../../core/i18n';
import {
  copyMarkdownToClipboard,
  copyRichTableToClipboard,
  downloadCsvFile,
} from '../../core/exporters';
import { openSourceHighlight } from '../../core/chromeTabs';
import { extractDomain } from '../../core/textFragment';

interface BriefResultViewProps {
  lang: UILanguage;
  result: BriefResult;
  settings: AppSettings;
  onBack: () => void;
}

export function BriefResultView({ lang, result, settings, onBack }: BriefResultViewProps) {
  const [feedback, setFeedback] = useState<'md' | 'rich' | 'csv' | null>(null);
  const [showNotion, setShowNotion] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);

  const flash = (kind: 'md' | 'rich' | 'csv') => {
    setFeedback(kind);
    setTimeout(() => setFeedback((cur) => (cur === kind ? null : cur)), 2000);
  };

  const handleCopyMarkdown = async () => {
    await copyMarkdownToClipboard(result, lang);
    flash('md');
  };

  const handleCopyRichTable = async () => {
    await copyRichTableToClipboard(result, lang);
    flash('rich');
  };

  const handleDownloadCsv = () => {
    downloadCsvFile(result, lang);
    flash('csv');
  };

  return (
    <div className="flex flex-col gap-3 pb-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t(lang, 'backToSelection')}</span>
        </button>

        <div className="flex flex-wrap items-center justify-end gap-1">
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
            {getPresetLabel(lang, result.preset)}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
            {result.pipelineMode === 'map_reduce'
              ? t(lang, 'pipelineMapReduce')
              : t(lang, 'pipelineSinglePass')}
          </span>
        </div>
      </div>

      {/* Title & Meta */}
      <div>
        <h2 className="text-base font-bold leading-snug text-slate-900">
          {result.title}
        </h2>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {t(lang, 'historyTabsSuffix', { count: result.tabCount })} · {result.model} ·{' '}
          {new Date(result.createdAt).toLocaleString()}
        </p>
      </div>

      {/* Export Action Bar */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={handleCopyMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
        >
          {feedback === 'md' ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span>
            {feedback === 'md' ? t(lang, 'copiedFeedback') : t(lang, 'exportMarkdown')}
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopyRichTable}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
        >
          {feedback === 'rich' ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Table2 className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span>
            {feedback === 'rich' ? t(lang, 'copiedFeedback') : t(lang, 'exportRichTable')}
          </span>
        </button>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
        >
          {feedback === 'csv' ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Download className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span>
            {feedback === 'csv' ? t(lang, 'downloadedFeedback') : t(lang, 'exportCsv')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowNotion((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-slate-800"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{t(lang, 'exportNotion')}</span>
        </button>
      </div>

      {showNotion && (
        <NotionExportPanel
          settings={settings}
          result={result}
          onClose={() => setShowNotion(false)}
        />
      )}

      {/* Decision Brief Card */}
      <section className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 via-white to-white p-3.5 shadow-2xs">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-indigo-900">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          <span>{t(lang, 'briefSectionTitle')}</span>
        </div>

        {result.brief.tldr && (
          <div className="rounded-lg bg-white/90 p-2.5 text-xs leading-relaxed text-slate-800 ring-1 ring-indigo-100">
            <span className="mr-1.5 inline-block rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {t(lang, 'tldrLabel')}
            </span>
            {result.brief.tldr}
          </div>
        )}

        {result.brief.recommendations.length > 0 && (
          <div className="mt-3">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {t(lang, 'recommendationsLabel')}
            </h3>
            <div className="flex flex-col gap-1.5">
              {result.brief.recommendations.map((rec, idx) => (
                <div
                  key={`${rec.pick}-${idx}`}
                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      {rec.scenario}
                    </span>
                    <span className="font-bold text-indigo-700">{rec.pick}</span>
                  </div>
                  {rec.reason && (
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {rec.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {result.brief.keyTradeoffs.length > 0 && (
          <div className="mt-3">
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {t(lang, 'tradeoffsLabel')}
            </h3>
            <ul className="space-y-1 text-xs text-slate-700">
              {result.brief.keyTradeoffs.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-indigo-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Structured Comparison Matrix */}
      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-bold text-slate-800">
          {t(lang, 'matrixSectionTitle')}
        </h3>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="sticky left-0 z-10 min-w-[132px] border-r border-slate-200 bg-slate-50 px-2.5 py-2">
                  {t(lang, 'sourceColumn')}
                </th>
                {result.columns.map((col) => (
                  <th
                    key={col.id}
                    className="min-w-[140px] border-r border-slate-100 px-2.5 py-2 last:border-r-0"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.rows.map((row) => (
                <tr key={`${row.tabId}-${row.sourceUrl}`} className="align-top hover:bg-slate-50/70">
                  <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-2.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => openSourceHighlight(row.tabId, undefined, row.sourceUrl)}
                      className="group flex flex-col items-start text-left"
                      title={row.sourceUrl}
                    >
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 group-hover:text-indigo-600">
                        <span className="line-clamp-2">{row.entityName}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-indigo-600" />
                      </span>
                      <span className="mt-0.5 text-[10px] text-slate-400">
                        {extractDomain(row.sourceUrl)}
                      </span>
                    </button>
                  </td>

                  {result.columns.map((col) => {
                    const cell = row.cells[col.id];
                    const hasQuote = Boolean(cell?.citationQuote && cell?.highlightUrl);
                    return (
                      <td
                        key={col.id}
                        className="border-r border-slate-100 px-2.5 py-2.5 leading-relaxed text-slate-700 last:border-r-0"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="whitespace-pre-line">{cell?.value || '—'}</span>
                          {hasQuote && (
                            <button
                              type="button"
                              onClick={() =>
                                openSourceHighlight(
                                  row.tabId,
                                  cell?.highlightUrl,
                                  row.sourceUrl,
                                )
                              }
                              title={`${t(lang, 'openSourceTooltip')}: "${cell?.citationQuote}"`}
                              className="mt-0.5 inline-flex shrink-0 items-center rounded bg-indigo-50 p-0.5 text-indigo-600 transition hover:bg-indigo-600 hover:text-white"
                            >
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Optional Extraction Warnings */}
      {result.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
          <button
            type="button"
            onClick={() => setShowWarnings((prev) => !prev)}
            className="flex w-full items-center justify-between font-medium"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              {t(lang, 'warningsTitle', { count: result.warnings.length })}
            </span>
            <span className="text-[11px] text-amber-700">{showWarnings ? '▲' : '▼'}</span>
          </button>
          {showWarnings && (
            <ul className="mt-2 space-y-1 border-t border-amber-200/80 pt-2 text-[11px] text-amber-800">
              {result.warnings.map((w, idx) => (
                <li key={idx}>• {w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
