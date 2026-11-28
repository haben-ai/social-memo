import 'fake-indexeddb/auto';
import { vi } from 'vitest';

/** Minimal chrome.* surface used by shared modules (storage signal, settings). */
const store = new Map<string, unknown>();
const listeners = new Set<(changes: Record<string, chrome.storage.StorageChange>, area: string) => void>();

const chromeMock = {
  runtime: { id: 'test-extension', getManifest: () => ({ version: '1.0.0' }) },
  storage: {
    local: {
      get: vi.fn(async (key: string) => (store.has(key) ? { [key]: store.get(key) } : {})),
      set: vi.fn(async (items: Record<string, unknown>) => {
        const changes: Record<string, chrome.storage.StorageChange> = {};
        for (const [k, v] of Object.entries(items)) {
          changes[k] = { oldValue: store.get(k), newValue: v };
          store.set(k, v);
        }
        listeners.forEach((l) => l(changes, 'local'));
      }),
      remove: vi.fn(async (key: string) => void store.delete(key)),
    },
    onChanged: {
      addListener: (l: (c: Record<string, chrome.storage.StorageChange>, a: string) => void) => listeners.add(l),
      removeListener: (l: (c: Record<string, chrome.storage.StorageChange>, a: string) => void) => listeners.delete(l),
    },
  },
};

(globalThis as unknown as { chrome: unknown }).chrome = chromeMock;
