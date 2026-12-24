import type { ComponentType } from 'react';

import type { ThemeCopy } from '@/copy/strings';
import type { SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import type { LifeMark } from '@/game/difficulty';
import type { ThemeId } from '@/game/types';
import type { SceneMoment } from '@/hooks/useSceneMoment';

import type { IconName } from './icons';
import type { ScreenTransition } from './motion';

export interface Pair {
  bg: string;
  text: string;
}

export interface Border {
  width: number;
  color: string;
  style?: 'solid' | 'dotted' | 'dashed';
}

/** How one mark on the lives sign looks in a given state. */
export interface MarkStyle {
  fill?: string;
  border?: string;
  borderWidth?: number;
  dashed?: boolean;
  rotate?: number;
}

export type LivesStyle =
  | {
      kind: 'letters';
      /** Words whose letters are the nine marks of a challenge sign, e.g. ['BOLLYWOOD']. */
      groups: string[];
      /** Words whose letters are the seven marks of a run sign, e.g. ['PICTURE']. */
      runGroups: string[];
      fontSize: number;
      live: string;
      used: string;
      strike: string;
      locked: string;
    }
  | {
      kind: 'marks';
      width: number;
      height: number;
      radius: number;
      gap: number;
      live: MarkStyle;
      used: MarkStyle;
      locked: MarkStyle;
    };

export interface SceneProps {
  marks: LifeMark[];
  /** How much danger the run is in; art may draw it (Filmy does, #188). */
  stage: DangerStage;
  /** False on mount and on a new word: show `stage` as it is. True: a change of stage may animate. */
  animate: boolean;
  /**
   * Counts about the word on screen, for art that keeps a score (#127). Absent while the tiles aren't shown
   * (the challenge landing): draw no score then, as it would give away the letter count.
   */
  facts?: SceneFacts;
  /** What has just happened to the word (an Undo, a solve), for art with a beat for it. Absent without `facts`. */
  moment?: SceneMoment;
}

/** A lost word's scene gets the same counts as the game it ended, and its lives for art that shows them (#225). */
export type LoseSceneProps = Pick<SceneProps, 'facts'> & Partial<Pick<SceneProps, 'marks'>>;

/** What the sky is told, for a show that ends with the fail beat (#225) or a solved word (#227). Absent off the game screen. */
export type SkyProps = Partial<Pick<SceneProps, 'stage' | 'animate' | 'facts' | 'moment'>>;

export interface ThemeScenes {
  /** Drawn at 366x200. */
  Game: ComponentType<SceneProps>;
  /**
   * The part of the game art that never moves, for art heavy enough that it shouldn't be redrawn with every
   * frame. It is drawn on its own `Svg` behind `Game`, with the same crop.
   */
  Backdrop?: ComponentType<object>;
  /**
   * What moves in the game's sky on its own, behind `Game` and in front of `Backdrop`, on an `Svg` of its own so
   * that neither is redrawn with it.
   */
  Sky?: ComponentType<SkyProps>;
  /** Drawn at 366x200. */
  Win: ComponentType<object>;
  /** Drawn at 366x220. */
  Lose: ComponentType<LoseSceneProps>;
  labels: { game: string; win: string; lose: string };
  /** For game art that changes with the stage or the score: its label then. Without it, `labels.game` holds. */
  gameLabelFor?: (stage: DangerStage, facts?: SceneFacts) => string;
  /** The same for a lost word's art. Without it, `labels.lose` holds. */
  loseLabelFor?: (facts?: SceneFacts) => string;
  /** A result a screen reader is told as it comes in (`useSceneMoment`), or null while there is none. */
  statusFor?: (facts: SceneFacts, moment: SceneMoment) => string | null;
  /** The fail beat is never zoomed: the web last-life zoom stops as it starts (#215). */
  failUnzoomed?: boolean;
  /** The highest row of the game art (of 200) that a short screen must still show. */
  gameKeepTop?: number;
}

export interface Theme {
  id: ThemeId;
  copy: ThemeCopy;
  colors: {
    bg: string;
    panel: string;
    border: string;
    accent: string;
    text: string;
    /** Secondary text (sublines, stat captions). */
    muted: string;
    /** Text on accent backgrounds. */
    onAccent: string;
    chip: Pair;
    /** Count badges on power-ups. */
    badge: Pair;
    /** Main button on win and flop screens. */
    primary: Pair;
    keyRight: Pair;
    keyWrong: Pair;
    winStamp: string;
    /** The lives sign on the last life: the border and filled tag (`bg`), the tag's text and the still halo. */
    lastLife: Pair & { halo: string };
    card: { bg: string; text: string; label: string; dash: string; foot: string };
  };
  scene: {
    game: { bg: string; border?: Border };
    win: { bg: string; border?: Border };
    lose: { bg: string; border?: Border };
  };
  /** `loseAtTop` puts the flop stamp in the sky, for art whose middle must stay clear. */
  stamp: { winSize: number; winRotate: number; loseSize: number; loseAtTop?: boolean };
  lives: LivesStyle;
  /** The size of a long flop line that must stay on one line, on a 390px phone (#225). Without it, 26. */
  flopLineSize?: number;
  powerUpIcons: [IconName, IconName, IconName, IconName];
  scenes: ThemeScenes;
  /** Its own move between screens (#257), used when this theme's screen is the one arrived at. */
  transition?: ScreenTransition;
  /** The category chip: how a category is shown on a challenge landing. */
  categoryChip: { bg: string; text: string; border: string };
}
