import { render } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';

import { BrowserColor } from '../BrowserColor';

describe('BrowserColor on native', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete (globalThis as { document?: unknown }).document;
  });

  it('renders nothing and never reads the document', async () => {
    const read = jest.fn();
    Object.defineProperty(globalThis, 'document', { get: read, configurable: true });
    const screen = await render(<BrowserColor color="#0F1E3D" />);
    expect(screen.toJSON()).toBeNull();
    await screen.unmount();
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps document access out of the files native loads', () => {
    for (const file of ['../BrowserColor.tsx', '../Screen.tsx', '../../screens/RunScreen.tsx']) {
      const code = readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(code).not.toMatch(/\bdocument\b|BrowserColor\.web/);
    }
  });
});
