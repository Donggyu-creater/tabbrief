import type {
  BriefResult,
  ComparisonCell,
  ComparisonColumn,
  ComparisonPreset,
  ComparisonRow,
  ExtractedTabContent,
  OutputLanguage,
  ProgressUpdate,
  UILanguage,
} from './types';
import { type LLMProvider, parseJsonResponse } from './llmProvider';
import { buildTextFragmentUrl } from './textFragment';
import { computePerTabCharBudget } from '../content/domExtractor';

export const MAP_REDUCE_TAB_THRESHOLD = 12;
export const MAP_REDUCE_CHAR_THRESHOLD = 52_000;
const MAP_CONCURRENCY = 3;

export interface PipelineOptions {
  tabs: ExtractedTabContent[];
  preset: ComparisonPreset;
  customCriteria: string;
  outputLanguage: OutputLanguage;
  uiLanguage: UILanguage;
  provider: LLMProvider;
  onProgress?: (update: ProgressUpdate) => void;
  signal?: AbortSignal;
}

interface RawMappedTab {
  entityName: string;
  summary: string;
  pricing: string;
  keyFacts: Array<{ label: string; value: string; quote?: string }>;
  pros: string[];
  cons: string[];
  bestFor: string;
}

interface RawBriefPayload {
  title?: string;
  brief?: {
    tldr?: string;
    recommendations?: Array<{ scenario?: string; pick?: string; reason?: string }>;
    keyTradeoffs?: string[];
  };
  columns?: Array<{
    id?: string;
    label?: string;
    type?: ComparisonColumn['type'];
  }>;
  rows?: Array<{
    tabId?: number;
    entityName?: string;
    cells?: Record<string, { value?: string; citationQuote?: string } | string>;
  }>;
}

export function shouldUseMapReduce(tabs: ExtractedTabContent[]): boolean {
  if (tabs.length > MAP_REDUCE_TAB_THRESHOLD) return true;
  const totalChars = tabs.reduce((sum, item) => sum + item.charCount, 0);
  return totalChars > MAP_REDUCE_CHAR_THRESHOLD;
}

