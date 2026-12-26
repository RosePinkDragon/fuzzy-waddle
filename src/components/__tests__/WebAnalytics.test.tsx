import { render } from '@testing-library/react-native';
import type { BeforeSend } from '@vercel/analytics/react';
import { readFileSync } from 'fs';
import { join } from 'path';

// Two files to Jest (native and web); the lint resolver sees only one.
/* eslint-disable import/no-duplicates */
import { WebAnalytics } from '../WebAnalytics';
import { WebAnalytics as OnWeb } from '../WebAnalytics.web';
/* eslint-enable import/no-duplicates */

describe('WebAnalytics on native', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete (globalThis as { document?: unknown }).document;
  });

  it('renders nothing and does not throw when there is no document', async () => {
    Object.defineProperty(globalThis, 'document', { value: undefined, configurable: true, writable: true });
    const screen = await render(<WebAnalytics />);
    expect(screen.toJSON()).toBeNull();
  });

  it('keeps @vercel/analytics out of the native files and the root layout', () => {
    const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');
    expect(read('../../app/_layout.tsx')).not.toMatch(/@vercel\/analytics/);
    expect(read('../WebAnalytics.tsx')).not.toMatch(/from ['"]@vercel\/analytics/);
    expect(read('../WebAnalytics.web.tsx')).toMatch(/@vercel\/analytics\/react/);
  });
});

describe('WebAnalytics on web (#264)', () => {
  // The installed package, over a stand-in page: it queues `beforeSend` for Vercel's script.
  it('reports a challenge link without the sender or the word, and leaves other pages alone', async () => {
    const page = globalThis as unknown as { document?: unknown; window: { vaq?: [string, unknown][] } };
    const original = page.document;
    page.document = { head: { querySelector: () => null, appendChild: () => {} }, createElement: () => ({ dataset: {} }) };
    await render(<OnWeb />);
    page.document = original;

    const beforeSend = page.window.vaq!.find(([name]) => name === 'beforeSend')![1] as BeforeSend;
    const sent = (url: string) => beforeSend({ type: 'pageview', url })!.url;
    const site = 'https://hangman-desi.vercel.app';
    for (const path of ['/c/khana-001?from=Ravi', '/c/khana-001', '/c?from=Ravi', '/c/khana-001/#x']) {
      expect(sent(`${site}${path}`)).toBe(`${site}/c`);
    }
    expect(sent('/c/khana-001?from=Ravi')).toBe('/c');
    for (const path of ['', '/', '/?play=khana', '/play/cricket', '/cricket']) {
      expect(sent(`${site}${path}`)).toBe(`${site}${path}`);
    }
  });
});
