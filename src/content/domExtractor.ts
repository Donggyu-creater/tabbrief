import type { ExtractedTabContent } from '../core/types';
import { extractDomain } from '../core/textFragment';

export interface RawDomExtraction {
  title: string;
  description: string;
  headings: string[];
  pricingHints: string[];
  tables: string[];
  bodyText: string;
}

/**
 * Self-contained DOM extractor executed directly inside target tabs via
 * `chrome.scripting.executeScript({ target: { tabId }, func: extractPageFromDom, args: [maxChars] })`.
 *
 * IMPORTANT: Must NOT reference any external module imports or helper closures because Chrome
 * serializes this function with `.toString()` before injecting it into the page.
 */
export function extractPageFromDom(maxChars = 6000): RawDomExtraction {
  const cleanText = (value: string): string =>
    value
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const metaContent = (selector: string): string => {
    const el = document.querySelector(selector);
    return cleanText(el?.getAttribute('content') ?? '');
  };

  const title =
    cleanText(document.title || '') ||
    metaContent('meta[property="og:title"]') ||
    cleanText(document.querySelector('h1')?.textContent || '');

  const description =
    metaContent('meta[name="description"]') ||
    metaContent('meta[property="og:description"]') ||
    metaContent('meta[name="twitter:description"]');

  // Extract structured JSON-LD snippets (great for SaaS/product pricing & specs)
  const jsonLdHints: string[] = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    if (jsonLdHints.length >= 3) return;
    const raw = (script.textContent || '').trim();
    if (!raw || raw.length > 8000) return;
    try {
      const data = JSON.parse(raw);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const offers = item.offers;
        if (offers) {
          const offerList = Array.isArray(offers) ? offers : [offers];
          for (const offer of offerList) {
            if (offer && (offer.price !== undefined || offer.lowPrice !== undefined)) {
              const currency = offer.priceCurrency || '';
              const price = offer.price ?? `${offer.lowPrice}-${offer.highPrice ?? ''}`;
              const name = offer.name || item.name || '';
              jsonLdHints.push(cleanText(`${name} ${currency} ${price}`));
            }
          }
        }
        if (item.aggregateRating?.ratingValue) {
          jsonLdHints.push(
            cleanText(
              `Rating: ${item.aggregateRating.ratingValue}/${item.aggregateRating.bestRating || 5} (${item.aggregateRating.reviewCount || item.aggregateRating.ratingCount || '?'} reviews)`,
            ),
          );
        }
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  });

  // Extract visible headings (H1-H3)
  const headings: string[] = [];
  const seenHeadings = new Set<string>();
  document.querySelectorAll('h1, h2, h3').forEach((el) => {
    if (headings.length >= 18) return;
    const txt = cleanText(el.textContent || '');
    if (txt.length >= 2 && txt.length <= 140 && !seenHeadings.has(txt)) {
      seenHeadings.add(txt);
      headings.push(txt);
    }
  });

  // Extract markdown-like compact tables (spec/pricing tables)
  const tables: string[] = [];
  document.querySelectorAll('table').forEach((table) => {
    if (tables.length >= 4) return;
    const rows: string[] = [];
    table.querySelectorAll('tr').forEach((tr, rowIdx) => {
      if (rowIdx >= 14) return;
      const cells = Array.from(tr.querySelectorAll('th, td'))
        .slice(0, 8)
        .map((cell) => cleanText(cell.textContent || '').replace(/\|/g, '/').slice(0, 80));
      if (cells.some((c) => c.length > 0)) {
        rows.push(`| ${cells.join(' | ')} |`);
      }
    });
    if (rows.length >= 2) {
      tables.push(rows.join('\n').slice(0, 1200));
    }
  });

  // Clone main content container and strip boilerplate
  const rootCandidate =
    document.querySelector('main') ||
    document.querySelector('article') ||
    document.querySelector('[role="main"]') ||
    document.body;

  let bodyText = '';
  if (rootCandidate) {
    const clone = rootCandidate.cloneNode(true) as HTMLElement;
    const noiseSelectors = [
      'script',
      'style',
      'noscript',
      'svg',
      'iframe',
      'canvas',
      'nav',
      'footer',
      'aside',
      '[role="navigation"]',
      '[role="banner"]',
      '[role="contentinfo"]',
      '[aria-hidden="true"]',
      '.cookie-banner',
      '#cookie-banner',
      '[class*="cookie"]',
      '[id*="cookie"]',
      '[class*="sidebar"]',
    ];
    clone.querySelectorAll(noiseSelectors.join(',')).forEach((el) => el.remove());

    // Preserve block breaks cleanly
    const rawText = clone.innerText || clone.textContent || '';
    const lines = rawText
      .split('\n')
      .map((l) => cleanText(l))
      .filter((l) => l.length > 0);

    // Deduplicate consecutive identical lines
    const deduped: string[] = [];
    for (const line of lines) {
      if (deduped[deduped.length - 1] !== line) {
        deduped.push(line);
      }
    }
    bodyText = deduped.join('\n');
  }

  // Extract explicit pricing lines from bodyText + JSON-LD
  const priceRegex =
    /(?:(?:\$|€|£|¥|₩)\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:원|만원|USD|KRW|EUR|\/\s?(?:mo|month|yr|year|월|년|user|seat))|\b(?:free tier|free plan|무료 플랜|enterprise|starter|pro plan)\b)/i;
  const pricingSet = new Set<string>(jsonLdHints.filter(Boolean));
  for (const line of bodyText.split('\n')) {
    if (pricingSet.size >= 12) break;
    if (line.length >= 3 && line.length <= 160 && priceRegex.test(line)) {
      pricingSet.add(line);
    }
  }

  return {
    title: title.slice(0, 200),
    description: description.slice(0, 400),
    headings,
    pricingHints: Array.from(pricingSet).slice(0, 12),
    tables,
    bodyText: bodyText.slice(0, Math.max(800, maxChars)),
  };
}

