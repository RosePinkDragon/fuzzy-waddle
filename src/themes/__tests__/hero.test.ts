/** #188: the ported Filmy stills draw the one shared hero, not a lookalike. */
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { G } from 'react-native-svg';

import { HeroFigure, HERO_LOOKS, type HeroPose } from '../scenes/hero';
import { Still, type MoveProps } from '../scenes/move';
import * as P from '../scenes/ported';

/** Every shape in an element tree, in drawing order, with its attributes as strings. */
function shapes(node: ReactNode): { type: unknown; attrs: Record<string, string> }[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [];
    const { children, ...props } = child.props;
    // A group or a part's `Move` wrapper (#189) draws nothing of its own.
    if (child.type === Fragment || child.type === G || child.type === Still) return shapes(children);
    return [{ type: child.type, attrs: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, String(v)])) }];
  });
}

/** The arms and body, then each part that moves on its own. */
const CALM_LIMBS = ['M100 50 L113 84 M110 50 L123 84 M118 82 L118 118', 'M118 118 L114 138 L116 158 M118 118 L123 138 L124 158'];
const DANGER_LIMBS = ['M104 53 L116 90 M113 54 L126 90 M121 88 L121 124', 'M121 124 L108 138 L113 156', 'M121 124 L136 134 L146 146'];
const LAST_LIFE_LIMBS = ['M111 54 L118 92 M123 91 L126 126 M126 126 L113 141 L112 158 M126 126 L140 139 L152 148', 'M128 92 L140 82 L152 72'];

const STILLS: [string, (props: MoveProps) => React.JSX.Element, HeroPose][] = [
  [
    'calm',
    P.FilmyCalmHeroScene,
    { expression: 'calm', head: [118, 71], hands: [[100, 50], [110, 50]], limbs: CALM_LIMBS },
  ],
  [
    'uneasy',
    P.FilmyUneasyHeroScene,
    { expression: 'uneasy', head: [118, 72], hands: [[100, 51], [110, 51]], limbs: 'M100 51 L104 70 L113 85 M110 51 L120 66 L123 85 M118 83 L118 119 M118 119 L110 134 L118 146 M118 119 L129 134 L136 148' },
  ],
  [
    'danger',
    P.FilmyDangerHeroScene,
    { expression: 'danger', head: [121, 77], hands: [[104, 53], [113, 54]], limbs: DANGER_LIMBS },
  ],
  [
    'last life',
    P.FilmyLastLifeHeroScene,
    { expression: 'lastLife', head: [124, 80], hands: [[111, 54], [152, 72]], limbs: LAST_LIFE_LIMBS },
  ],
];

/** #189: the fail beat's slip frame is him too, with the fail face. */
const SLIP: HeroPose = {
  expression: 'fail',
  head: [125, 86],
  hands: [[114, 66], [152, 76]],
  limbs: 'M114 66 L119 98 M129 98 L141 86 L152 76 M124 97 L127 132 M127 132 L114 146 L114 162 M127 132 L141 145 L152 154',
};

describe('the recurring hero', () => {
  it('is who slips in the fail beat', () => {
    expect(shapes(P.FilmyFailSlipHeroScene())).toEqual(shapes(HeroFigure(SLIP)));
  });

  it.each(STILLS)('is who the %s still draws', (_name, Drawing, pose) => {
    expect(shapes(Drawing({}))).toEqual(shapes(HeroFigure(pose)));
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
