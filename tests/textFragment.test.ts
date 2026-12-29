import { describe, expect, it } from 'vitest';
import {
  buildTextFragmentUrl,
  extractDomain,
  isSupportedTabUrl,
} from '../src/core/textFragment';

describe('buildTextFragmentUrl', () => {
  it('appends an encoded text fragment for short quotes', () => {
    const url = buildTextFragmentUrl(
      'https://example.com/pricing',
      'Pro plan costs $8, per-month',
    );
    expect(url).toBe(
      'https://example.com/pricing#:~:text=Pro%20plan%20costs%20%248%2C%20per%2Dmonth',
    );
  });

  it('uses start,end range for long quotes (>10 words)', () => {
    const longQuote =
      'Our enterprise tier includes unlimited workspaces dedicated SSO support and priority SLA response times worldwide';
    const url = buildTextFragmentUrl('https://acme.io/plans#billing', longQuote);
    expect(url).toContain('https://acme.io/plans#billing:~:text=');
    expect(url).toContain(',');
    expect(url).toContain('Our%20enterprise%20tier%20includes%20unlimited');
    expect(url).toContain('SLA%20response%20times%20worldwide');
  });

  it('falls back to original url for very short or empty quotes', () => {
    expect(buildTextFragmentUrl('https://example.com', 'ok')).toBe('https://example.com');
    expect(buildTextFragmentUrl('https://example.com', '')).toBe('https://example.com');
  });
});

describe('isSupportedTabUrl & extractDomain', () => {
  it('allows standard http/https URLs and rejects internal/store URLs', () => {
    expect(isSupportedTabUrl('https://notion.so/pricing').supported).toBe(true);
    expect(isSupportedTabUrl('http://localhost:3000').supported).toBe(true);
    expect(isSupportedTabUrl('chrome://extensions').supported).toBe(false);
    expect(isSupportedTabUrl('https://chromewebstore.google.com/detail/xyz').supported).toBe(false);
    expect(isSupportedTabUrl('').supported).toBe(false);
  });

  it('strips www prefix cleanly', () => {
    expect(extractDomain('https://www.linear.app/pricing')).toBe('linear.app');
  });
});