export async function runComparisonPipeline(options: PipelineOptions): Promise<BriefResult> {
  const {
    tabs,
    preset,
    customCriteria,
    outputLanguage,
    uiLanguage,
    provider,
    onProgress,
    signal,
  } = options;

  if (tabs.length === 0) {
    throw new Error('No extracted tabs provided to comparison pipeline.');
  }

  const useMapReduce = shouldUseMapReduce(tabs);
  const languageDirective = resolveLanguageInstruction(outputLanguage, uiLanguage);
  const presetDirective = getPresetInstruction(preset);

  let synthesisInputBlock: string;

  if (useMapReduce) {
    let completed = 0;
    onProgress?.({ stage: 'mapping_tabs', current: 0, total: tabs.length });

    const mappedSummaries = await runWithConcurrency(tabs, MAP_CONCURRENCY, async (tab) => {
      const mapped = await mapSingleTab({
        tab,
        presetDirective,
        customCriteria,
        languageDirective,
        provider,
        signal,
      });
      completed += 1;
      onProgress?.({ stage: 'mapping_tabs', current: completed, total: tabs.length });
      return { tab, mapped };
    });

    synthesisInputBlock = mappedSummaries
      .map(({ tab, mapped }) =>
        JSON.stringify({
          tabId: tab.tabId,
          url: tab.url,
          domain: tab.domain,
          title: tab.title,
          ...mapped,
        }),
      )
      .join('\n');
  } else {
    const budgetPerTab = computePerTabCharBudget(tabs.length, 46_000);
    synthesisInputBlock = tabs
      .map((tab) => formatTabForSinglePass(tab, budgetPerTab))
      .join('\n\n---\n\n');
  }

  onProgress?.({ stage: 'synthesizing_brief' });

  const systemPrompt = [
    'You are TabBrief, a ruthless research analyst who compresses multiple browser tabs into one structured, decision-ready comparison matrix and executive brief.',
    'Rules:',
    '1. Ground every fact in the provided tab content. Never fabricate prices, specs, or URLs. If a tab does not mention an attribute, write "Not listed" (or "명시 없음" in Korean).',
    '2. Create 4 to 6 high-signal comparison columns tailored to the tabs and preset. Keep cell values concise (scannable in a narrow browser side panel).',
    '3. For key factual cells (especially pricing, limits, key specs), include `citationQuote`: a short exact verbatim snippet (5 to 14 words) copied from that tab so the browser can highlight it with #:~:text=.',
    '4. Every row MUST include the exact numeric `tabId` from the input.',
    `5. ${languageDirective}`,
    '6. Output valid JSON strictly matching the requested schema.',
  ].join('\n');

  const userPrompt = [
    `Preset focus: ${presetDirective}`,
    customCriteria.trim()
      ? `User custom criteria / decision question: ${customCriteria.trim()}`
      : 'User custom criteria: None specified (infer the most useful decision dimensions).',
    '',
    'Return ONLY JSON matching this exact shape:',
    `{
  "title": "Short title for this comparison (max 60 chars)",
  "brief": {
    "tldr": "2-3 sentence decisive executive summary comparing the options",
    "recommendations": [
      { "scenario": "Best for ...", "pick": "Entity name", "reason": "Concise grounded reason" }
    ],
    "keyTradeoffs": ["Tradeoff bullet 1", "Tradeoff bullet 2"]
  },
  "columns": [
    { "id": "pricing", "label": "Pricing", "type": "price" },
    { "id": "core_features", "label": "Core Features", "type": "text" },
    { "id": "pros_cons", "label": "Pros / Cons", "type": "pros_cons" }
  ],
  "rows": [
    {
      "tabId": 123,
      "entityName": "Product or Topic Name",
      "cells": {
        "pricing": { "value": "$12/mo (Free tier available)", "citationQuote": "exact short phrase from source page" }
      }
    }
  ]
}`,
    '',
    `Source tabs (${tabs.length} total, mode: ${useMapReduce ? 'map-reduce summaries' : 'direct extracts'}):`,
    synthesisInputBlock,
  ].join('\n');

  const completion = await provider.completeJson({
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    maxTokens: 4096,
    signal,
  });

  const parsed = parseJsonResponse<RawBriefPayload>(completion.text);
  const result = normalizeBriefResult({
    raw: parsed,
    tabs,
    preset,
    customCriteria,
    outputLanguage,
    pipelineMode: useMapReduce ? 'map_reduce' : 'single_pass',
    provider: completion.provider,
    model: completion.model,
  });

  onProgress?.({ stage: 'done' });
  return result;
}

async function mapSingleTab(args: {
  tab: ExtractedTabContent;
  presetDirective: string;
  customCriteria: string;
  languageDirective: string;
  provider: LLMProvider;
  signal?: AbortSignal;
}): Promise<RawMappedTab> {
  const { tab, presetDirective, customCriteria, languageDirective, provider, signal } = args;

  const systemPrompt = [
    'Extract structured comparison facts from a single web page into compact JSON.',
    'Never guess missing prices or specs. Preserve short verbatim quotes from the page in `quote` for browser highlight links.',
    languageDirective,
  ].join('\n');

  const userPrompt = [
    `Preset focus: ${presetDirective}`,
    customCriteria.trim() ? `Extra criteria to capture: ${customCriteria.trim()}` : '',
    'Return ONLY JSON:',
    '{"entityName":"...","summary":"1-2 sentences","pricing":"...","keyFacts":[{"label":"...","value":"...","quote":"exact short verbatim phrase"}],"pros":["..."],"cons":["..."],"bestFor":"..."}',
    '',
    formatTabForSinglePass(tab, 5500),
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await provider.completeJson({
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 900,
      signal,
    });
    const parsed = parseJsonResponse<Partial<RawMappedTab>>(res.text);
    return {
      entityName: parsed.entityName || tab.title,
      summary: parsed.summary || tab.description || '',
      pricing: parsed.pricing || 'Not listed',
      keyFacts: Array.isArray(parsed.keyFacts) ? parsed.keyFacts.slice(0, 8) : [],
      pros: Array.isArray(parsed.pros) ? parsed.pros.slice(0, 4) : [],
      cons: Array.isArray(parsed.cons) ? parsed.cons.slice(0, 4) : [],
      bestFor: parsed.bestFor || '',
    };
  } catch {
    // Graceful fallback so one failing map call doesn't fail all 20 tabs
    return {
      entityName: tab.title,
      summary: tab.description || tab.bodyText.slice(0, 320),
      pricing: tab.pricingHints.slice(0, 3).join('; ') || 'Not listed',
      keyFacts: tab.headings.slice(0, 4).map((h) => ({ label: 'Section', value: h })),
      pros: [],
      cons: [],
      bestFor: '',
    };
  }
}

