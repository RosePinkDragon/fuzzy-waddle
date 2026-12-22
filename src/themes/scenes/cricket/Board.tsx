/**
 * Cricket's scoreboard (#127, #203): the chase, drawn live, as its numbers change with every guess. It is the one
 * writing in a scene besides the lives sign (BRIEF section 4). Places, sizes and colours are the mockups'
 * `data-part="board"` (design/source/CricketCalm, CricketFlop and CricketDRS).
 */
import { memo, useEffect, useRef } from 'react';
import { useAnimatedProps, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { G, Path, Rect, Text } from 'react-native-svg';

import { timing } from '@/components/motion';
import { FONTS } from '@/components/Txt';
import { chase } from '@/copy/strings';
import { chaseScore, type SceneFacts } from '@/game/chase';
import { MOTION } from '@/themes/motion';

import { AnimatedG, groupProps, INHERITED, matrixOf } from '../hero/motion';

const INK = '#F4F1E8';
const ACCENT = '#E9F07A';
/** The right edge of both lines, the middle of the line a result takes, and their baselines. */
const RIGHT = 276;
const MIDDLE = 219;
const BOTTOM = 110.5;
/** The wicket number grows to this much more, about its right end, so it stays on the board. */
const POP = 0.12;

const font = { fontFamily: FONTS[800] };

interface BoardProps {
  facts: SceneFacts;
  /** As the scene's: a wicket only pops for a guess made on this word. */
  animate: boolean;
  reduced: boolean;
  /** The bowled beat: keep the chase's line up until the ball hits the stumps. */
  holdChase?: boolean;
  /** The wicket fell as this board came up, so it pops at once. */
  justFell?: boolean;
  /** An Undo has just overturned a wicket: the review's verdict takes the chase's line. */
  notOut?: boolean;
}

function verdict() {
  return (
    <Text {...font} x={MIDDLE} y={BOTTOM} fontSize="13" fill="#7FE3A0" textAnchor="middle">
      {chase.notOut}
    </Text>
  );
}

/** Under reduce motion there is no ball track: the verdict fades in. */
function FadedVerdict() {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, timing(MOTION.reducedFadeMs)));
  }, [shown]);
  const faded = useAnimatedProps(() => ({ fillOpacity: shown.get() }));
  return (
    <AnimatedG {...INHERITED} animatedProps={faded}>
      {verdict()}
    </AnimatedG>
  );
}

function Scoreboard({ facts, animate, reduced, holdChase, justFell, notOut }: BoardProps) {
  const score = chaseScore(facts);
  const result = holdChase && score.result === 'allOut' ? 'chasing' : score.result;
  const pop = useSharedValue(0);
  const wickets = useRef(justFell ? score.wickets - 1 : score.wickets);
  useEffect(() => {
    const fell = score.wickets > wickets.current;
    wickets.current = score.wickets;
    if (!fell || !animate || reduced) return;
    const half = timing(MOTION.wicketPopMs / 2);
    pop.set(withSequence(withTiming(1, half), withTiming(0, half)));
  }, [score.wickets, animate, reduced, pop]);
  const popped = useAnimatedProps(() => groupProps(matrixOf(0, 0, 0, 1 + POP * pop.get(), [RIGHT, 88]), 1));

  return (
    <G testID="cricket-board">
      <Path d="M172 112h4v14h-4zM262 112h4v14h-4z" fill="#5F7088" />
      <Rect x="156" y="76" width="126" height="40" rx="4" fill="#06140D" stroke="#9AA8BF" strokeWidth="1.5" />
      <Rect x="160" y="81" width="3" height="13" fill="#3F7BEA" />
      <Text {...font} x="167" y="93" fontSize="15" fill={INK}>
        {chase.india}
      </Text>
      <AnimatedG animatedProps={popped}>
        <Text {...font} x={RIGHT} y="93.5" fontSize="18" fill={ACCENT} textAnchor="end">
          {chase.score(score)}
        </Text>
      </AnimatedG>
      {result === 'chasing' && notOut && (reduced ? <FadedVerdict /> : verdict())}
      {result === 'chasing' && !notOut && (
        <>
          <Rect x="160" y="100.5" width="3" height="11" fill="#17A05A" />
          <Text {...font} x="167" y={BOTTOM} fontSize="13" fill={INK}>
            {chase.pakistan(score)}
          </Text>
          <Text {...font} x={RIGHT} y={BOTTOM} fontSize="13" fill={INK} textAnchor="end">
            {chase.need(score)}
          </Text>
        </>
      )}
      {result === 'won' && (
        <>
          <Rect x="160" y="98" width="118" height="15" rx="2" fill={ACCENT} />
          <Text {...font} x={MIDDLE} y={BOTTOM} fontSize="13" fill="#0B2A1A" textAnchor="middle">
            {chase.won}
          </Text>
        </>
      )}
      {result === 'allOut' && (
        <Text {...font} x={MIDDLE} y={BOTTOM} fontSize="13" fill="#FF8A90" textAnchor="middle">
          {chase.allOut}
        </Text>
      )}
    </G>
  );
}

/** `facts` is a new object on every render, so the board compares its values. */
const sameBoard = (a: BoardProps, b: BoardProps) =>
  a.animate === b.animate &&
  a.reduced === b.reduced &&
  a.holdChase === b.holdChase &&
  a.justFell === b.justFell &&
  a.notOut === b.notOut &&
  (Object.keys(a.facts) as (keyof SceneFacts)[]).every((key) => a.facts[key] === b.facts[key]);

export const Board = memo(Scoreboard, sameBoard);
