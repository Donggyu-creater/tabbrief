import { Hono } from 'hono';
import { extractClientId, type RouteDeps } from './proxy.js';
import { getUtcDateKey } from '../services/store.js';
import {
  activateLemonSqueezyLicense,
  processLemonSqueezyWebhook,
  verifyLemonSqueezySignature,
  type LemonSqueezyWebhookPayload,
} from '../services/lemonSqueezy.js';

export function createBillingRoutes(deps: RouteDeps) {
  const app = new Hono();

  app.get('/status', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }

    const dateKey = getUtcDateKey();
    const [usedToday, entitlement] = await Promise.all([
      deps.store.getDailyUsage(clientId, dateKey),
      deps.store.getEntitlement(clientId),
    ]);

    const activePlan =
      entitlement && entitlement.status === 'active' ? entitlement.plan : 'free';
    const isUnlimitedManaged = activePlan === 'pro_monthly';
    const dailyLimit = isUnlimitedManaged ? null : deps.config.freeDailyLimit;
    const remainingToday =
      dailyLimit === null ? null : Math.max(0, dailyLimit - usedToday);

    // Append checkout custom[client_id] so Lemon Squeezy webhooks automatically bind the purchase!
    const appendClientParam = (baseUrl: string) => {
      try {
        const u = new URL(baseUrl);
        u.searchParams.set('checkout[custom][client_id]', clientId);
        return u.toString();
      } catch {
        return baseUrl;
      }
    };

    return c.json({
      plan: activePlan,
      dailyLimit,
      usedToday,
      remainingToday,
      canGenerate: remainingToday === null || remainingToday > 0,
      customerEmail: entitlement?.customerEmail ?? null,
      checkoutUrls: {
        proMonthly: appendClientParam(deps.config.lemonSqueezyMonthlyCheckoutUrl),
        proLifetime: appendClientParam(deps.config.lemonSqueezyLifetimeCheckoutUrl),
      },
    });
  });

  app.post('/license/activate', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }

    const body = (await c.req.json().catch(() => null)) as {
      licenseKey?: string;
    } | null;
    const licenseKey = body?.licenseKey?.trim();
    if (!licenseKey) {
      return c.json({ error: 'licenseKey is required.' }, 400);
    }

    const verification = await activateLemonSqueezyLicense(
      licenseKey,
      `tabbrief-${clientId.slice(0, 12)}`,
      deps.config,
      deps.fetchFn ?? fetch,
    );

    if (!verification.valid || !verification.plan) {
      return c.json(
        { error: verification.error || 'License verification failed.' },
        400,
      );
    }

    await deps.store.setEntitlement({
      clientId,
      plan: verification.plan,
      status: 'active',
      licenseKey,
      customerEmail: verification.customerEmail,
      updatedAt: new Date().toISOString(),
    });

    return c.json({
      activated: true,
      plan: verification.plan,
      customerEmail: verification.customerEmail ?? null,
    });
  });

  app.post('/webhook', async (c) => {
    const rawBody = await c.req.text();
    const signature = c.req.header('X-Signature');

    if (!deps.config.lemonSqueezyWebhookSecret) {
      return c.json({ error: 'LEMONSQUEEZY_WEBHOOK_SECRET is not configured.' }, 500);
    }

    const validSig = verifyLemonSqueezySignature(
      rawBody,
      signature,
      deps.config.lemonSqueezyWebhookSecret,
    );
    if (!validSig) {
      return c.json({ error: 'Invalid webhook signature.' }, 401);
    }

    let payload: LemonSqueezyWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as LemonSqueezyWebhookPayload;
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const outcome = await processLemonSqueezyWebhook(payload, deps.store, deps.config);
    return c.json({ ok: true, ...outcome });
  });

  return app;
}
