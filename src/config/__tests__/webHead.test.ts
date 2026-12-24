import { readFileSync } from 'fs';
import { join } from 'path';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { Circle, Path } from 'react-native-svg';

import { home } from '../../copy/strings';
import { MOTION } from '../../themes/motion';
import { HERO_STANDING, HERO_STANDING_VIEWBOX, HeroFigure } from '../../themes/scenes/hero';
import { backdropForPath, THEME_ORDER, THEMES } from '../../themes/themes';
import game from '../game.json';

// public/index.html is the page template for the single-page web build. Expo
// fills in only the language and the title, so the preview tags are written out
// there; this keeps them in step with the game's name, tagline and web address.
const ROOT = join(__dirname, '..', '..', '..');
const html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');

const meta = (attr: string, key: string): string | undefined =>
  new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`).exec(html)?.[1];

describe('web page head', () => {
  const description = `${game.name}. ${home.tagline}`;

  it('keeps the Expo title and language placeholders', () => {
    expect(html).toContain('<title>%WEB_TITLE%</title>');
    expect(html).toContain('lang="%LANG_ISO_CODE%"');
  });

  it('describes the game with its name and tagline', () => {
    expect(meta('name', 'description')).toBe(description);
    expect(meta('property', 'og:description')).toBe(description);
    expect(meta('name', 'twitter:description')).toBe(description);
  });

  it('uses the game name for every title', () => {
    expect(meta('property', 'og:site_name')).toBe(game.name);
    expect(meta('property', 'og:title')).toBe(game.name);
    expect(meta('name', 'twitter:title')).toBe(game.name);
  });

  it('points the preview at a 1200x630 image on the web origin', () => {
    const url = `${game.webOrigin}/og-image.png`;
    expect(meta('property', 'og:image')).toBe(url);
    expect(meta('name', 'twitter:image')).toBe(url);
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    const png = readFileSync(join(ROOT, 'public', 'og-image.png'));
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it('ships the home-screen icon the page links to', () => {
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(readFileSync(join(ROOT, 'public', 'apple-touch-icon.png')).length).toBeGreaterThan(0);
  });

  it('is Filmy dark from the first paint, behind the browser bars too', () => {
    const filmy = THEMES.filmy.colors.bg;
    expect(/html,\s*body\s*\{[^}]*background-color:\s*(#[0-9a-f]{6})/i.exec(html)?.[1]?.toUpperCase()).toBe(filmy);
    // Expo appends the theme-color meta from the app config, so the template must not add a second one.
    expect(readFileSync(join(ROOT, 'app.config.ts'), 'utf8')).toContain(`themeColor: '${filmy}'`);
    expect(html).not.toMatch(/<meta[^>]*name="theme-color"/);
  });

  it('keeps the JavaScript-off line readable on that background', () => {
    expect(/noscript\s*\{[^}]*\bcolor:\s*(#[0-9a-f]{6})/i.exec(html)?.[1]?.toUpperCase()).toBe(THEMES.filmy.colors.text);
  });

  it('carries no word or answer in any tag', () => {
    const tags = html.match(/<(meta|link)\b[^>]*>/g) ?? [];
    expect(tags.length).toBeGreaterThan(10);
    expect(tags.join('\n')).not.toMatch(/answer|word=|\/c\//i);
  });
});

// #113: what the page draws before any JavaScript has run.
describe('the cold start', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

  /** Runs the page's script at `pathname`: the colour it gave html, body and theme-color, if any. */
  function pageColorAt(pathname: string): string | undefined {
    const style = () => ({ style: {} as { backgroundColor?: string } });
    const [documentElement, body] = [style(), style()];
    let themeColor: string | undefined;
    const meta = { setAttribute: (_: string, value: string) => void (themeColor = value) };
    new Function('window', 'document', script)(
      { location: { pathname } },
      { documentElement, body, querySelector: () => meta },
    );
    expect(body.style.backgroundColor).toBe(documentElement.style.backgroundColor);
    expect(themeColor).toBe(documentElement.style.backgroundColor);
    return body.style.backgroundColor;
  }

  it.each(THEME_ORDER)('starts a %s play link in its own colour', (theme) => {
    expect(pageColorAt(`/play/${theme}`)).toBe(THEMES[theme].colors.bg);
  });

  it.each([
    '/',
    '/c/khana-001',
    '/play/adventure',
    '/play/',
    '/play/Safar',
    '/play/constructor',
    '/playsafar',
    '/x/play/safar',
    '/play/safar/easy',
    '/play/safarx',
  ])('gives %s the colour the app will', (pathname) => {
    expect(pageColorAt(pathname) ?? THEMES.filmy.colors.bg).toBe(backdropForPath(pathname));
  });

  /** The drawn shapes of `node`, as SVG tags and attributes. */
  function shapes(node: ReactNode): Record<string, string>[] {
    if (Array.isArray(node)) return node.flatMap(shapes);
    const { type, props } = node as ReactElement<Record<string, unknown>>;
    if (type === Fragment) return shapes(props.children as ReactNode);
    expect([Circle, Path]).toContain(type);
    const attrs = Object.entries(props)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => [name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), String(value)]);
    return [{ tag: type === Circle ? 'circle' : 'path', ...Object.fromEntries(attrs) }];
  }

  const picture = /<div id="cold-start"[^>]*>\s*<svg([^>]*)>([\s\S]*?)<\/svg>/.exec(html);

  it('draws the standing hero as `HeroFigure` does, shape for shape', () => {
    const drawn: Record<string, string>[] = [];
    let groupTransform: string | undefined;
    for (const [, closing, tag, rest] of (picture?.[2] ?? '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
      const attrs = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
      delete attrs.class;
      if (tag === 'g') groupTransform = closing ? undefined : attrs.transform;
      else drawn.push({ tag, ...attrs, ...(groupTransform && { transform: groupTransform }) });
    }
    expect(picture?.[1]).toContain(`viewBox="${HERO_STANDING_VIEWBOX}"`);
    expect(drawn).toEqual(shapes(HeroFigure(HERO_STANDING)));
  });

  it('keeps the picture out of the app, so React never redraws it, and out of the way of taps', () => {
    expect(html.indexOf('<div id="cold-start"')).toBeGreaterThan(html.indexOf('<div id="root"></div>'));
    expect(/#cold-start\s*\{[^}]*pointer-events:\s*none/.test(html)).toBe(true);
  });

  it('flutters the scarf on its approved loop, and not at all under reduce motion', () => {
    expect(html).toContain(`animation: cold-scarf ${MOTION.scarfLoopMs}ms ease-in-out infinite;`);
    expect(html).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*#cold-start \.scarf \{\s*animation: none;/);
  });
});

// #257: react-native-web's `box-none` wrappers would give a closing screen its taps back.
describe('the screen being left', () => {
  it('has a rule that keeps taps out of everything inside it', () => {
    expect(html).toMatch(/#root \[aria-hidden='true'\] \* \{\s*pointer-events: none !important;/);
  });
});

describe('the web bundle (#257)', () => {
  it('is not split by route, so a first visit has its screen ready to move in', () => {
    const config = readFileSync(join(ROOT, 'app.config.ts'), 'utf8');
    expect(config).toContain("['expo-router', { asyncRoutes: { web: false } }]");
  });
});
