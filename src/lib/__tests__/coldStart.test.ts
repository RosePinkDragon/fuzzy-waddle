/** #113: the picture `public/index.html` draws before the app is faded out and removed. Native has none. */
import { COLD_VIEW, leaveColdStart } from '../coldStart';
import * as web from '../coldStart.web';

const picture = { style: {} as Record<string, string>, remove: jest.fn() };
let present = true;

beforeAll(() => {
  Object.defineProperty(globalThis, 'document', {
    value: { getElementById: (id: string) => (present && id === 'cold-start' ? picture : null) },
    configurable: true,
  });
});
afterAll(() => {
  delete (globalThis as { document?: unknown }).document;
});

it('fades the web picture out, then removes it', () => {
  jest.useFakeTimers();
  web.leaveColdStart(120);
  expect(picture.style).toEqual({ transition: 'opacity 120ms linear', opacity: '0' });
  jest.advanceTimersByTime(119);
  expect(picture.remove).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(picture.remove).toHaveBeenCalledTimes(1);
  present = false;
  expect(() => web.leaveColdStart(120)).not.toThrow();
  jest.useRealTimers();
});

it('has a cold view to move from on the web only', () => {
  expect(web.COLD_VIEW).toBe('cold');
  expect(COLD_VIEW).toBeNull();
  expect(() => leaveColdStart(120)).not.toThrow();
});
