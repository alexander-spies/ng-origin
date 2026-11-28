export const REDACTED = '«redacted»';

/**
 * Best-effort secret redaction. Replaces well-known token shapes and every match of the
 * configured patterns with the redaction marker. Patterns are built per call (no module-scope objects).
 */
export function redact(text: string, extra: readonly RegExp[]): { readonly text: string; readonly redacted: boolean } {
  let redacted = false;
  let result = text;

  const replaceAll = (pattern: RegExp): void => {
    result = result.replace(pattern, () => {
      redacted = true;
      return REDACTED;
    });
  };

  const builtIn: readonly RegExp[] = [
    /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g,
    /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/g,
    /(?<![A-Za-z0-9_-])sk_live_[A-Za-z0-9]{16,}/g,
    /(?<![A-Za-z0-9_-])AKIA[0-9A-Z]{16}/g,
    /(?<![A-Za-z0-9_-])gh[pousr]_[A-Za-z0-9]{36,}/g,
    /(?<![A-Za-z0-9_-])github_pat_[A-Za-z0-9_]{22,}/g,
    /(?<![A-Za-z0-9_-])xox[abposr]-[A-Za-z0-9-]{10,}/g,
    /\b[0-9a-fA-F]{32,}\b/g,
  ];
  for (const pattern of builtIn) {
    replaceAll(pattern);
  }

  result = result.replace(/[A-Za-z0-9+_-]{32,}={0,2}/g, (run) => {
    if (/\d/.test(run) && /[A-Z]/.test(run) && /[a-z]/.test(run)) {
      redacted = true;
      return REDACTED;
    }
    return run;
  });

  for (const pattern of extra) {
    const flags = pattern.flags.replace('y', '');
    const global = new RegExp(pattern.source, flags.includes('g') ? flags : flags + 'g');
    result = result.replace(global, (match) => {
      if (match === '') {
        return match;
      }
      redacted = true;
      return REDACTED;
    });
  }

  return { text: result, redacted };
}
