import { describe, expect, it } from 'vitest';
import { formatSourceLocation } from './source-location';

describe('formatSourceLocation', () => {
  it('turns the 0-based line into a 1-based template path and line', () => {
    expect(formatSourceLocation('src/app/home.html@o:120,l:4,c:2')).toBe('src/app/home.html:5');
  });

  it('splits at the last @ so scoped package paths survive', () => {
    expect(formatSourceLocation('node_modules/@scope/x.html@o:1,l:0,c:0')).toBe('node_modules/@scope/x.html:1');
  });

  it('returns the raw value when it has no parsable location', () => {
    expect(formatSourceLocation('garbage')).toBe('garbage');
  });

  it.each(['@o:1,l:4,c:2', '   @o:1,l:4,c:2'])('returns the raw value when the template path is empty: %j', (raw) => {
    expect(formatSourceLocation(raw)).toBe(raw);
  });
});
