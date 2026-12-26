/**
 * The sender (#264). The key here is fake and `fetch` is a mock, so nothing can leave the machine.
 * Each `boot()` is a fresh app start over the same device storage.
 */
import eas from '../../../eas.json';

import game from '@/config/game.json';

const mockDevice = new Map<string, string>();
const mockSetItem = jest.fn(async (k: string, v: string) => void mockDevice.set(k, v));
const mockGetItem = jest.fn(async (k: string) => mockDevice.get(k) ?? null);
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: (k: string) => mockGetItem(k), setItem: (k: string, v: string) => mockSetItem(k, v) },
}));
const mockPlatform = { OS: 'web' };
jest.mock('react-native', () => ({ Platform: mockPlatform }));
const mockConfig = { key: 'phc_fake', region: 'us' };
jest.mock('@/config/analytics', () => ({ ANALYTICS: mockConfig }));

const g = globalThis as unknown as { __DEV__: boolean; fetch: unknown; window: { location?: unknown } };
// `fetch` isn't restored: reading Expo's lazy global loads native modules, and Jest isolates each file.
const real = { dev: g.__DEV__, location: g.window.location };
const SWITCHES = ['EXPO_PUBLIC_TEST_HOOKS', 'EXPO_PUBLIC_TEST_LADDER', 'EXPO_PUBLIC_ANALYTICS_OFF'];

const fetchMock = jest.fn((_url: string, _init: RequestInit) => Promise.resolve({ ok: true }));

const visit = (origin: string) => {
  g.window.location = { origin };
};

beforeEach(() => {
  mockDevice.clear();
  jest.clearAllMocks();
  fetchMock.mockImplementation(() => Promise.resolve({ ok: true }));
  g.__DEV__ = false;
  g.fetch = fetchMock;
  mockPlatform.OS = 'web';
  mockConfig.key = 'phc_fake';
  visit(game.webOrigin);
  for (const name of SWITCHES) delete process.env[name];
});

afterAll(() => {
  g.__DEV__ = real.dev;
  g.window.location = real.location;
});

function boot(): typeof import('../analytics') {
  let app!: typeof import('../analytics');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    app = require('../analytics');
  });
  return app;
}

const settle = () => new Promise((done) => setTimeout(done, 0));
const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string));
const events = () => bodies().map((b) => b.batch[0]);

const STARTED = { name: 'game_started', facts: { mode: 'classic', category: 'filmy' } } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('track', () => {
  it('posts one capture v1 request with only the facts, the random id and the privacy options', async () => {
    boot().track(STARTED);
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://us.i.posthog.com/i/v1/analytics/events');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(init.headers).toEqual({
      Authorization: 'Bearer phc_fake',
      'Content-Type': 'application/json',
      'PostHog-Sdk-Info': 'desi-hangman/1.0.0',
      'PostHog-Request-Id': expect.stringMatching(UUID),
      'PostHog-Attempt': '1',
      'PostHog-Request-Timestamp': expect.any(String),
    });
    const { id } = JSON.parse(mockDevice.get('hangman:v1:analytics')!);
    expect(id).toMatch(UUID);
    const at = bodies()[0].created_at;
    expect(new Date(at).toISOString()).toBe(at);
    expect(bodies()[0]).toEqual({
      created_at: at,
      batch: [
        {
          event: 'game_started',
          uuid: expect.stringMatching(UUID),
          distinct_id: id,
          timestamp: at,
          options: { process_person_profile: false },
          properties: { mode: 'classic', category: 'filmy', $geoip_disable: true },
        },
      ],
    });
  });

  it('keeps one id per install, across events and app starts, and a new uuid per event', async () => {
    const app = boot();
    app.track(STARTED);
    app.track(STARTED);
    await settle();
    boot().track(STARTED);
    await settle();

    expect(new Set(events().map((e) => e.distinct_id)).size).toBe(1);
    expect(new Set(events().map((e) => e.uuid)).size).toBe(3);
  });

  it('sends from a native release build, which has no web address', async () => {
    mockPlatform.OS = 'android';
    g.window.location = undefined;
    boot().track(STARTED);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['development and tests', () => (g.__DEV__ = true)],
    ['a screenshot build with test hooks', () => (process.env.EXPO_PUBLIC_TEST_HOOKS = '1')],
    ['a build with the test ladder', () => (process.env.EXPO_PUBLIC_TEST_LADDER = '1')],
    ['a preview store build', () => (process.env.EXPO_PUBLIC_ANALYTICS_OFF = '1')],
    ['no key', () => (mockConfig.key = '')],
    ['a key that is not a public one', () => (mockConfig.key = 'phx_secret')],
    ['a Vercel preview', () => visit('https://hangman-desi-git-branch.vercel.app')],
    ['a local export or test server', () => visit('http://127.0.0.1:8081')],
    ['the live host over http', () => visit(game.webOrigin.replace('https:', 'http:'))],
  ])('sends nothing and touches no storage for %s', async (_name, arrange) => {
    arrange();
    const app = boot();
    app.track(STARTED);
    app.challengeOpened('don', 'filmy');
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockGetItem).not.toHaveBeenCalled();
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it('is off in the EAS preview profile and on in production', () => {
    expect(eas.build.preview.env).toEqual({ EXPO_PUBLIC_ANALYTICS_OFF: '1' });
    expect(eas.build.production).not.toHaveProperty('env');
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('blocked'))],
    ['throws', () => { throw new Error('no fetch'); }],
    ['never answers', () => new Promise<never>(() => {})],
  ])('returns at once and stays quiet when the request %s', async (_name, request) => {
    fetchMock.mockImplementation(request);
    expect(boot().track(STARTED)).toBeUndefined();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('still sends when device storage is broken', async () => {
    mockGetItem.mockRejectedValueOnce(new Error('private mode'));
    mockSetItem.mockRejectedValueOnce(new Error('full'));
    boot().track(STARTED);
    await settle();
    expect(events()[0].distinct_id).toMatch(UUID);
  });
});

describe('challengeOpened', () => {
  it('reports a word once, however often and after however many reloads, without the word or its id', async () => {
    const app = boot();
    app.challengeOpened('koi-mil-gaya', 'filmy');
    app.challengeOpened('koi-mil-gaya', 'filmy');
    await settle();
    app.challengeOpened('koi-mil-gaya', 'filmy');
    boot().challengeOpened('koi-mil-gaya', 'filmy');
    await settle();

    expect(events()).toEqual([expect.objectContaining({ event: 'challenge_opened', properties: { category: 'filmy', $geoip_disable: true } })]);
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('koi');
  });

  it('shares the install id with other events and remembers only the newest words', async () => {
    const app = boot();
    app.track(STARTED);
    for (let i = 0; i <= app.OPENED_KEPT; i += 1) app.challengeOpened(`word-${i}`, 'khana');
    await settle();

    const saved = JSON.parse(mockDevice.get('hangman:v1:analytics')!);
    expect(saved.opened).toHaveLength(app.OPENED_KEPT);
    expect(saved.opened[0]).toBe('word-1');
    expect(events().every((e) => e.distinct_id === saved.id)).toBe(true);
  });
});
