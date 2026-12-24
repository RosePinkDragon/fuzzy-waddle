import { readFileSync } from 'fs';
import { join } from 'path';

import { home } from '../../copy/strings';
import { THEMES } from '../../themes/themes';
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
    expect(html).not.toContain('name="theme-color"');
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
