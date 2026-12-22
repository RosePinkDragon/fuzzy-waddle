/**
 * Scene components per theme. Static art is ported from the mockups (see
 * ./ported); the live parts (Tyohar's diyas, Filmy's, Safar's and Cricket's danger stages, Cricket's
 * scoreboard) are layered on.
 */
import type { SceneProps, ThemeScenes } from '../types';

import { CricketFlop } from './cricket/CricketFail';
import { CricketGame, cricketGameLabel, cricketLoseLabel, cricketStatus } from './cricket/CricketGame';
import { CricketStadium } from './cricket/CricketGround';
import { DiyaRow } from './DiyaRow';
import { FilmyGame, filmyGameLabel } from './filmy/FilmyGame';
import * as P from './ported';
import { SafarFlop } from './safar/SafarFail';
import { SafarGame, safarGameLabel } from './safar/SafarGame';
import { SafarBackdrop } from './safar/SafarValley';

const labels = (game: string, win: string, lose: string) => ({ game, win, lose });

export const filmyScenes: ThemeScenes = {
  Game: FilmyGame,
  Win: P.WinScene,
  Lose: P.LoseScene,
  labels: labels(filmyGameLabel('calm'), P.WinSceneLabel, P.LoseSceneLabel),
  gameLabelFor: filmyGameLabel,
  // Above the cliff edge and the hero's hands at every stage (the crop line of FilmyStages700).
  gameKeepTop: 74,
};

export const khanaScenes: ThemeScenes = {
  Game: P.KhanaScene,
  Win: P.KhanaWinScene,
  Lose: P.KhanaLoseScene,
  labels: labels(P.KhanaSceneLabel, P.KhanaWinSceneLabel, P.KhanaLoseSceneLabel),
};

export const safarScenes: ThemeScenes = {
  Game: SafarGame,
  Backdrop: SafarBackdrop,
  Win: P.SafarWinScene,
  Lose: SafarFlop,
  labels: labels(safarGameLabel('calm'), P.SafarWinSceneLabel, safarGameLabel('out')),
  gameLabelFor: safarGameLabel,
  // Nothing may grow or shrink as he falls (#215).
  failUnzoomed: true,
  // Above the goat's horns and the hero's head at every stage (the crop line of SafarStages700).
  gameKeepTop: 74,
};

export const cricketScenes: ThemeScenes = {
  Game: CricketGame,
  Backdrop: CricketStadium,
  Win: P.CricketWinScene,
  Lose: CricketFlop,
  labels: labels(cricketGameLabel('calm'), P.CricketWinSceneLabel, cricketLoseLabel()),
  gameLabelFor: cricketGameLabel,
  loseLabelFor: cricketLoseLabel,
  statusFor: cricketStatus,
  // Above the scoreboard and the batsman's head at every stage (the crop line of CricketStages700).
  gameKeepTop: 74,
};

function TyoharGame({ marks }: SceneProps) {
  return (
    <>
      <P.TyoharScene />
      <DiyaRow marks={marks} />
    </>
  );
}

export const tyoharScenes: ThemeScenes = {
  Game: TyoharGame,
  Win: P.TyoharWinScene,
  Lose: P.TyoharLoseScene,
  labels: labels('A row of diyas around a rangoli under a marigold garland, one for each life', P.TyoharWinSceneLabel, P.TyoharLoseSceneLabel),
};
