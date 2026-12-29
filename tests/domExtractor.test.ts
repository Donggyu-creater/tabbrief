import { describe, expect, it } from 'vitest';
import {
  computePerTabCharBudget,
  extractContentFromHtml,
  extractPageFromDom,
} from '../src/content/domExtractor';

describe('domExtractor', () => {
  it('extracts JSON-LD pricing, tables, headings, and strips nav/footer/cookie noise', () => {
    document.head.innerHTML = `
      <title>Acme Analytics — Pricing</title>
      <meta name="description" content="Fast product analytics for startups." />
      <script type="application/ld+json">
        {"@type":"Product","name":"Acme Pro","offers":{"price":"29","priceCurrency":"USD"}}
      </script>
    `;
    document.body.innerHTML = `
      <nav>Top navigation noise links</nav>
      <div class="cookie-banner">Accept cookies banner text</div>
      <main>
        <h1>Simple Transparent Pricing</h1>
        <h2>Plans</h2>
        <p>Start free and upgrade to $29/mo as your team scales.</p>
        <table>
          <tr><th>Plan</th><th>Price</th></tr>
          <tr><td>Starter</td><td>$0/mo</td></tr>
          <tr><td>Pro</td><td>$29/mo</td></tr>
        </table>
      </main>
      <footer>Copyright footer links</footer>
    `;

    const extracted = extractPageFromDom(5000);
    expect(extracted.title).toBe('Acme Analytics — Pricing');
    expect(extracted.description).toBe('Fast product analytics for startups.');
    expect(extracted.headings).toContain('Simple Transparent Pricing');
    expect(extracted.tables[0]).toContain('| Starter | $0/mo |');
    expect(extracted.pricingHints.some((p) => p.includes('29'))).toBe(true);
    expect(extracted.bodyText).not.toContain('Top navigation noise');
    expect(extracted.bodyText).not.toContain('Accept cookies banner');
    expect(extracted.bodyText).not.toContain('Copyright footer');
  });

  it('parses discarded tab HTML via extractContentFromHtml fallback', () => {
    const html = `
      <html>
        <head><title>Beta Tool</title><meta name="description" content="Cloud DB"></head>
        <body>
          <nav>Ignore Nav</nav>
          <article>
            <h1>Beta Tool Overview</h1>
            <p>Pricing starts at ₩15,000원 per month with unlimited queries.</p>
          </article>
        </body>
      </html>
    `;
    const result = extractContentFromHtml(html, 7, 'https://beta.dev/pricing', 'Fallback');
    expect(result.method).toBe('fetch_fallback');
    expect(result.title).toBe('Beta Tool');
    expect(result.domain).toBe('beta.dev');
    expect(result.headings).toContain('Beta Tool Overview');
    expect(result.pricingHints.some((p) => p.includes('15,000'))).toBe(true);
    expect(result.bodyText).not.toContain('Ignore Nav');
  });

  it('computes bounded per-tab character budget', () => {
    expect(computePerTabCharBudget(2)).toBe(8000);
    expect(computePerTabCharBudget(10, 48000)).toBe(4800);
    expect(computePerTabCharBudget(40, 48000)).toBe(1800);
  });
});
