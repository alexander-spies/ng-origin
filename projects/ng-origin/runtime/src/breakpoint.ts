/**
 * Returns the name of the breakpoint with the largest minimum width that is not above `width`,
 * or `undefined` when no breakpoint applies.
 */
export function activeBreakpoint(width: number, breakpoints: Readonly<Record<string, number>>): string | undefined {
  let active: string | undefined;
  let activeMin = Number.NEGATIVE_INFINITY;

  for (const name of Object.keys(breakpoints)) {
    const min = breakpoints[name];
    if (min <= width && min > activeMin) {
      active = name;
      activeMin = min;
    }
  }

  return active;
}
