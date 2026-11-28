/** Renders a value for the origin block, or `undefined` when it cannot be written as text. */
export function renderValue(value: unknown): string | undefined {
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
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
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
