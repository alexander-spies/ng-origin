import { describe, expect, it } from 'vitest';
import { activeBreakpoint } from './breakpoint';

describe('activeBreakpoint', () => {
  const breakpoints = { md: 768, xl: 1440 };

  it.each([
    [1920, 'xl'],
    [1440, 'xl'],
    [1439, 'md'],
    [768, 'md'],
  ])('returns the largest breakpoint not above width %i', (width, expected) => {
    expect(activeBreakpoint(width, breakpoints)).toBe(expected);
  });

  it('returns undefined when the width is below every breakpoint', () => {
    expect(activeBreakpoint(500, breakpoints)).toBeUndefined();
  });

  it('returns undefined when there are no breakpoints', () => {
    expect(activeBreakpoint(1920, {})).toBeUndefined();
  });
});