function formatTabForSinglePass(tab: ExtractedTabContent, maxChars: number): string {
  const parts: string[] = [
    `[TAB id=${tab.tabId}]`,
    `Title: ${tab.title}`,
    `URL: ${tab.url}`,
  ];
  if (tab.description) parts.push(`Description: ${tab.description}`);
  if (tab.pricingHints.length > 0) {
    parts.push(`Pricing Signals: ${tab.pricingHints.slice(0, 8).join(' | ')}`);
  }
  if (tab.headings.length > 0) {
    parts.push(`Headings: ${tab.headings.slice(0, 10).join(' / ')}`);
  }
  if (tab.tables.length > 0) {
    parts.push(`Tables:\n${tab.tables.slice(0, 2).join('\n\n')}`);
  }
  const headerLength = parts.join('\n').length;
  const remaining = Math.max(400, maxChars - headerLength);
  if (tab.bodyText) {
    parts.push(`Content:\n${tab.bodyText.slice(0, remaining)}`);
  }
  return parts.join('\n');
}

function normalizeBriefResult(args: {
  raw: RawBriefPayload;
  tabs: ExtractedTabContent[];
  preset: ComparisonPreset;
  customCriteria: string;
  outputLanguage: OutputLanguage;
  pipelineMode: 'single_pass' | 'map_reduce';
  provider: BriefResult['provider'];
  model: string;
}): BriefResult {
  const { raw, tabs, preset, customCriteria, outputLanguage, pipelineMode, provider, model } = args;
  const tabById = new Map(tabs.map((t) => [t.tabId, t]));

  const columns: ComparisonColumn[] =
    Array.isArray(raw.columns) && raw.columns.length > 0
      ? raw.columns
          .filter((c) => c && (c.id || c.label))
          .slice(0, 8)
          .map((c, idx) => ({
            id: sanitizeColumnId(c.id || c.label || `col_${idx + 1}`),
            label: (c.label || c.id || `Column ${idx + 1}`).trim(),
            type: isValidColumnType(c.type) ? c.type : 'text',
          }))
      : [
          { id: 'pricing', label: 'Pricing', type: 'price' },
          { id: 'highlights', label: 'Highlights', type: 'text' },
          { id: 'pros_cons', label: 'Pros / Cons', type: 'pros_cons' },
        ];

  const usedTabIds = new Set<number>();
  const rows: ComparisonRow[] = [];

  if (Array.isArray(raw.rows)) {
    for (const rawRow of raw.rows) {
      if (!rawRow) continue;
      const matchedTab =
        (typeof rawRow.tabId === 'number' ? tabById.get(rawRow.tabId) : undefined) ??
        tabs.find((t) => !usedTabIds.has(t.tabId));

      if (!matchedTab) continue;
      usedTabIds.add(matchedTab.tabId);

      const normalizedCells: Record<string, ComparisonCell> = {};
      for (const col of columns) {
        const rawCell = rawRow.cells?.[col.id];
        if (typeof rawCell === 'string') {
          normalizedCells[col.id] = {
            value: rawCell.trim() || '—',
            highlightUrl: matchedTab.url,
          };
        } else if (rawCell && typeof rawCell === 'object') {
          const quote = rawCell.citationQuote?.trim() || undefined;
          normalizedCells[col.id] = {
            value: rawCell.value?.trim() || '—',
            citationQuote: quote,
            highlightUrl: buildTextFragmentUrl(matchedTab.url, quote),
          };
        } else {
          normalizedCells[col.id] = {
            value: '—',
            highlightUrl: matchedTab.url,
          };
        }
      }

      rows.push({
        tabId: matchedTab.tabId,
        entityName: rawRow.entityName?.trim() || matchedTab.title,
        sourceTitle: matchedTab.title,
        sourceUrl: matchedTab.url,
        extractionWarning: matchedTab.warning,
        cells: normalizedCells,
      });
    }
  }

  // Ensure every extracted tab is represented even if the LLM skipped one
  for (const tab of tabs) {
    if (usedTabIds.has(tab.tabId)) continue;
    const fallbackCells: Record<string, ComparisonCell> = {};
    for (const col of columns) {
      fallbackCells[col.id] = { value: '—', highlightUrl: tab.url };
    }
    rows.push({
      tabId: tab.tabId,
      entityName: tab.title,
      sourceTitle: tab.title,
      sourceUrl: tab.url,
      extractionWarning: tab.warning,
      cells: fallbackCells,
    });
  }

  const warnings = tabs
    .filter((t) => Boolean(t.warning))
    .map((t) => `${t.title}: ${t.warning}`);

  return {
    id: createBriefId(),
    title: raw.title?.trim() || `Comparison Brief (${tabs.length} tabs)`,
    preset,
    customCriteria,
    outputLanguage,
    pipelineMode,
    provider,
    model,
    createdAt: new Date().toISOString(),
    tabCount: tabs.length,
    brief: {
      tldr: raw.brief?.tldr?.trim() || '',
      recommendations: Array.isArray(raw.brief?.recommendations)
        ? raw.brief.recommendations
            .filter((r) => r && (r.scenario || r.pick))
            .slice(0, 5)
            .map((r) => ({
              scenario: r.scenario?.trim() || '',
              pick: r.pick?.trim() || '',
              reason: r.reason?.trim() || '',
            }))
        : [],
      keyTradeoffs: Array.isArray(raw.brief?.keyTradeoffs)
        ? raw.brief.keyTradeoffs
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 5)
        : [],
    },
    columns,
    rows,
    warnings,
  };
}

