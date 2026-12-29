import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { FileBackedMemoryStore } from '../src/services/store.js';
import { buildNotionCreatePageBody } from '../src/services/notionBlocks.js';

const WEBHOOK_SECRET = 'test-webhook-secret';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setup(fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>) {
  const config = loadConfig({
    OPENAI_API_KEY: 'sk-test',
    LEMONSQUEEZY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    LEMONSQUEEZY_LIFETIME_VARIANT_ID: '999',
    LEMONSQUEEZY_MONTHLY_CHECKOUT_URL: 'https://shop.lemonsqueezy.com/checkout/buy/monthly',
    LEMONSQUEEZY_LIFETIME_CHECKOUT_URL: 'https://shop.lemonsqueezy.com/checkout/buy/lifetime',
    NOTION_CLIENT_ID: 'notion-client',
    NOTION_CLIENT_SECRET: 'notion-secret',
    PUBLIC_BASE_URL: 'https://api.tabbrief.test',
  });
  const store = new FileBackedMemoryStore();
  const fetchFn = vi.fn(
    fetchImpl ??
      (async () =>
        jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }], model: 'gpt-4.1-mini' })),
  );
  const app = createApp({ config, store, fetchFn: fetchFn as unknown as typeof fetch });
  return { app, store, fetchFn, config };
}

function completeRequest(clientId: string, briefSessionId?: string) {
  return new Request('http://local/v1/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-TabBrief-Client-Id': clientId },
    body: JSON.stringify({ systemPrompt: 'sys', userPrompt: 'user', briefSessionId }),
  });
}

describe('health', () => {
  it('reports ok', async () => {
    const { app } = setup();
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, notionConfigured: true });
  });
});

describe('managed proxy quota', () => {
  it('rejects requests without a client id', async () => {
    const { app } = setup();
    const res = await app.request('/v1/complete', {
      method: 'POST',
      body: JSON.stringify({ systemPrompt: 's', userPrompt: 'u' }),
    });
    expect(res.status).toBe(400);
  });

  it('allows 3 free briefs per day and returns 429 on the 4th', async () => {
    const { app, fetchFn } = setup();
    const clientId = 'tb_quota_client_1';
    for (let i = 1; i <= 3; i += 1) {
      const res = await app.request(completeRequest(clientId));
      expect(res.status).toBe(200);
      const data = (await res.json()) as { text: string; usage: { usedToday: number } };
      expect(data.text).toBe('{"ok":true}');
      expect(data.usage.usedToday).toBe(i);
    }
    const blocked = await app.request(completeRequest(clientId));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ code: 'QUOTA_EXCEEDED', dailyLimit: 3 });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('counts Map-Reduce sub-calls in one briefSessionId as a single brief', async () => {
    const { app } = setup();
    const clientId = 'tb_session_client';
    for (let i = 0; i < 5; i += 1) {
      const res = await app.request(completeRequest(clientId, 'session_alpha_01'));
      expect(res.status).toBe(200);
    }
    const status = await app.request('/v1/billing/status', {
      headers: { 'X-TabBrief-Client-Id': clientId },
    });
    expect(await status.json()).toMatchObject({ usedToday: 1, remainingToday: 2 });
  });

  it('gives pro_monthly users unlimited managed calls', async () => {
    const { app, store } = setup();
    const clientId = 'tb_pro_monthly_user';
    await store.setEntitlement({
      clientId,
      plan: 'pro_monthly',
      status: 'active',
      updatedAt: new Date().toISOString(),
    });
    for (let i = 0; i < 5; i += 1) {
      const res = await app.request(completeRequest(clientId));
      expect(res.status).toBe(200);
    }
  });
});

