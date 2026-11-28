import type { KeepRequest } from '../types/messages';

/** The extension was reloaded/updated while this LinkedIn tab stayed open. */
export class ContextInvalidatedError extends Error {
  constructor() {
    super('KEEP was updated. Refresh this page to keep saving posts.');
    this.name = 'ContextInvalidatedError';
  }
}

export function isContextValid(): boolean {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
}

/**
 * Send a message to the service worker. MV3 workers are suspended when idle;
 * sendMessage wakes them. If the worker is torn down mid-request the response
 * is undefined — retry once before giving up.
 */
export async function sendToBackground<T>(message: KeepRequest): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!isContextValid()) throw new ContextInvalidatedError();
    try {
      const res = (await chrome.runtime.sendMessage(message)) as T | undefined;
      if (res !== undefined) return res;
    } catch (err) {
      if (/context invalidated/i.test(String(err))) throw new ContextInvalidatedError();
      if (attempt === 1) throw err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('No response from KEEP background worker.');
}
