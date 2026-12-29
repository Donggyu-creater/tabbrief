export type UpstreamProvider = 'openai' | 'gemini' | 'anthropic';

export interface ServerConfig {
  port: number;
  publicBaseUrl: string;
  sessionSecret: string;
  allowedOrigins: string;
  managedLlmProvider: UpstreamProvider;
  managedLlmModel: string;
  openaiApiKey: string;
  geminiApiKey: string;
  anthropicApiKey: string;
  freeDailyLimit: number;
  lemonSqueezyApiKey: string;
  lemonSqueezyWebhookSecret: string;
  lemonSqueezyMonthlyVariantId: string;
  lemonSqueezyLifetimeVariantId: string;
  lemonSqueezyMonthlyCheckoutUrl: string;
  lemonSqueezyLifetimeCheckoutUrl: string;
  notionClientId: string;
  notionClientSecret: string;
  notionRedirectUri: string;
  dataFilePath?: string;
  firestoreDatabaseId?: string;
  gcpProjectId?: string;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const port = Number(env.PORT || 8787);
  const publicBaseUrl = (env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  const rawProvider = (env.MANAGED_LLM_PROVIDER || 'openai').toLowerCase();
  const managedLlmProvider: UpstreamProvider =
    rawProvider === 'gemini' || rawProvider === 'anthropic' ? rawProvider : 'openai';

  const defaultModelByProvider: Record<UpstreamProvider, string> = {
    openai: 'gpt-4.1-mini',
    gemini: 'gemini-3.5-flash-lite',
    anthropic: 'claude-3-5-haiku-latest',
  };

  return {
    port: Number.isFinite(port) ? port : 8787,
    publicBaseUrl,
    sessionSecret: env.SESSION_SECRET || 'dev-insecure-session-secret-change-me',
    allowedOrigins: env.ALLOWED_ORIGINS || '*',
    managedLlmProvider,
    managedLlmModel: env.MANAGED_LLM_MODEL || defaultModelByProvider[managedLlmProvider],
    openaiApiKey: env.OPENAI_API_KEY || '',
    geminiApiKey: env.GEMINI_API_KEY || '',
    anthropicApiKey: env.ANTHROPIC_API_KEY || '',
    freeDailyLimit: Math.max(1, Number(env.FREE_DAILY_LIMIT || 3)),
    lemonSqueezyApiKey: env.LEMONSQUEEZY_API_KEY || '',
    lemonSqueezyWebhookSecret: env.LEMONSQUEEZY_WEBHOOK_SECRET || '',
    lemonSqueezyMonthlyVariantId: env.LEMONSQUEEZY_MONTHLY_VARIANT_ID || '',
    lemonSqueezyLifetimeVariantId: env.LEMONSQUEEZY_LIFETIME_VARIANT_ID || '',
    lemonSqueezyMonthlyCheckoutUrl:
      env.LEMONSQUEEZY_MONTHLY_CHECKOUT_URL ||
      'https://tabbrief.lemonsqueezy.com/checkout/buy/monthly-variant',
    lemonSqueezyLifetimeCheckoutUrl:
      env.LEMONSQUEEZY_LIFETIME_CHECKOUT_URL ||
      'https://tabbrief.lemonsqueezy.com/checkout/buy/lifetime-variant',
    notionClientId: env.NOTION_CLIENT_ID || '',
    notionClientSecret: env.NOTION_CLIENT_SECRET || '',
    notionRedirectUri:
      env.NOTION_REDIRECT_URI || `${publicBaseUrl}/v1/notion/oauth/callback`,
    dataFilePath: env.DATA_FILE_PATH,
    firestoreDatabaseId: env.FIRESTORE_DATABASE_ID?.trim() || undefined,
    gcpProjectId: (env.GOOGLE_CLOUD_PROJECT || env.GCP_PROJECT_ID)?.trim() || undefined,
  };
}
