import { describe, expect, it } from 'vitest';
import { redact } from './redact';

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
  ])('leaves ordinary identifiers alone: %s', (text) => {
    expect(redact(text, [])).toEqual({ text, redacted: false });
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
