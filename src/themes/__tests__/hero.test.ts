/** #188: the ported Filmy stills draw the one shared hero, not a lookalike. */
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { G } from 'react-native-svg';

import { HeroFigure, HERO_LOOKS, type HeroPose } from '../scenes/hero';
import * as P from '../scenes/ported';

/** Every shape in an element tree, in drawing order, with its attributes as strings. */
function shapes(node: ReactNode): { type: unknown; attrs: Record<string, string> }[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [];
    const { children, ...props } = child.props;
    if (child.type === Fragment || child.type === G) return shapes(children);
    return [{ type: child.type, attrs: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, String(v)])) }];
  });
}

const STILLS: [string, () => React.JSX.Element, HeroPose][] = [
  [
    'calm',
    P.FilmyCalmHeroScene,
    { expression: 'calm', head: [190, 71], hands: [[172, 50], [182, 50]], limbs: 'M172 50 L185 84 M182 50 L195 84 M190 82 L190 118 M190 118 L186 138 L188 158 M190 118 L195 138 L196 158' },
  ],
  [
    'uneasy',
    P.FilmyUneasyHeroScene,
    { expression: 'uneasy', head: [190, 72], hands: [[172, 51], [182, 51]], limbs: 'M172 51 L176 70 L185 85 M182 51 L192 66 L195 85 M190 83 L190 119 M190 119 L182 134 L190 146 M190 119 L201 134 L208 148' },
  ],
  [
    'danger',
    P.FilmyDangerHeroScene,
    { expression: 'danger', head: [193, 77], hands: [[176, 53], [185, 54]], limbs: 'M176 53 L188 90 M185 54 L198 90 M193 88 L193 124 M193 124 L180 138 L185 156 M193 124 L208 134 L218 146' },
  ],
  [
    'last life',
    P.FilmyLastLifeHeroScene,
    { expression: 'lastLife', head: [196, 80], hands: [[183, 54], [224, 72]], limbs: 'M183 54 L190 92 M200 92 L212 82 L224 72 M195 91 L198 126 M198 126 L185 141 L184 158 M198 126 L212 139 L224 148' },
  ],
];

describe('the recurring hero', () => {
  it.each(STILLS)('is who the %s still draws', (_name, Still, pose) => {
    expect(shapes(Still())).toEqual(shapes(HeroFigure(pose)));
  });

  it('keeps one head and hand size in every expression, with a face each', () => {
    const faces = Object.keys(HERO_LOOKS).map((expression) => {
      const drawn = shapes(HeroFigure({ ...STILLS[0][2], expression: expression as HeroPose['expression'] }));
      const radii = drawn.map((s) => s.attrs.r);
      expect(radii.filter((r) => r === '9')).toHaveLength(1);
      expect(radii.filter((r) => r === '4')).toHaveLength(2);
      return JSON.stringify(HERO_LOOKS[expression as HeroPose['expression']].face(0, 0).map((e) => e.props));
    });
    expect(faces).toHaveLength(5);
    expect(new Set(faces).size).toBe(5);
  });
});
