import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { extractClientId, type RouteDeps } from './proxy.js';
import {
  buildNotionCreatePageBody,
  type ExportBriefPayload,
} from '../services/notionBlocks.js';

const NOTION_VERSION = '2022-06-28';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createNotionRoutes(deps: RouteDeps) {
  const app = new Hono();
  const fetchFn = deps.fetchFn ?? fetch;

  app.get('/oauth/start', async (c) => {
    const clientId = extractClientId(
      c.req.query('clientId') || c.req.header('X-TabBrief-Client-Id'),
    );
    if (!clientId) {
      return c.json({ error: 'Missing or invalid clientId.' }, 400);
    }
    if (!deps.config.notionClientId || !deps.config.notionClientSecret) {
      return c.json({ error: 'Notion OAuth is not configured on the server.' }, 503);
    }

    const state = randomBytes(20).toString('hex');
    await deps.store.saveOAuthState(state, clientId);

    const authUrl = new URL('https://api.notion.com/v1/oauth/authorize');
    authUrl.searchParams.set('client_id', deps.config.notionClientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('owner', 'user');
    authUrl.searchParams.set('redirect_uri', deps.config.notionRedirectUri);
    authUrl.searchParams.set('state', state);

    if (c.req.query('mode') === 'json') {
      return c.json({ authorizeUrl: authUrl.toString() });
    }
    return c.redirect(authUrl.toString(), 302);
  });

  app.get('/oauth/callback', async (c) => {
    const code = c.req.query('code');
    const state = c.req.query('state');
    const oauthError = c.req.query('error');

    if (oauthError) {
      return c.html(
        renderOAuthPage(
          false,
          'Notion 연결이 취소되었습니다',
          `오류: ${escapeHtml(oauthError)}`,
        ),
        400,
      );
    }
    if (!code || !state) {
      return c.html(
        renderOAuthPage(false, '잘못된 OAuth 요청', 'code 또는 state가 누락되었습니다.'),
        400,
      );
    }

    const clientId = await deps.store.consumeOAuthState(state);
    if (!clientId) {
      return c.html(
        renderOAuthPage(
          false,
          '만료된 인증 세션',
          'TabBrief 사이드패널에서 다시 Notion 연결을 눌러 주세요.',
        ),
        400,
      );
    }

    const basicAuth = Buffer.from(
      `${deps.config.notionClientId}:${deps.config.notionClientSecret}`,
    ).toString('base64');

    const tokenRes = await fetchFn('https://api.notion.com/v1/oauth/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: deps.config.notionRedirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      return c.html(
        renderOAuthPage(false, 'Notion 토큰 교환 실패', escapeHtml(errText.slice(0, 200))),
        502,
      );
    }

    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      workspace_id: string;
      workspace_name?: string;
      workspace_icon?: string | null;
      bot_id: string;
    };

    const workspaceName = tokenData.workspace_name || 'Notion Workspace';
    await deps.store.setNotionConnection({
      clientId,
      accessToken: tokenData.access_token,
      workspaceId: tokenData.workspace_id,
      workspaceName,
      workspaceIcon: tokenData.workspace_icon ?? null,
      botId: tokenData.bot_id,
      connectedAt: new Date().toISOString(),
    });

    return c.html(
      renderOAuthPage(
        true,
        `${escapeHtml(workspaceName)} 연결 완료!`,
        '이제 이 탭을 닫고 TabBrief 사이드패널에서 원클릭으로 Notion에 저장할 수 있습니다.',
      ),
    );
  });

  app.get('/status', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }

    const conn = await deps.store.getNotionConnection(clientId);
    if (!conn) {
      return c.json({
        connected: false,
        configured: Boolean(deps.config.notionClientId && deps.config.notionClientSecret),
      });
    }

    return c.json({
      connected: true,
      configured: true,
      workspaceName: conn.workspaceName,
      workspaceIcon: conn.workspaceIcon ?? null,
      connectedAt: conn.connectedAt,
    });
  });

  app.post('/disconnect', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }
    await deps.store.deleteNotionConnection(clientId);
    return c.json({ disconnected: true });
  });

  app.get('/pages', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }

    const conn = await deps.store.getNotionConnection(clientId);
    if (!conn) {
      return c.json({ error: 'Notion is not connected.' }, 401);
    }

    const res = await fetchFn('https://api.notion.com/v1/search', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filter: { value: 'page', property: 'object' },
        sort: { direction: 'descending', timestamp: 'last_edited_time' },
        page_size: 20,
      }),
    });

    if (!res.ok) {
      return c.json({ error: `Notion search failed (${res.status})` }, 502);
    }

    const data = (await res.json()) as {
      results?: Array<{
        id: string;
        url?: string;
        properties?: Record<string, { type?: string; title?: Array<{ plain_text?: string }> }>;
      }>;
    };

    const pages = (data.results ?? []).map((page) => {
      let title = 'Untitled Page';
      if (page.properties) {
        for (const prop of Object.values(page.properties)) {
          if (prop.type === 'title' && Array.isArray(prop.title) && prop.title.length > 0) {
            title = prop.title.map((t) => t.plain_text ?? '').join('') || title;
            break;
          }
        }
      }
      return { id: page.id, title, url: page.url ?? '' };
    });

    return c.json({ pages });
  });

  app.post('/export', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json({ error: 'Missing or invalid X-TabBrief-Client-Id header.' }, 400);
    }

    const conn = await deps.store.getNotionConnection(clientId);
    if (!conn) {
      return c.json({ error: 'Notion is not connected.' }, 401);
    }

    const body = (await c.req.json().catch(() => null)) as {
      parentPageId?: string;
      brief?: ExportBriefPayload;
    } | null;

    if (!body?.parentPageId || !body?.brief) {
      return c.json({ error: 'parentPageId and brief are required.' }, 400);
    }

    const notionPayload = buildNotionCreatePageBody(body.brief, body.parentPageId);

    const res = await fetchFn('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(notionPayload),
    });

    if (!res.ok) {
      const errText = await res.text();
      return c.json(
        { error: `Notion export failed (${res.status}): ${errText.slice(0, 240)}` },
        502,
      );
    }

    const created = (await res.json()) as { id: string; url: string };
    return c.json({
      exported: true,
      pageId: created.id,
      notionUrl: created.url,
    });
  });

  return app;
}

function renderOAuthPage(success: boolean, title: string, message: string): string {
  const accent = success ? '#4F46E5' : '#DC2626';
  const badge = success ? '✓ Connected' : '✕ Error';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>TabBrief — Notion OAuth</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background:#f8fafc; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
    .card { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; max-width:420px; width:90%; box-shadow:0 8px 30px rgba(15,23,42,0.06); text-align:center; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; color:#fff; background:${accent}; margin-bottom:12px; }
    h1 { font-size:18px; margin:0 0 8px; }
    p { font-size:13px; color:#475569; line-height:1.6; margin:0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${badge}</div>
    <h1>${title}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}
