/** #203: a part that travels in a change is sized by it, and keeps the loop's own pivot. */
import { render } from '@testing-library/react-native';
import Svg from 'react-native-svg';

import { animatedPropsResults } from '../../../__mocks__/react-native-reanimated';

import { Moving } from '../scenes/hero/motion';

const matrices = () => (animatedPropsResults as { matrix: number[] }[]).map((m) => m.matrix);
const clear = () => {
  animatedPropsResults.length = 0;
};

describe('a part that loops and travels', () => {
  const value = (v: number) => ({ get: () => v }) as never;
  const loop = { shape: 'swing', rotate: 10, pivot: [20, 30] } as const;
  const away = { dx: 40, scale: -0.5, pivot: [200, 100] } as const;
  const moved = async (props: Partial<Parameters<typeof Moving>[0]>) => {
    clear();
    const view = await render(
      <Svg>
        <Moving clock={{ phase: value(0.25), amplitude: value(1) }} {...props}>
          {null}
        </Moving>
      </Svg>,
    );
    await view.unmount();
    return matrices()[0];
  };

  it('does not jump when a change starts or ends, though the two pivots differ', async () => {
    expect(await moved({ loop, away, presence: value(1) })).toEqual(await moved({ loop }));
  });

  it('is scaled by its travel', async () => {
    const [a, , , d, e, f] = await moved({ away, presence: value(0) });
    expect([a, d]).toEqual([0.5, 0.5]);
    // Halved about its own pivot, which also moves 40 along.
    expect([a * 200 + e, d * 100 + f]).toEqual([240, 100]);
  });
});
