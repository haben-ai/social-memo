import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinkedInObserver } from '../src/content/linkedin-observer';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('LinkedInObserver', () => {
  let obs: LinkedInObserver | null = null;
  afterEach(() => obs?.stop());

  it('scans once initially and batches mutation bursts into one scan', async () => {
    const onScan = vi.fn();
    obs = new LinkedInObserver({ onScan, debounceMs: 40, maxWaitMs: 200 });
    obs.start();
    expect(onScan).toHaveBeenCalledWith('initial');
    for (let i = 0; i < 25; i++) document.body.append(document.createElement('div'));
    await sleep(100);
    expect(onScan).toHaveBeenCalledTimes(2);
    expect(onScan).toHaveBeenLastCalledWith('mutation');
  });

  it('does not starve under continuous mutation (max wait)', async () => {
    const onScan = vi.fn();
    obs = new LinkedInObserver({ onScan, debounceMs: 50, maxWaitMs: 120 });
    obs.start();
    const t = setInterval(() => document.body.append(document.createElement('i')), 15);
    await sleep(300);
    clearInterval(t);
    expect(onScan.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('start() is idempotent and stop() disconnects', async () => {
    const onScan = vi.fn();
    obs = new LinkedInObserver({ onScan, debounceMs: 10 });
    obs.start();
    obs.start();
    expect(onScan).toHaveBeenCalledTimes(1);
    obs.stop();
    document.body.append(document.createElement('div'));
    await sleep(40);
    expect(onScan).toHaveBeenCalledTimes(1);
  });
});
