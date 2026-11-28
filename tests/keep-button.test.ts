import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createKeepButton } from '../src/content/keep-button';

describe('Keep button', () => {
  it('renders icon + label for every state using DOM APIs', () => {
    const attach = vi.spyOn(HTMLElement.prototype, 'attachShadow');
    const kb = createKeepButton(() => undefined);
    const root = attach.mock.results[0]!.value as ShadowRoot;
    const btn = root.querySelector('button')!;
    expect(btn.querySelector('svg path')).not.toBeNull();
    expect(btn.textContent).toBe('Keep');
    kb.setState('saving');
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.querySelector('.spin')).not.toBeNull();
    kb.setState('saved');
    expect(btn.textContent).toBe('Kept');
    expect(btn.getAttribute('aria-haspopup')).toBe('menu');
    kb.setState('error');
    expect(btn.textContent).toBe('Retry');
    attach.mockRestore();
  });

  it('ignores clicks while saving and stops propagation to LinkedIn', () => {
    const onClick = vi.fn();
    const attach = vi.spyOn(HTMLElement.prototype, 'attachShadow');
    const kb = createKeepButton(onClick);
    const btn = (attach.mock.results[0]!.value as ShadowRoot).querySelector('button')!;
    const parentClick = vi.fn();
    const parent = document.createElement('div');
    parent.addEventListener('click', parentClick);
    parent.append(kb.host);
    document.body.append(parent);
    btn.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(parentClick).not.toHaveBeenCalled();
    kb.setState('saving');
    btn.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    kb.destroy();
    expect(kb.host.isConnected).toBe(false);
    attach.mockRestore();
  });
});

it('content script never assigns innerHTML (LinkedIn’s Trusted Types policy strips it)', () => {
  const dir = join(import.meta.dirname, '../src/content');
  for (const f of readdirSync(dir)) {
    const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code, f).not.toMatch(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/);
  }
});
