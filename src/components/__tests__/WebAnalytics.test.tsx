import { render } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';

import { WebAnalytics } from '../WebAnalytics';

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
