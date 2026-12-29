import { Clock, ExternalLink, Trash2 } from 'lucide-react';
import type { BriefResult, UILanguage } from '../../core/types';
import { getPresetLabel, t } from '../../core/i18n';

interface HistoryViewProps {
  lang: UILanguage;
  items: BriefResult[];
  onOpen: (item: BriefResult) => void;
  onDelete: (id: string) => void;
}

export function HistoryView({ lang, items, onOpen, onDelete }: HistoryViewProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
        <Clock className="h-8 w-8 text-slate-300" />
        <h3 className="mt-3 text-sm font-semibold text-slate-700">
          {t(lang, 'historyEmptyTitle')}
        </h3>
        <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-500">
          {t(lang, 'historyEmptyDesc')}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 pb-6">
      {items.map((item) => (
        <div
          key={item.id}
          className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs transition hover:border-indigo-200"
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="line-clamp-1 text-xs font-bold text-slate-900 hover:text-indigo-600">
                {item.title}
              </div>
              {item.brief.tldr && (
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                  {item.brief.tldr}
                </p>
              )}
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="rounded-md p-1.5 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
                title={t(lang, 'historyOpen')}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                title={t(lang, 'historyDelete')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-medium text-indigo-700">
              {getPresetLabel(lang, item.preset)}
            </span>
            <span>{t(lang, 'historyTabsSuffix', { count: item.tabCount })}</span>
            <span>·</span>
            <span>{item.model}</span>
            <span>·</span>
            <span>{new Date(item.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
