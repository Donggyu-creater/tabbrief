import type { AppSettings, BillingStatus } from './types';
import { getOrCreateClientId, incrementDailyUsage, loadDailyUsage } from './storage';

export const FREE_DAILY_LIMIT = 3;

export interface LicenseActivationResponse {
  activated: boolean;
  plan?: BillingStatus['plan'];
  customerEmail?: string | null;
  error?: string;
}

export interface BillingProvider {
  getStatus(settings: AppSettings, now?: Date): Promise<BillingStatus>;
  recordGeneration(settings: AppSettings, now?: Date): Promise<BillingStatus>;
  activateLicense(
    settings: AppSettings,
    licenseKey: string,
  ): Promise<LicenseActivationResponse>;
}

/**
 * Unified Week 1 + Week 2 billing provider:
 * - In `managed_proxy` mode (or when a backend URL is reachable), queries `/v1/billing/status`
 *   for authoritative Free 3/day quota and Lemon Squeezy Pro entitlements.
 * - In BYOK mode, defaults to unlimited locally unless `simulateFreeLimitInByok` is checked.
 */
export class LocalByokBillingProvider implements BillingProvider {
  private readonly fetchFn: typeof fetch;

  constructor(fetchFn: typeof fetch = fetch) {
    this.fetchFn = fetchFn;
  }

  async getStatus(settings: AppSettings, now = new Date()): Promise<BillingStatus> {
    const backendUrl = settings.credentials.managedProxyUrl.trim().replace(/\/+$/, '');
    const isManagedMode = settings.provider === 'managed_proxy';

    // Query backend whenever configured (authoritative quota, Pro entitlement, checkout URLs)
    if (backendUrl) {
      try {
        const clientId = await getOrCreateClientId();
        const res = await this.fetchFn(`${backendUrl}/v1/billing/status`, {
          headers: { 'X-TabBrief-Client-Id': clientId },
        });
        if (res.ok) {
          const remote = (await res.json()) as BillingStatus;
          if (!isManagedMode && !settings.simulateFreeLimitInByok) {
            return {
              ...remote,
              plan: remote.plan === 'free' ? 'byok' : remote.plan,
              dailyLimit: null,
              remainingToday: null,
              canGenerate: true,
            };
          }
          return remote;
        }
      } catch {
        // Offline / server not running yet -> fall through cleanly to local accounting
      }
    }

    const usage = await loadDailyUsage(now);
    const enforceFreeQuota = settings.simulateFreeLimitInByok || isManagedMode;

    if (!enforceFreeQuota) {
      return {
        plan: 'byok',
        dailyLimit: null,
        usedToday: usage.count,
        remainingToday: null,
        canGenerate: true,
      };
    }

    const remaining = Math.max(0, FREE_DAILY_LIMIT - usage.count);
    return {
      plan: 'free',
      dailyLimit: FREE_DAILY_LIMIT,
      usedToday: usage.count,
      remainingToday: remaining,
      canGenerate: remaining > 0,
    };
  }

  async recordGeneration(settings: AppSettings, now = new Date()): Promise<BillingStatus> {
    await incrementDailyUsage(now);
    return this.getStatus(settings, now);
  }

  async activateLicense(
    settings: AppSettings,
    licenseKey: string,
  ): Promise<LicenseActivationResponse> {
    const backendUrl = settings.credentials.managedProxyUrl.trim().replace(/\/+$/, '');
    if (!backendUrl) {
      return { activated: false, error: 'Backend server URL is not configured.' };
    }

    const clientId = await getOrCreateClientId();
    const res = await this.fetchFn(`${backendUrl}/v1/billing/license/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-TabBrief-Client-Id': clientId,
      },
      body: JSON.stringify({ licenseKey: licenseKey.trim() }),
    });

    const data = (await res.json().catch(() => ({}))) as LicenseActivationResponse;
    if (!res.ok || !data.activated) {
      return {
        activated: false,
        error: data.error || `License activation failed (${res.status})`,
      };
    }

    return data;
  }
}

export const defaultBillingProvider: BillingProvider = new LocalByokBillingProvider();