/**
 * Fallback parser for discarded/sleeping tabs when we fetch raw HTML in the extension context.
 */
export function extractContentFromHtml(
  html: string,
  tabId: number,
  url: string,
  fallbackTitle: string,
  maxChars = 6000,
): ExtractedTabContent {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const cleanText = (value: string): string =>
    value
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const metaContent = (selector: string): string =>
    cleanText(doc.querySelector(selector)?.getAttribute('content') ?? '');

  const title =
    cleanText(doc.title || '') ||
    metaContent('meta[property="og:title"]') ||
    fallbackTitle;

  const description =
    metaContent('meta[name="description"]') ||
    metaContent('meta[property="og:description"]');

  const headings: string[] = [];
  doc.querySelectorAll('h1, h2, h3').forEach((el) => {
    if (headings.length >= 16) return;
    const txt = cleanText(el.textContent || '');
    if (txt.length >= 2 && txt.length <= 140 && !headings.includes(txt)) {
      headings.push(txt);
    }
  });

  const tables: string[] = [];
  doc.querySelectorAll('table').forEach((table) => {
    if (tables.length >= 4) return;
    const rows: string[] = [];
    table.querySelectorAll('tr').forEach((tr, rowIdx) => {
      if (rowIdx >= 12) return;
      const cells = Array.from(tr.querySelectorAll('th, td'))
        .slice(0, 8)
        .map((cell) => cleanText(cell.textContent || '').replace(/\|/g, '/').slice(0, 80));
      if (cells.some((c) => c.length > 0)) {
        rows.push(`| ${cells.join(' | ')} |`);
      }
    });
    if (rows.length >= 2) {
      tables.push(rows.join('\n').slice(0, 1200));
    }
  });

  const root = doc.querySelector('main') || doc.querySelector('article') || doc.body;
  let bodyText = '';
  if (root) {
    root
      .querySelectorAll('script, style, noscript, svg, iframe, nav, footer, aside')
      .forEach((el) => el.remove());
    bodyText = cleanText(root.textContent || '').slice(0, Math.max(800, maxChars));
  }

  const priceRegex =
    /(?:(?:\$|€|£|¥|₩)\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:원|만원|USD|KRW|EUR|\/\s?(?:mo|month|yr|year|월|년)))/i;
  const pricingHints: string[] = [];
  for (const segment of bodyText.split(/(?<=[.!?])\s+|\n+/)) {
    if (pricingHints.length >= 10) break;
    const trimmed = cleanText(segment);
    if (trimmed.length >= 3 && trimmed.length <= 160 && priceRegex.test(trimmed)) {
      pricingHints.push(trimmed);
    }
  }

  return normalizeExtractedTab(
    {
      title: title.slice(0, 200),
      description: description.slice(0, 400),
      headings,
      pricingHints,
      tables,
      bodyText,
    },
    tabId,
    url,
    'fetch_fallback',
  );
}

export function normalizeExtractedTab(
  raw: RawDomExtraction,
  tabId: number,
  url: string,
  method: ExtractedTabContent['method'],
  warning?: string,
): ExtractedTabContent {
  const charCount =
    raw.title.length +
    raw.description.length +
    raw.headings.join(' ').length +
    raw.pricingHints.join(' ').length +
    raw.tables.join(' ').length +
    raw.bodyText.length;

  return {
    tabId,
    title: raw.title || url,
    url,
    domain: extractDomain(url),
    description: raw.description,
    headings: raw.headings,
    pricingHints: raw.pricingHints,
    tables: raw.tables,
    bodyText: raw.bodyText,
    method,
    warning,
    charCount,
  };
}

/**
 * Computes per-tab character budget for single-pass synthesis.
 */
export function computePerTabCharBudget(tabCount: number, totalBudget = 48000): number {
  const safeCount = Math.max(1, tabCount);
  const raw = Math.floor(totalBudget / safeCount);
  return Math.max(1800, Math.min(8000, raw));
}