describe('billing', () => {
  it('returns checkout URLs bound to the client id', async () => {
    const { app } = setup();
    const res = await app.request('/v1/billing/status', {
      headers: { 'X-TabBrief-Client-Id': 'tb_checkout_client' },
    });
    const data = (await res.json()) as {
      plan: string;
      checkoutUrls: { proMonthly: string; proLifetime: string };
    };
    expect(data.plan).toBe('free');
    const monthly = new URL(data.checkoutUrls.proMonthly);
    expect(monthly.searchParams.get('checkout[custom][client_id]')).toBe('tb_checkout_client');
    expect(new URL(data.checkoutUrls.proLifetime).pathname).toContain('lifetime');
  });

  function signedWebhook(payload: unknown, secret = WEBHOOK_SECRET) {
    const raw = JSON.stringify(payload);
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    return new Request('http://local/v1/billing/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Signature': signature },
      body: raw,
    });
  }

  it('rejects webhooks with an invalid signature', async () => {
    const { app } = setup();
    const res = await app.request(
      signedWebhook({ meta: { event_name: 'order_created' } }, 'wrong-secret'),
    );
    expect(res.status).toBe(401);
  });

  it('activates pro_monthly on subscription_created and downgrades on expiry', async () => {
    const { app, store } = setup();
    const clientId = 'tb_webhook_client';
    const created = await app.request(
      signedWebhook({
        meta: { event_name: 'subscription_created', custom_data: { client_id: clientId } },
        data: { id: 'sub_123', attributes: { status: 'active', variant_id: 111, user_email: 'a@b.c' } },
      }),
    );
    expect(created.status).toBe(200);
    expect(await store.getEntitlement(clientId)).toMatchObject({
      plan: 'pro_monthly',
      status: 'active',
      subscriptionId: 'sub_123',
    });

    // Later events may omit custom_data; lookup by subscription id
    await app.request(
      signedWebhook({
        meta: { event_name: 'subscription_expired' },
        data: { id: 'sub_123', attributes: { status: 'expired' } },
      }),
    );
    expect(await store.getEntitlement(clientId)).toMatchObject({ plan: 'free', status: 'expired' });
  });

  it('maps the lifetime variant to pro_lifetime on order_created', async () => {
    const { app, store } = setup();
    const clientId = 'tb_lifetime_client';
    await app.request(
      signedWebhook({
        meta: { event_name: 'order_created', custom_data: { client_id: clientId } },
        data: { id: 'ord_1', attributes: { status: 'paid', variant_id: 999 } },
      }),
    );
    expect((await store.getEntitlement(clientId))?.plan).toBe('pro_lifetime');
  });

  it('activates a license key via Lemon Squeezy', async () => {
    const { app, store } = setup(async (url) => {
      if (url.includes('/licenses/activate')) {
        return jsonResponse({
          activated: true,
          license_key: { status: 'active' },
          meta: { variant_id: 999, customer_email: 'buyer@example.com' },
        });
      }
      return jsonResponse({}, 404);
    });
    const clientId = 'tb_license_client';
    const res = await app.request('/v1/billing/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-TabBrief-Client-Id': clientId },
      body: JSON.stringify({ licenseKey: 'LS-KEY-123' }),
    });
    expect(res.status).toBe(200);
    expect((await store.getEntitlement(clientId))?.plan).toBe('pro_lifetime');
  });
});

describe('notion oauth + export', () => {
  const brief = {
    title: 'CRM 비교',
    tabCount: 2,
    brief: {
      tldr: 'A가 가성비, B가 엔터프라이즈.',
      recommendations: [{ scenario: '스타트업', pick: 'A', reason: '저렴함' }],
      keyTradeoffs: ['가격 vs 기능'],
    },
    columns: [{ id: 'price', label: '가격' }],
    rows: [
      {
        entityName: 'A',
        sourceTitle: 'A pricing',
        sourceUrl: 'https://a.example.com/pricing',
        cells: { price: { value: '$10/mo', highlightUrl: 'https://a.example.com/pricing#:~:text=10' } },
      },
      {
        entityName: 'B',
        sourceTitle: 'B pricing',
        sourceUrl: 'https://b.example.com/pricing',
        cells: { price: { value: '$50/mo' } },
      },
    ],
  };

  it('builds a Notion page body with a native table', () => {
    const body = buildNotionCreatePageBody(brief, 'parent-page-id') as {
      parent: { page_id: string };
      children: Array<{ type: string }>;
    };
    expect(body.parent.page_id).toBe('parent-page-id');
    expect(body.children.some((b) => b.type === 'table')).toBe(true);
  });

  it('completes OAuth state flow then exports a page', async () => {
    const { app, fetchFn } = setup(async (url) => {
      if (url.endsWith('/oauth/token')) {
        return jsonResponse({
          access_token: 'notion-token',
          workspace_id: 'ws1',
          workspace_name: 'My WS',
          bot_id: 'bot1',
        });
      }
      if (url.endsWith('/v1/pages')) {
        return jsonResponse({ id: 'page123', url: 'https://notion.so/page123' });
      }
      return jsonResponse({}, 404);
    });
    const clientId = 'tb_notion_client';

    const start = await app.request(`/v1/notion/oauth/start?clientId=${clientId}&mode=json`);
    const { authorizeUrl } = (await start.json()) as { authorizeUrl: string };
    const state = new URL(authorizeUrl).searchParams.get('state');
    expect(state).toBeTruthy();
    expect(new URL(authorizeUrl).searchParams.get('redirect_uri')).toBe(
      'https://api.tabbrief.test/v1/notion/oauth/callback',
    );

    const callback = await app.request(`/v1/notion/oauth/callback?code=abc&state=${state}`);
    expect(callback.status).toBe(200);

    // State is single-use
    const replay = await app.request(`/v1/notion/oauth/callback?code=abc&state=${state}`);
    expect(replay.status).toBe(400);

    const status = await app.request('/v1/notion/status', {
      headers: { 'X-TabBrief-Client-Id': clientId },
    });
    expect(await status.json()).toMatchObject({ connected: true, workspaceName: 'My WS' });

    const exported = await app.request('/v1/notion/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-TabBrief-Client-Id': clientId },
      body: JSON.stringify({ parentPageId: 'parent-page-id', brief }),
    });
    expect(exported.status).toBe(200);
    expect(await exported.json()).toMatchObject({
      exported: true,
      pageId: 'page123',
      notionUrl: 'https://notion.so/page123',
    });

    const pageCall = fetchFn.mock.calls.find(([url]) => String(url).endsWith('/v1/pages'));
    const init = pageCall?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer notion-token');
  });

  it('rejects export when Notion is not connected', async () => {
    const { app } = setup();
    const res = await app.request('/v1/notion/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-TabBrief-Client-Id': 'tb_not_connected' },
      body: JSON.stringify({ parentPageId: 'x', brief }),
    });
    expect(res.status).toBe(401);
  });
});
