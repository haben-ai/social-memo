/**
 * Diagnostic logger. Never pass post text, notes or author names here —
 * log structural facts (counts, strategy names, error codes) only.
 */
const PREFIX = '[KEEP]';
const debugEnabled = import.meta.env?.MODE === 'development';

export const log = {
  debug: (...args: unknown[]) => {
    if (debugEnabled) console.debug(PREFIX, ...args);
  },
  warn: (...args: unknown[]) => console.warn(PREFIX, ...args),
  error: (...args: unknown[]) => console.error(PREFIX, ...args),
};
