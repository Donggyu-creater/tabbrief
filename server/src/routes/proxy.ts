import { Hono } from 'hono';
import type { ServerConfig } from '../config.js';
import { getUtcDateKey, type TabBriefStore } from '../services/store.js';
import { callUpstreamLLM, type ProxyCompletionInput } from '../services/llmUpstream.js';

export interface RouteDeps {
  config: ServerConfig;
  store: TabBriefStore;
  fetchFn?: typeof fetch;
}

const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;

export function extractClientId(rawHeader?: string | null): string | null {
  if (!rawHeader) return null;
  const trimmed = rawHeader.trim();
  return CLIENT_ID_RE.test(trimmed) ? trimmed : null;
}

export function createProxyRoutes(deps: RouteDeps) {
  const app = new Hono();
  // Tracks briefSessionIds so multi-step Map-Reduce calls within one brief count as 1 generation (max 25 sub-calls)
  const sessionSubCalls = new Map<string, number>();

  app.post('/complete', async (c) => {
    const clientId = extractClientId(c.req.header('X-TabBrief-Client-Id'));
    if (!clientId) {
      return c.json(
        { error: 'Missing or invalid X-TabBrief-Client-Id header.' },
        400,
      );
    }

    const body = (await c.req.json().catch(() => null)) as
      | (ProxyCompletionInput & { briefSessionId?: string })
      | null;
    if (!body?.systemPrompt || !body?.userPrompt) {
      return c.json({ error: 'systemPrompt and userPrompt are required.' }, 400);
    }

    const dateKey = getUtcDateKey();
    const entitlement = await deps.store.getEntitlement(clientId);
    const hasUnlimitedManaged =
      entitlement?.status === 'active' && entitlement.plan === 'pro_monthly';

    const sessionKey =
      body.briefSessionId && CLIENT_ID_RE.test(body.briefSessionId)
        ? `${clientId}:${dateKey}:${body.briefSessionId}`
        : null;

    const existingSubCalls = sessionKey ? (sessionSubCalls.get(sessionKey) ?? 0) : 0;
    const isContinuationOfCountedBrief = existingSubCalls > 0 && existingSubCalls < 25;

    let usedToday = await deps.store.getDailyUsage(clientId, dateKey);

    if (!hasUnlimitedManaged && !isContinuationOfCountedBrief) {
      if (usedToday >= deps.config.freeDailyLimit) {
        return c.json(
          {
            code: 'QUOTA_EXCEEDED',
            error: `Daily free limit (${deps.config.freeDailyLimit}/day) reached. Upgrade to Pro Monthly ($8/mo) or switch to BYOK.`,
            usedToday,
            dailyLimit: deps.config.freeDailyLimit,
          },
          429,
        );
      }
    }

    const hasUpstreamKey =
      (deps.config.managedLlmProvider === 'openai' && Boolean(deps.config.openaiApiKey)) ||
      (deps.config.managedLlmProvider === 'gemini' && Boolean(deps.config.geminiApiKey)) ||
      (deps.config.managedLlmProvider === 'anthropic' && Boolean(deps.config.anthropicApiKey));

    if (!hasUpstreamKey) {
      return c.json(
        {
          code: 'CLOUD_NOT_CONFIGURED',
          error:
            'TabBrief Cloud managed proxy is rolling out soon. Please switch to BYOK (OpenAI, Gemini, or Anthropic API key) in Settings.',
        },
        503,
      );
    }

    try {
      const result = await callUpstreamLLM(body, deps.config, deps.fetchFn ?? fetch);

      if (!isContinuationOfCountedBrief) {
        usedToday = await deps.store.incrementDailyUsage(clientId, dateKey);
      }
      if (sessionKey) {
        sessionSubCalls.set(sessionKey, existingSubCalls + 1);
      }

      return c.json({
        text: result.text,
        model: result.model,
        provider: result.provider,
        usage: {
          usedToday,
          dailyLimit: hasUnlimitedManaged ? null : deps.config.freeDailyLimit,
          plan: entitlement?.status === 'active' ? entitlement.plan : 'free',
        },
      });
    } catch (err) {
      return c.json(
        { error: (err as Error).message || 'Upstream LLM proxy request failed.' },
        502,
      );
    }
  });

  return app;
}
