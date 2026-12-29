import { beforeEach, describe, expect, it } from 'vitest';
import type { BriefResult } from '../src/core/types';
import {
  exportToCsv,
  exportToMarkdown,
  exportToRichHtml,
} from '../src/core/exporters';
import { LocalByokBillingProvider } from '../src/core/billing';
import { getDefaultSettings } from '../src/core/storage';

const SAMPLE_BRIEF: BriefResult = {
  id: 'brief-1',
  title: 'Notion vs Linear',
  preset: 'saas',
  customCriteria: 'Pricing & speed',
  outputLanguage: 'ko',
  pipelineMode: 'single_pass',
  provider: 'openai',
  model: 'gpt-4.1-mini',
  createdAt: '2026-12-28T10:00:00.000Z',
  tabCount: 2,
  brief: {
    tldr: '이슈 트래킹은 Linear, 올인원 문서는 Notion이 유리합니다.',
    recommendations: [
      { scenario: '엔지니어링 팀', pick: 'Linear', reason: '속도와 키보드 단축키 우수' },
    ],
    keyTradeoffs: ['문서 확장성 vs 이슈 워크플로우 속도'],
  },
  columns: [
    { id: 'pricing', label: '가격', type: 'price' },
    { id: 'notes', label: '비고 | 메모', type: 'text' },
  ],
  rows: [
    {
      tabId: 10,
      entityName: 'Linear',
      sourceTitle: 'Linear Pricing',
      sourceUrl: 'https://linear.app/pricing',
      cells: {
        pricing: {
          value: '$8/user/mo, "Pro"',
          citationQuote: 'Standard plan $8 per user',
          highlightUrl: 'https://linear.app/pricing#:~:text=Standard%20plan%20%248%20per%20user',
        },
        notes: {
          value: 'Fast <script>alert(1)</script> | Keyboard first',
        },
      },
    },
  ],
  warnings: [],
};

describe('exporters', () => {
  it('exports valid GFM Markdown with escaped pipes and highlight citation links', () => {
    const md = exportToMarkdown(SAMPLE_BRIEF, 'ko');
    expect(md).toContain('# Notion vs Linear');
    expect(md).toContain('비고 \\| 메모');
    expect(md).toContain('[↗](https://linear.app/pricing#:~:text=Standard%20plan%20%248%20per%20user)');
    expect(md).toContain('1. [Linear Pricing](https://linear.app/pricing)');
  });

  it('exports UTF-8 BOM CSV with RFC 4180 escaping', () => {
    const csv = exportToCsv(SAMPLE_BRIEF, 'ko');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"$8/user/mo, ""Pro"""');
  });

  it('exports safe HTML table escaping raw script tags', () => {
    const html = exportToRichHtml(SAMPLE_BRIEF, 'ko');
    expect(html).toContain('<table');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});

describe('LocalByokBillingProvider', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('allows unlimited generations in BYOK mode by default', async () => {
    const billing = new LocalByokBillingProvider();
    const settings = getDefaultSettings();
    const status = await billing.getStatus(settings, new Date('2026-12-28T12:00:00Z'));
    expect(status.plan).toBe('byok');
    expect(status.dailyLimit).toBeNull();
    expect(status.canGenerate).toBe(true);
  });

  it('enforces 3/day quota when simulateFreeLimitInByok is enabled', async () => {
    const billing = new LocalByokBillingProvider();
    const settings = { ...getDefaultSettings(), simulateFreeLimitInByok: true };
    const day = new Date('2026-12-28T12:00:00Z');

    await billing.recordGeneration(settings, day);
    await billing.recordGeneration(settings, day);
    const afterTwo = await billing.getStatus(settings, day);
    expect(afterTwo.remainingToday).toBe(1);
    expect(afterTwo.canGenerate).toBe(true);

    const afterThree = await billing.recordGeneration(settings, day);
    expect(afterThree.remainingToday).toBe(0);
    expect(afterThree.canGenerate).toBe(false);
  });
});
