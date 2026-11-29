/**
 * Renders a value for the origin block, or `undefined` when it cannot be written as text. Never throws: a value that
 * throws when inspected, such as a revoked proxy, counts as one that cannot be written.
 */
export function renderValue(value: unknown): string | undefined {
  try {
    switch (typeof value) {
      case 'string':
        return value;
      case 'number':
      case 'boolean':
        return String(value);
      case 'object':
        return renderObject(value);
      default:
        return undefined;
    }
  } catch {
    return undefined;
  }
}

function renderObject(value: object | null): string | undefined {
  if (value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return undefined;
    }
  }
  return JSON.stringify(value);
}

/** Cuts text to `max` code points and appends an ellipsis when something was cut. */
export function truncate(text: string, max: number): string {
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join('') + '…';
}

/** Collapses runs of whitespace into single spaces and trims both ends. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
