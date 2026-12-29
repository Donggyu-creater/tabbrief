import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { ServerConfig } from './config.js';
import type { TabBriefStore } from './services/store.js';
import { createProxyRoutes } from './routes/proxy.js';
import { createBillingRoutes } from './routes/billing.js';
import { createNotionRoutes } from './routes/notion.js';

export interface AppDependencies {
  config: ServerConfig;
  store: TabBriefStore;
  fetchFn?: typeof fetch;
}

export function createApp(deps: AppDependencies) {
  const app = new Hono();

  app.use(
    '*',
    cors({
      origin: deps.config.allowedOrigins === '*' ? '*' : deps.config.allowedOrigins.split(','),
      allowHeaders: [
        'Content-Type',
        'Authorization',
        'X-TabBrief-Client-Id',
        'X-Signature',
      ],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
    }),
  );

  app.get('/health', (c) =>
    c.json({
      ok: true,
      service: 'tabbrief-server',
      version: '0.2.0',
      storeBackend: deps.config.firestoreDatabaseId ? 'firestore' : 'memory',
      managedProvider: deps.config.managedLlmProvider,
      managedModel: deps.config.managedLlmModel,
      notionConfigured: Boolean(
        deps.config.notionClientId && deps.config.notionClientSecret,
      ),
    }),
  );

  app.route('/v1', createProxyRoutes(deps));
  app.route('/v1/billing', createBillingRoutes(deps));
  app.route('/v1/notion', createNotionRoutes(deps));

  return app;
}
