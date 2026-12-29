export type UILanguage = 'ko' | 'en';
export type OutputLanguage = 'follow_ui' | 'ko' | 'en' | 'auto';
export type ComparisonPreset = 'auto' | 'saas' | 'shopping' | 'docs';
export type LLMProviderId = 'openai' | 'anthropic' | 'gemini' | 'managed_proxy';

export interface TabGroupInfo {
  id: number;
  title: string;
  color: string;
}

export interface TabItem {
  id: number;
  title: string;
  url: string;
  favIconUrl?: string;
  groupId: number;
  active: boolean;
  highlighted: boolean;
  discarded: boolean;
  supported: boolean;
  unsupportedReason?: string;
}

export type ExtractionMethod = 'dom' | 'fetch_fallback' | 'metadata_only';

export interface ExtractedTabContent {
  tabId: number;
  title: string;
  url: string;
  domain: string;
  description: string;
  headings: string[];
  pricingHints: string[];
  tables: string[];
  bodyText: string;
  method: ExtractionMethod;
  warning?: string;
  charCount: number;
}

export interface ComparisonColumn {
  id: string;
  label: string;
  type: 'text' | 'price' | 'rating' | 'boolean' | 'pros_cons';
}

export interface ComparisonCell {
  value: string;
  citationQuote?: string;
  highlightUrl?: string;
}

export interface ComparisonRow {
  tabId: number;
  entityName: string;
  sourceTitle: string;
  sourceUrl: string;
  extractionWarning?: string;
  cells: Record<string, ComparisonCell>;
}

export interface RecommendationItem {
  scenario: string;
  pick: string;
  reason: string;
}

export interface DecisionBrief {
  tldr: string;
  recommendations: RecommendationItem[];
  keyTradeoffs: string[];
}

export interface BriefResult {
  id: string;
  title: string;
  preset: ComparisonPreset;
  customCriteria: string;
  outputLanguage: OutputLanguage;
  pipelineMode: 'single_pass' | 'map_reduce';
  provider: LLMProviderId;
  model: string;
  createdAt: string;
  tabCount: number;
  brief: DecisionBrief;
  columns: ComparisonColumn[];
  rows: ComparisonRow[];
  warnings: string[];
}

export interface ProviderCredentials {
  openaiApiKey: string;
  anthropicApiKey: string;
  geminiApiKey: string;
  managedProxyUrl: string;
  managedAuthToken: string;
  licenseKey?: string;
}

export interface AppSettings {
  uiLanguage: UILanguage;
  outputLanguage: OutputLanguage;
  provider: LLMProviderId;
  models: Record<LLMProviderId, string>;
  credentials: ProviderCredentials;
  simulateFreeLimitInByok: boolean;
  notionDefaultPageId?: string;
}

export type BillingPlan = 'free' | 'byok' | 'pro_monthly' | 'pro_lifetime';

export interface DailyUsage {
  dateKey: string; // YYYY-MM-DD
  count: number;
}

export interface BillingStatus {
  plan: BillingPlan;
  dailyLimit: number | null; // null = unlimited
  usedToday: number;
  remainingToday: number | null;
  canGenerate: boolean;
  customerEmail?: string | null;
  checkoutUrls?: {
    proMonthly: string;
    proLifetime: string;
  };
}

export interface NotionStatus {
  connected: boolean;
  configured: boolean;
  workspaceName?: string;
  workspaceIcon?: string | null;
  connectedAt?: string;
}

export interface NotionPageOption {
  id: string;
  title: string;
  url: string;
}

export type PipelineStage =
  | 'checking_permissions'
  | 'extracting_tabs'
  | 'mapping_tabs'
  | 'synthesizing_brief'
  | 'done';

export interface ProgressUpdate {
  stage: PipelineStage;
  current?: number;
  total?: number;
  detail?: string;
}
