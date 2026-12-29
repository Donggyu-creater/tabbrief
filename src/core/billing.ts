import type { AppSettings, BillingStatus } from './types';
import { incrementDailyUsage, loadDailyUsage } from './storage';

export const FREE_DAILY_LIMIT = 3;

export interface BillingProvider {
  getStatus(settings: AppSettings, now?: Date): Promise<BillingStatus>;
  recordGeneration(settings: AppSettings, now?: Date): Promise<BillingStatus>;
}

/**
 * Week 1 local billing & quota implementation.
 * - BYOK providers default to unlimited unless `simulateFreeLimitInByok` is enabled for testing.
 * - Week 2 can swap or decorate this with ExtensionPay / LemonSqueezy / Stripe license verification.
 */
export class LocalByokBillingProvider implements BillingProvider {
  async getStatus(settings: AppSettings, now = new Date()): Promise<BillingStatus> {
    const usage = await loadDailyUsage(now);
    const isByokProvider = settings.provider !== 'managed_proxy';
    const enforceFreeQuota = settings.simulateFreeLimitInByok || !isByokProvider;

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
}

export const defaultBillingProvider: BillingProvider = new LocalByokBillingProvider();
