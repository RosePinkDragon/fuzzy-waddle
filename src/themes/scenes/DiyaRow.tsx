/**
 * The diyas in the Tyohar game scene, one per mark of the lives sign (#223): lit for lives left, smoking for
 * lives lost, and faint for pre-locked marks. A run has seven spots and a challenge nine. A lost life's flame
 * fades out. Shapes, colours and the seven spots come from design/source/TyoharCalm.dc.html; bowls and smoke
 * are each one path, as there. It runs on the mohalla's clock (`tyohar/Mohalla`), except when `still` (#225).
 */
import { G, Path } from 'react-native-svg';

import type { LifeMark } from '@/game/difficulty';
import { MOTION } from '@/themes/motion';

import { useStageChange } from './hero/motion';
import { Still } from './move';
import { Fading, FLAME_LOOPS, mohalla } from './tyohar/Mohalla';

/** The foot of every flame and the rim of every bowl. */
export const DIYA_Y = 131;

/** Nine stand closer than seven, so the last one stays clear of the fuse and the bomb. */
export const diyaX = (spot: number, count: number) => 16 + spot * (count > 7 ? 19.5 : 24.5);

const n = (v: number) => Math.round(v * 100) / 100;
const bowl = (x: number) => `M${n(x - 8)} ${DIYA_Y}Q${x} 144 ${n(x + 8)} 131z`;
const smoke = (x: number) => `M${x} 129q-3 -4 0 -7q3 -3 0 -7`;
const outerFlame = (x: number) => `M${x} 118.4Q${n(x + 5.46)} 126.8 ${x} 131Q${n(x - 5.46)} 126.8 ${x} 118.4z`;
const innerFlame = (x: number) => `M${x} 123.8Q${n(x + 3.12)} 128.6 ${x} 131Q${n(x - 3.12)} 128.6 ${x} 123.8z`;

const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

interface DiyaRowProps {
  marks: LifeMark[];
  /** False on mount and on a new word: show the marks as they are. */
  animate?: boolean;
  reduced?: boolean;
  /** Nothing moves and no clock is needed: the blast and the flop picture (#225). */
  still?: boolean;
  /** Only the locked bowls, or all but them: the blast draws them once, outside its fading layers. */
  part?: 'locked' | 'open';
}

export function DiyaRow({ marks, animate = false, reduced = false, still = false, part }: DiyaRowProps) {
  const lit = (all: string) => all.split(',').filter((m) => m === 'live').length;
  const { from, ms } = useStageChange(marks.join(), animate, (was, now) => {
    if (reduced) return MOTION.reducedFadeMs;
    return lit(now) > lit(was) ? MOTION.reliefMs : MOTION.stageChangeMs;
  });
  const before = from?.split(',');
  const clock = mohalla.useClock();
  const xs = marks.map((_, i) => diyaX(i, marks.length));
  const drawn = (mark: LifeMark) => !part || (mark === 'locked') === (part === 'locked');
  const where = (mark: LifeMark) => (drawn(mark) ? xs.filter((_, i) => marks[i] === mark) : []);
  const bowls = (mark: LifeMark) => where(mark).map(bowl).join('');
  const full = bowls('live');
  const used = bowls('used');
  const locked = bowls('locked');
  const Move = still ? Still : mohalla.Move;

  return (
    <>
      {!!full && <Path testID="diya-lit" d={full} fill="#E0772A" stroke="#1A0409" strokeWidth="1.2" {...ROUND} />}
      {!!used && <Path testID="diya-used" d={used} fill="#85543A" stroke="#1A0409" strokeWidth="1.2" {...ROUND} />}
      {!!locked && (
        <Path testID="diya-locked" d={locked} fill="#85543A" stroke="#1A0409" strokeWidth="1.2" fillOpacity={0.35} strokeOpacity={0.35} {...ROUND} />
      )}
      {!!used && (
        <Move name="wisp">
          <Path testID="diya-smoke" d={where('used').map(smoke).join('')} fill="none" stroke="#D9C2E8" strokeWidth="1.6" opacity="0.75" {...ROUND} />
        </Move>
      )}
      {marks.map((mark, i) => {
        const live = mark === 'live';
        const was = before?.[i] === 'live';
        // A flame that has just gone out stays for as long as it fades.
        if (!live && !was) return null;
        const x = xs[i];
        const flame = (
          <>
            <Path d={outerFlame(x)} fill="#FFB52E" stroke="#1A0409" strokeWidth="0.8" {...ROUND} />
            <Path d={innerFlame(x)} fill="#FFF1B8" />
          </>
        );
        if (still) return live && <G key={i}>{flame}</G>;
        return (
          <Fading
            key={i}
            shown={live}
            fading={before !== undefined && was !== live}
            ms={ms}
            clock={clock}
            loop={{ ...FLAME_LOOPS[i % FLAME_LOOPS.length], pivot: [x, DIYA_Y] }}
            testID={`diya-flame-${i}`}
          >
            {flame}
          </Fading>
        );
      })}
    </>
  );
}
