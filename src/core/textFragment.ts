/**
 * Builds a Chrome Scroll-to-Text-Fragment URL (#:~:text=...) from a source URL and quote.
 * Falls back cleanly to the original URL if the URL or quote is unsuitable.
 */
export function buildTextFragmentUrl(rawUrl: string, citationQuote?: string): string {
  if (!rawUrl) return '';
  const cleanedQuote = normalizeQuoteForFragment(citationQuote);
  if (!cleanedQuote) return rawUrl;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return rawUrl;
    }
    // Strip existing text fragment directive while keeping normal hash if present
    const existingHash = parsed.hash.replace(/:~:text=.*$/i, '');
    const baseWithoutHash = `${parsed.origin}${parsed.pathname}${parsed.search}`;

    // RFC / WICG Scroll-to-Text-Fragment recommends short start/end range for long quotes
    const words = cleanedQuote.split(' ').filter(Boolean);
    let directiveValue: string;
    if (words.length > 10) {
      const start = encodeFragmentText(words.slice(0, 5).join(' '));
      const end = encodeFragmentText(words.slice(-4).join(' '));
      directiveValue = `${start},${end}`;
    } else {
      directiveValue = encodeFragmentText(cleanedQuote);
    }

    const hashPrefix = existingHash && existingHash !== '#' ? existingHash : '#';
    return `${baseWithoutHash}${hashPrefix}:~:text=${directiveValue}`;
  } catch {
    return rawUrl;
  }
}

function normalizeQuoteForFragment(quote?: string): string {
  if (!quote) return '';
  const collapsed = quote
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (collapsed.length < 4) return '';
  return collapsed.slice(0, 160);
}

function encodeFragmentText(text: string): string {
  // Commas and dashes have special meaning in text fragment directives and must be percent-encoded.
  return encodeURIComponent(text).replace(/-/g, '%2D').replace(/,/g, '%2C');
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function isSupportedTabUrl(url?: string): { supported: boolean; reason?: string } {
  if (!url) return { supported: false, reason: 'Empty URL' };
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { supported: false, reason: `Unsupported protocol (${parsed.protocol})` };
    }
    const blockedHosts = new Set([
      'chromewebstore.google.com',
      'chrome.google.com',
    ]);
    if (blockedHosts.has(parsed.hostname)) {
      return { supported: false, reason: 'Chrome Web Store pages restrict scripting' };
    }
    return { supported: true };
  } catch {
    return { supported: false, reason: 'Invalid URL' };
  }
}
