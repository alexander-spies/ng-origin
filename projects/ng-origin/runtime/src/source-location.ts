/**
 * Turns Angular's `data-ng-source-location` value (`<templatePath>@o:<offset>,l:<line>,c:<column>`,
 * line 0-based) into `<templatePath>:<line+1>`. Returns `raw` unchanged when no line can be parsed.
 */
export function formatSourceLocation(raw: string): string {
  const at = raw.lastIndexOf('@');
  if (at < 0) {
    return raw;
  }

  const templatePath = raw.slice(0, at);
  if (templatePath.trim() === '') {
    return raw;
  }

  const match = /(?:^|,)l:(\d+)/.exec(raw.slice(at + 1));
  if (!match) {
    return raw;
  }

  return `${templatePath}:${Number(match[1]) + 1}`;
}
