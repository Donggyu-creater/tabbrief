import { useState } from 'react';
import { CheckCircle2, Crown, Loader2, Sparkles, X } from 'lucide-react';
import type { AppSettings, BillingStatus } from '../../core/types';
import { t } from '../../core/i18n';
import { defaultBillingProvider } from '../../core/billing';
import { isExtensionEnvironment } from '../../core/chromeTabs';

interface UpgradeModalProps {
  settings: AppSettings;
  billing: BillingStatus;
  open: boolean;
  onClose: () => void;
  onLicenseActivated: (licenseKey: string) => Promise<void>;
}

function openExternal(url: string) {
  if (isExtensionEnvironment()) {
    void chrome.tabs.create({ url, active: true });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function UpgradeModal({
  settings,
  billing,
  open,
  onClose,
  onLicenseActivated,
}: UpgradeModalProps) {
  const lang = settings.uiLanguage;
  const [licenseKey, setLicenseKey] = useState(settings.credentials.licenseKey || '');
  const [activating, setActivating] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const monthlyUrl = billing.checkoutUrls?.proMonthly;
  const lifetimeUrl = billing.checkoutUrls?.proLifetime;

  const handleActivate = async () => {
    if (!licenseKey.trim()) return;
    setActivating(true);
    setMessage(null);
    try {
      const res = await defaultBillingProvider.activateLicense(settings, licenseKey);
      if (res.activated) {
        await onLicenseActivated(licenseKey.trim());
        const planLabel =
          res.plan === 'pro_lifetime'
            ? t(lang, 'planProLifetimeBadge')
            : t(lang, 'planProMonthlyBadge');
        setMessage({ ok: true, text: t(lang, 'licenseActivatedSuccess', { plan: planLabel }) });
      } else {
        setMessage({ ok: false, text: res.error || 'Activation failed' });
      }
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setActivating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-full w-full max-w-[360px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Crown className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-slate-900">{t(lang, 'upgradeModalTitle')}</h2>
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
              <span className="text-xs font-bold text-indigo-900">{t(lang, 'upgradeMonthlyTitle')}</span>
              <span className="text-sm font-extrabold text-indigo-700">{t(lang, 'upgradeMonthlyPrice')}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{t(lang, 'upgradeMonthlyDesc')}</p>
            <button
              type="button"
              disabled={!monthlyUrl}
              onClick={() => monthlyUrl && openExternal(monthlyUrl)}
              className="mt-2 w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
            >
              {t(lang, 'upgradeMonthlyCta')}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-slate-900">{t(lang, 'upgradeLifetimeTitle')}</span>
              <span className="text-sm font-extrabold text-slate-800">{t(lang, 'upgradeLifetimePrice')}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{t(lang, 'upgradeLifetimeDesc')}</p>
            <button
              type="button"
              disabled={!lifetimeUrl}
              onClick={() => lifetimeUrl && openExternal(lifetimeUrl)}
              className="mt-2 w-full rounded-lg bg-slate-900 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
            >
              {t(lang, 'upgradeLifetimeCta')}
            </button>
          </div>
        </div>

        {!monthlyUrl && (
          <p className="mt-2 text-[11px] text-amber-700">{t(lang, 'notionBackendNeeded')}</p>
        )}

        <div className="mt-3 rounded-xl border border-slate-200 p-3">
          <label className="block text-[11px] font-semibold text-slate-700">
            {t(lang, 'licenseKeySectionTitle')}
          </label>
          <div className="mt-1.5 flex gap-1.5">
            <input
              type="text"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              placeholder={t(lang, 'licenseKeyPlaceholder')}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 font-mono text-[11px] focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={activating || !licenseKey.trim()}
              onClick={() => void handleActivate()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-300"
            >
              {activating && <Loader2 className="h-3 w-3 animate-spin" />}
              {activating ? t(lang, 'licenseActivatingBtn') : t(lang, 'licenseActivateBtn')}
            </button>
          </div>
          {message && (
            <p className={`mt-1.5 inline-flex items-center gap-1 text-[11px] ${message.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
              {message.ok && <CheckCircle2 className="h-3 w-3" />}
              {message.text}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-2 text-[11px] text-slate-600">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span>{t(lang, 'upgradeComingSoon')}</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          {t(lang, 'closeBtn')}
        </button>
      </div>
    </div>
  );
}
