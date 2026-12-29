import { describe, expect, it, vi } from 'vitest';
import type { ExtractedTabContent } from '../src/core/types';
import type { LLMProvider } from '../src/core/llmProvider';
import {
  MAP_REDUCE_TAB_THRESHOLD,
  runComparisonPipeline,
  shouldUseMapReduce,
} from '../src/core/comparisonPipeline';

function makeTab(id: number, bodyLength = 600): ExtractedTabContent {
  return {
    tabId: id,
    title: `Tool ${id}`,
    url: `https://tool${id}.example.com/pricing`,
    domain: `tool${id}.example.com`,
    description: `Description for tool ${id}`,
    headings: ['Pricing', 'Features'],
    pricingHints: [`$${id * 10}/mo`],
    tables: [],
    bodyText: 'A'.repeat(bodyLength),
    method: 'dom',
    charCount: bodyLength + 80,
  };
}

describe('comparisonPipeline', () => {
  it('switches to map-reduce above tab count or total char threshold', () => {
    expect(shouldUseMapReduce([makeTab(1), makeTab(2)])).toBe(false);
    const manyTabs = Array.from({ length: MAP_REDUCE_TAB_THRESHOLD + 1 }, (_, i) =>
      makeTab(i + 1, 200),
    );
    expect(shouldUseMapReduce(manyTabs)).toBe(true);
    expect(shouldUseMapReduce([makeTab(1, 30000), makeTab(2, 30000)])).toBe(true);
  });

  it('runs 1-Pass pipeline, attaches #:~:text= links, and recovers skipped tabs', async () => {
    const completeJson = vi.fn().mockResolvedValue({
      provider: 'openai',
      model: 'gpt-4.1-mini',
      text: '```json\n' +
        JSON.stringify({
          title: 'Analytics Tools Compared',
          brief: {
            tldr: 'Tool 1 is cheapest while Tool 2 scales better.',
            recommendations: [
              { scenario: 'Budget', pick: 'Tool 1', reason: 'Starts at $10/mo' },
            ],
            keyTradeoffs: ['Price vs Enterprise SSO'],
          },
          columns: [
            { id: 'pricing', label: 'Pricing', type: 'price' },
            { id: 'features', label: 'Key Features', type: 'text' },
          ],
          rows: [
            {
              tabId: 1,
              entityName: 'Tool 1',
              cells: {
                pricing: { value: '$10/mo', citationQuote: 'Starts at $10 per month' },
                features: { value: 'Dashboards' },
              },
            },
          ],
        }) +
        '\n```',
    });

    const mockProvider: LLMProvider = {
      id: 'openai',
      model: 'gpt-4.1-mini',
      completeJson,
    };

    const result = await runComparisonPipeline({
      tabs: [makeTab(1), makeTab(2)],
      preset: 'saas',
      customCriteria: 'Compare monthly price',
      outputLanguage: 'en',
      uiLanguage: 'en',
      provider: mockProvider,
    });

    expect(completeJson).toHaveBeenCalledTimes(1);
    expect(result.pipelineMode).toBe('single_pass');
    expect(result.rows).toHaveLength(2); // tab 2 recovered automatically
    expect(result.rows[0].cells.pricing.highlightUrl).toContain(
      'https://tool1.example.com/pricing#:~:text=Starts%20at%20%2410%20per%20month',
    );
    expect(result.rows[1].tabId).toBe(2);
  });

  it('automatically runs 2-stage Map-Reduce when tab count exceeds 12', async () => {
    const tabs = Array.from({ length: 13 }, (_, i) => makeTab(i + 1, 300));
    let calls = 0;

    const mockProvider: LLMProvider = {
      id: 'gemini',
      model: 'gemini-3.5-flash-lite',
      completeJson: vi.fn().mockImplementation(async () => {
        calls += 1;
        if (calls <= 13) {
          return {
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            text: JSON.stringify({
              entityName: `Tool ${calls}`,
              summary: 'Compact summary',
              pricing: `$${calls * 10}/mo`,
              keyFacts: [],
              pros: ['Fast'],
              cons: ['Limited'],
              bestFor: 'Teams',
            }),
          };
        }
        return {
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          text: JSON.stringify({
            title: '13 Tools Matrix',
            brief: { tldr: 'All 13 compared', recommendations: [], keyTradeoffs: [] },
            columns: [{ id: 'pricing', label: 'Pricing', type: 'price' }],
            rows: tabs.map((tab) => ({
              tabId: tab.tabId,
              entityName: tab.title,
              cells: { pricing: { value: `$${tab.tabId * 10}/mo` } },
            })),
          }),
        };
      }),
    };

    const stages: string[] = [];
    const result = await runComparisonPipeline({
      tabs,
      preset: 'auto',
      customCriteria: '',
      outputLanguage: 'follow_ui',
      uiLanguage: 'ko',
      provider: mockProvider,
      onProgress: (p) => stages.push(p.stage),
    });

    expect(calls).toBe(14); // 13 map calls + 1 synthesis call
    expect(result.pipelineMode).toBe('map_reduce');
    expect(stages).toContain('mapping_tabs');
    expect(stages).toContain('synthesizing_brief');
    expect(result.rows).toHaveLength(13);
  });
});
