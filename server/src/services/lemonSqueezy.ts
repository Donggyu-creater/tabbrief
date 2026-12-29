import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ServerConfig } from '../config.js';
import type { EntitlementRecord, ServerPlan, TabBriefStore } from './store.js';

export interface LicenseActivationResult {
  valid: boolean;
  plan?: ServerPlan;
  customerEmail?: string;
  error?: string;
}

/**
 * Verifies Lemon Squeezy webhook HMAC-SHA256 signature (`X-Signature`) in constant time.
 */
export function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const expectedHex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Activates or validates a Lemon Squeezy license key and maps it to a TabBrief plan.
 */
export async function activateLemonSqueezyLicense(
  licenseKey: string,
  instanceName: string,
  config: ServerConfig,
  fetchFn: typeof fetch = fetch,
): Promise<LicenseActivationResult> {
  const cleanedKey = licenseKey.trim();
  if (!cleanedKey) {
    return { valid: false, error: 'License key is required.' };
  }

  const formBody = new URLSearchParams({
    license_key: cleanedKey,
    instance_name: instanceName,
  });

  const activateRes = await fetchFn('https://api.lemonsqueezy.com/v1/licenses/activate', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });

  let payload = (await activateRes.json()) as {
    activated?: boolean;
    valid?: boolean;
    error?: string | null;
    license_key?: { status?: string };
    meta?: { variant_id?: number | string; customer_email?: string; variant_name?: string };
  };

  // If already activated for this instance or limit reached, validate status cleanly
  if (!payload.activated && !payload.valid) {
    const validateRes = await fetchFn('https://api.lemonsqueezy.com/v1/licenses/validate', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ license_key: cleanedKey }).toString(),
    });
    if (validateRes.ok) {
      payload = (await validateRes.json()) as typeof payload;
    }
  }

  const isActive =
    Boolean(payload.activated || payload.valid) &&
    payload.license_key?.status !== 'expired' &&
    payload.license_key?.status !== 'disabled';

  if (!isActive) {
    return {
      valid: false,
      error: payload.error || 'Invalid or inactive Lemon Squeezy license key.',
    };
  }

  const variantId = String(payload.meta?.variant_id ?? '');
  const variantName = (payload.meta?.variant_name ?? '').toLowerCase();
  let plan: ServerPlan = 'pro_monthly';

  if (
    (config.lemonSqueezyLifetimeVariantId &&
      variantId === config.lemonSqueezyLifetimeVariantId) ||
    variantName.includes('lifetime')
  ) {
    plan = 'pro_lifetime';
  }

  return {
    valid: true,
    plan,
    customerEmail: payload.meta?.customer_email,
  };
}

export interface LemonSqueezyWebhookPayload {
  meta?: {
    event_name?: string;
    custom_data?: {
      client_id?: string;
    };
  };
  data?: {
    id?: string;
    attributes?: {
      status?: string;
      variant_id?: number | string;
      variant_name?: string;
      user_email?: string;
    };
  };
}

export async function processLemonSqueezyWebhook(
  payload: LemonSqueezyWebhookPayload,
  store: TabBriefStore,
  config: ServerConfig,
): Promise<{ handled: boolean; eventName: string; clientId?: string; plan?: ServerPlan }> {
  const eventName = payload.meta?.event_name || 'unknown';
  const subscriptionId = payload.data?.id ? String(payload.data.id) : undefined;
  let clientId = payload.meta?.custom_data?.client_id;

  if (!clientId && subscriptionId) {
    const existing = await store.findEntitlementBySubscriptionId(subscriptionId);
    clientId = existing?.clientId;
  }

  if (!clientId) {
    return { handled: false, eventName };
  }

  const attrs = payload.data?.attributes ?? {};
  const variantId = String(attrs.variant_id ?? '');
  const variantName = (attrs.variant_name ?? '').toLowerCase();
  const isLifetime =
    (config.lemonSqueezyLifetimeVariantId &&
      variantId === config.lemonSqueezyLifetimeVariantId) ||
    variantName.includes('lifetime');

  let nextRecord: EntitlementRecord | null = null;

  if (
    eventName === 'order_created' ||
    eventName === 'subscription_created' ||
    eventName === 'subscription_updated'
  ) {
    const statusRaw = (attrs.status || 'active').toLowerCase();
    const isGood =
      statusRaw === 'active' || statusRaw === 'on_trial' || statusRaw === 'paid';
    nextRecord = {
      clientId,
      plan: isGood ? (isLifetime ? 'pro_lifetime' : 'pro_monthly') : 'free',
      status: isGood ? 'active' : statusRaw === 'cancelled' ? 'cancelled' : 'expired',
      subscriptionId,
      customerEmail: attrs.user_email,
      updatedAt: new Date().toISOString(),
    };
  } else if (
    eventName === 'subscription_cancelled' ||
    eventName === 'subscription_expired'
  ) {
    nextRecord = {
      clientId,
      plan: 'free',
      status: eventName === 'subscription_cancelled' ? 'cancelled' : 'expired',
      subscriptionId,
      customerEmail: attrs.user_email,
      updatedAt: new Date().toISOString(),
    };
  }

  if (!nextRecord) {
    return { handled: false, eventName, clientId };
  }

  await store.setEntitlement(nextRecord);
  return { handled: true, eventName, clientId, plan: nextRecord.plan };
}
