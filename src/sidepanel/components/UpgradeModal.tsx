import { Crown, Sparkles, X } from 'lucide-react';
import type { UILanguage } from '../../core/types';
import { t } from '../../core/i18n';

interface UpgradeModalProps {
  lang: UILanguage;
  open: boolean;
  onClose: () => void;
}

export function UpgradeModal({ lang, open, onClose }: UpgradeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[360px] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Crown className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t(lang, 'upgradeModalTitle')}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {t(lang, 'upgradeModalSubtitle')}
        </p>

        <div className="mt-3.5 flex flex-col gap-2">
          <div className="rounded-xl border-2 border-indigo-600 bg-indigo-50/40 p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-indigo-900">
                {t(lang, 'upgradeMonthlyTitle')}
              </span>
              <span className="text-sm font-extrabold text-indigo-700">
                {t(lang, 'upgradeMonthlyPrice')}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              {t(lang, 'upgradeMonthlyDesc')}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-slate-900">
                {t(lang, 'upgradeLifetimeTitle')}
              </span>
              <span className="text-sm font-extrabold text-slate-800">
                {t(lang, 'upgradeLifetimePrice')}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              {t(lang, 'upgradeLifetimeDesc')}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-2 text-[11px] text-slate-600">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span>{t(lang, 'upgradeComingSoon')}</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          {t(lang, 'closeBtn')}
        </button>
      </div>
    </div>
  );
}
