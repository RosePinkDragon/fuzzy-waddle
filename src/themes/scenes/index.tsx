/**
 * Scene components per theme. Static art is ported from the mockups (see
 * ./ported); the live parts (every theme's danger stages, Cricket's scoreboard,
 * Tyohar's diyas, fuse and fireworks) are layered on.
 */
import type { ThemeScenes } from '../types';

import { CricketFlop } from './cricket/CricketFail';
import { CricketGame, cricketGameLabel, cricketLoseLabel, cricketStatus } from './cricket/CricketGame';
import { CricketStadium } from './cricket/CricketGround';
import { FilmyGame, filmyGameLabel } from './filmy/FilmyGame';
import { KhanaFlop } from './khana/KhanaFail';
import { KhanaBackdrop, KhanaGame, khanaGameLabel } from './khana/KhanaGame';
import * as P from './ported';
import { SafarFlop } from './safar/SafarFail';
import { SafarGame, safarGameLabel } from './safar/SafarGame';
import { SafarBackdrop } from './safar/SafarValley';
import { TyoharSky } from './tyohar/Fireworks';
import { TyoharBackdrop } from './tyohar/Mohalla';
import { TyoharFlop } from './tyohar/TyoharFail';
import { TyoharGame, tyoharGameLabel } from './tyohar/TyoharGame';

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
  Game: KhanaGame,
  Backdrop: KhanaBackdrop,
  Win: P.KhanaWinScene,
  Lose: KhanaFlop,
  labels: labels(khanaGameLabel('calm'), P.KhanaWinSceneLabel, khanaGameLabel('out')),
  gameLabelFor: khanaGameLabel,
  // Nothing may grow or shrink in the blast (#249).
  failUnzoomed: true,
  // Above the steam, the thali on its hook and the whistle at every stage (the crop line of KhanaStages700).
  gameKeepTop: 62,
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

export const tyoharScenes: ThemeScenes = {
  Game: TyoharGame,
  Backdrop: TyoharBackdrop,
  Sky: TyoharSky,
  Win: P.TyoharWinScene,
  Lose: TyoharFlop,
  labels: labels(tyoharGameLabel('calm'), P.TyoharWinSceneLabel, tyoharGameLabel('out')),
  gameLabelFor: tyoharGameLabel,
  // Nothing may grow or shrink in the blast (#225).
  failUnzoomed: true,
  // Above the hero's head at every stage (the crop line of TyoharStages700).
  gameKeepTop: 74,
};
