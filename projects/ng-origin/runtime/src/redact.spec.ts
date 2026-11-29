import { describe, expect, it } from 'vitest';
import { redact } from './redact';

/** Long camel-case names with a digit: mixed case and digits, like a base64 blob, but each capital starts a word. */
function identifiersWithDigits(): string[] {
  return [
    'ApplicationStep2DetailsComponent',
    'Oauth2CallbackHandlerPageComponent',
    'checkoutStep2PaymentMethodSelector',
    'I18nLanguageSwitcherMenuComponent',
    'Html5VideoPlayerControlsComponent',
    'B2bCustomerAccountOverviewComponent',
  ];
}

describe('redact', () => {
  it('redacts a JWT inside a query', () => {
    expect(redact('/a?token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc123def456', [])).toEqual({
      text: '/a?token=«redacted»',
      redacted: true,
    });
  });

  it.each([
    'sk-' + 'A1b2'.repeat(6),
    'sk_' + 'live_' + 'a1B2'.repeat(6),
    'AK' + 'IA' + 'ABCDEFGHIJKLMNOP',
    'gh' + 'p_' + 'a1'.repeat(18),
    'github' + '_pat_' + 'A1b'.repeat(10),
    'xo' + 'xb-' + '1234567890-abcdef',
    'a1'.repeat(16),
    'Ab1'.repeat(11),
  ])('redacts each built-in pattern: %#', (secret) => {
    expect(redact(secret, [])).toEqual({ text: '«redacted»', redacted: true });
  });

  it.each([
    'demo-dashboard-widget__header-title-link--active',
    'home.actions.viewAll',
    'projects/demo/src/app/items/item-details-page.ts',
    'items/:itemId/details/:tab',
    'OrderHistoryOverviewWidgetComponent',
    '550e8400-e29b-41d4-a716-446655440000',
    '/assets/i18n/de.json',
    'task-list-item-container-wrapper',
    'disk-usage-summary-panel-container',
    'risk-assessment-overview-card__title',
    'desk' + '_live_' + 'abcdefghijklmnopqrstuvwxyz',
    ...identifiersWithDigits(),
    ...identifiersWithDigits().map((name) => `checkout.${name}.title`),
  ])('leaves ordinary identifiers alone: %s', (text) => {
    expect(redact(text, [])).toEqual({ text, redacted: false });
  });

  it('still redacts random base64 blobs', () => {
    expect(redact('q8Vx2LmN7pRt' + '4KjW9sYh3BdF' + '6gZc1TnA5uEo0XiQ', []).text).toBe('«redacted»');
    // Every capital is followed by a digit or two lowercase letters, but six numbers do not read as a name.
    expect(redact('qldp5lnI9B3r' + '1qzyrNfbuAbtb5V7Pxhjjku', []).text).toBe('«redacted»');

    // A fixed-seed generator, so that the same 2000 blobs are checked on every run.
    let seed = 42;
    const next = (): number => (seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0) >>> 8;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const blobs: string[] = [];
    while (blobs.length < 2000) {
      const blob = Array.from({ length: 32 + (next() % 33) }, () => alphabet[next() % alphabet.length]).join('');
      if (/\d/.test(blob) && /[A-Z]/.test(blob) && /[a-z]/.test(blob) && !/^[0-9a-fA-F]+$/.test(blob)) {
        blobs.push(blob);
      }
    }
    expect(blobs.filter((blob) => redact(blob, []).text !== '«redacted»')).toEqual([]);
  });

  it('applies configured patterns, with or without the g flag', () => {
    expect(redact('ticket DEMO-1234 and DEMO-5678', [/DEMO-\d{4}/]).text).toBe('ticket «redacted» and «redacted»');
    expect(redact('ticket DEMO-1234 and DEMO-5678', [/demo-\d{4}/gi]).text).toBe('ticket «redacted» and «redacted»');
  });

  it('ignores zero-length matches of configured patterns', () => {
    expect(redact('abc', [/x*/])).toEqual({ text: 'abc', redacted: false });
  });

  it('strips the sticky flag from configured patterns', () => {
    expect(redact('ticket DEMO-1234 and DEMO-5678', [/DEMO-\d{4}/y]).text).toBe('ticket «redacted» and «redacted»');
  });

  it('redacts long input in linear time', () => {
    const start = performance.now();
    redact('a'.repeat(100_000) + '!', []);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