function getPresetInstruction(preset: ComparisonPreset): string {
  switch (preset) {
    case 'saas':
      return 'SaaS & B2B tool evaluation. Prioritize Pricing/Free Tier, Core Features, Integrations/Ecosystem, Limitations/Cons, and Ideal Team Size.';
    case 'shopping':
      return 'Product & comparison shopping. Prioritize Price, Key Specs, Rating/Reviews, Pros & Cons, and Best Value / Standout Feature.';
    case 'docs':
      return 'Technical documentation, libraries & research. Prioritize Architecture/Approach, Performance/Trade-offs, Maturity/License, API Ergonomics, and Best Use Case.';
    case 'auto':
    default:
      return 'Automatically infer whether the tabs are SaaS tools, shopping products, technical docs, or general research, and choose the highest-signal 4-6 columns.';
  }
}

function resolveLanguageInstruction(
  outputLanguage: OutputLanguage,
  uiLanguage: UILanguage,
): string {
  const effective = outputLanguage === 'follow_ui' ? uiLanguage : outputLanguage;
  if (effective === 'ko') {
    return 'Write all titles, column headers, cell values, recommendations, and trade-offs in natural Korean. Keep `citationQuote` in the original page language verbatim so browser highlighting matches.';
  }
  if (effective === 'en') {
    return 'Write all titles, column headers, cell values, recommendations, and trade-offs in crisp English. Keep `citationQuote` in the original page language verbatim so browser highlighting matches.';
  }
  return 'Match the primary language of the source tabs for all output fields. Keep `citationQuote` verbatim in the source page language.';
}

function sanitizeColumnId(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'col';
}

function isValidColumnType(val: unknown): val is ComparisonColumn['type'] {
  return (
    val === 'text' ||
    val === 'price' ||
    val === 'rating' ||
    val === 'boolean' ||
    val === 'pros_cons'
  );
}

function createBriefId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `brief_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}
