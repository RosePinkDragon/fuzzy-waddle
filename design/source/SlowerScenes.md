# Slower scenes: Safar and Tyohar (#236)

New times for beats already built. Art, poses, distances and eases stay as they are. All times are ms.

**How to read it.** The tracks and storyboards in `design/source/` stay on their old clock. Each beat has a table of
old -> new times, `W`. Move every key's time to `W(t)`: straight lines between the table's points, rounded to 1 ms.
Move the keys, not the clock, so each ease is stretched whole and nothing changes speed half way. Tests can hold the
tracks to the sources through `W`. For a frame drawn at old time `t`, look at `W(t)`.

## Holds (Safar and Tyohar only, by the category of the word on screen)

| Hold | Old | New | Reduce motion |
|---|---|---|---|
| Fail beat and flop hold, both | 1200 | **2000** | stays 1200; first still 300, then the 150 fade |
| Safar win beat and pause before the next word | 1100 | **2400** | pause stays 1100; 150 fade |
| Tyohar win beat and pause before the next word | 1100 | **2200** | pause stays 1100; 150 fade |

Cricket and Filmy keep 1100 for the win; their fail beats are at the end (#239). Cricket keeps `winBeatMs` 1100. Each beat moves until its hold ends.

## Safar: the fall, 1200 -> 2000

`W`: 0 -> 0, 100 -> 250, 420 -> 820, 770 -> 1380, 850 -> 1480, 1200 -> 2000

| Moment | Old | New |
|---|---|---|
| The last thread gives | 0-100 | 0-250 |
| Rope snaps, planks fly, he kicks up and runs on air | 100-420 | 250-820 |
| Eyes shut (`heroRun` to `heroDrop`) | 410 | 802 |
| He drops out of sight | 420-770 | 820-1380 |
| Bag is caught | 640 | 1172 |
| Dust | 770-980 | 1380-1673 |
| Ghost rises, to the end | 850-1200 | 1480-2000 |

## Tyohar: the blast, 1200 -> 2000

`W`: 0 -> 0, 130 -> 320, 480 -> 860, 870 -> 1480, 1200 -> 2000

| Moment | Old | New |
|---|---|---|
| Bomb and hero shake | 0-130 | 0-320 |
| Bang (`tyoharFailBangMs`) | 130 | 320 |
| He flies out of the top | 130-480 | 320-860 |
| Lights go out, night comes | 180-460 | 397-829 |
| Last sparks gone (`tyoharFailSparksGoneMs`) | 640 | 1114 |
| Shells at rest (`SHELLS_REST_MS`) | 700 | 1210 |
| He falls into the hole | 480-870 | 860-1480 |
| Thud and dust; monkey peeks | 850-1090; 860 | 1448-1827; 1464 |
| Ghost rises | 890-1180 | 1512-1968 |

## Safar: the win, 1100 -> 2400

`W`: 0 -> 0, 380 -> 950, 680 -> 1500, 880 -> 1850, 1100 -> 2400

| Moment | Old | New |
|---|---|---|
| Stage picture (danger, last life) | 0-60 (0-30) | 0-150 (0-75) |
| Bridge mends, danger and last life only | 30-190 | 75-475 |
| Run, each step (danger, last life) | 60-380, 80 (190-380, 95) | 150-950, 200 (475-950, about 238) |
| Leap | 380-680 | 950-1500 |
| Knee slide onto land | 680-880 | 1500-1850 |
| Fists, friends and goat cheer, to the end | 880-1100 | 1850-2400 |

- `SAFAR_WIN_BEAT` shares become 150, 800, 550, 900 of 2400. `SAFAR_WIN_LAST_LIFE_BEAT`: 75, 400, 475, 550, 900. Danger uses it too (#245).
- `W` covers everything in `winTracks`, also what it shares with the Undo (`spit`, `wreck`, `risingPlanks`), plus
  `after` and `landed`. Change those for the win only: the Undo keeps its own times.
- **Fireworks don't use `W`:** a flipbook stretched that far stutters. Use these instead:

| Firework | Old | New |
|---|---|---|
| Bursts at | 400, 540, 680 | **1000, 1400, 1800** |
| Each picture (`FLIP_MS`) | 80 | **130** |
| Rocket's climb before its burst | 200 | **400** |

## Tyohar: the win, 1100 -> 2200

`W`: every time x 2, from every stage. The 60 for his puff on the last life becomes 120.

| Moment | Old | New |
|---|---|---|
| Spark fizzles | 30-170 | 60-340 |
| Twine snaps (last life) | 160 (220) | 320 (440) |
| He leaps free (last life) | 160-520 (220-580) | 320-1040 (440-1160) |
| Bomb shakes, then opens (last life) | 300-440 (360-500) | 600-880 (720-1000) |
| Petals out, then drifting to the end | 450-760-1100 | 900-1520-2200 |
| Two happy hops | from 520 | from 1040 |

`winMountLeadMs` and `winUnmountLagMs` stay 100: they cover late timers, not motion.

## Stage changes (a wrong guess)

| Change | Old | New |
|---|---|---|
| **Tyohar, calm -> uneasy: the monkey runs to the fuse** | 400 | **1520**, below |
| Other steps to uneasy or danger: what travels, old loops dying down | 400 | **800** |
| Into the last life | 450 | **900** |
| Tyohar, each life: a diya goes out, the spark runs on | 400 | **800** |
| **Crossfade inside every change above**, from its start, steady | whole change | **200** |
| Undo (`reliefMs`, `undoSparkMs` and the rest), and any step to a safer stage | 360 | 360 |
| Reduce motion | 150 | 150 |

- **Crossfade:** old and new art swap in the first 200, then the new art is solid while it travels. So he drops to the
  rope, the deck halves swing down and the loose planks fall in full view. Only the sky's `tint` fades over the whole
  change. Travel keeps its ease and time. It needs its own clock: today one value (`presence`) drives fade and travel.
- **Safar and Tyohar only.** `stageChangeMs` 400 and `lastLifeChangeMs` 450, with their full-length crossfades, stay for
  the others. Loop clocks don't change.

### The monkey's run

One solid monkey, the calm art, in his usual layer behind the bomb. Shifts are from his calm place:

| Part | Keys |
|---|---|
| Across (x) | 0: 0 · 200: -21 `in` · 1100: -214 steady · 1400: -246 `out` |
| Hops (y) | five of 280 each, from 0 to 1400: up to -6 at half way `out`, back to 0 `in` |
| Pose | calm art until 1400, then a crossfade to the uneasy art, on the spot, 1400-1520 |
| Spark | hidden until 1400, then fades in by 1520: it lights only once he is there |
| Fuse | whole until 1400, then burnt up to the spark |

- His top speed is about 214 units a second; it was near 600. He is mostly behind the bomb for about 0.25 s.
- The hero turns to look in the first 200, and the diya goes out as on any life. The old loops die down over 800; the
  uneasy ones start at 1520.

### Other short moves, checked

At 800-900 none needs a longer time: the monkey's other steps are 8 and 4 units, the spark's longest run is about 60,
the hero's drop to the rope is 25, and the planks turn on the spot. The two deck halves move furthest (50 and 36
degrees), and were half faded as they fell: the 200 crossfade fixes that.

### A fast next guess

Keys stay live, and nothing is queued.

- **Same stage** (5 to 4 lives): the monkey runs on. Until 1400 the spark stays hidden, then lights at the place of the
  lives left by then, with no run. After 1400 it runs on as usual.
- **Next stage:** the change under way is dropped and the new one starts at once. Mid-run, the monkey goes straight to
  his new place by the fuse in the 200 crossfade, with the spark lit.
- **Undo, a solved word or the last wrong guess:** its own beat starts at once, from the stage's picture, as today.

## Tyohar fireworks

| | Old | New |
|---|---|---|
| Gap after a burst, per launcher | 600-2200 | **3000-7800** |
| First rocket, left; right | 300; 1500 | **600; 4600** |
| Frame; rocket | 70; 840 | same |
| So: a burst about every | 2 s | **4 s** |
| So: two up at once about every | 4.6 s | **17 s** |

A solved word sends up **three** bursts, not five (`WIN_BURSTS`), each with time to open:

| Burst | Place | Old | New |
|---|---|---|---|
| Crackle | 152, 74 | 300 | **400** |
| Willow | 46, 62 | 540 | **850** |
| Peony | 326, 60 | 420 | **1300** |
| Peony; crackle | 196, 72; 284, 66 | 680; 800 | gone |

These are real times, not on `W`. When the beat ends the crackle is over, so the still of a solved word shows the
willow and the peony. The fireworks in the `TyoharUndoWin` storyboard are the old five: don't hold the app to them.

## Cricket and Filmy: the losing beats, 900 -> 1200 (#239)

`failBeatMs` and both flop holds go from 900 to **1200**. Reduce motion keeps the 900 hold, the 300 first still and the
150 fade. The other categories keep 900. The extra 300 goes to the movement; the still at the end gets no longer.

### Cricket: bowled

`W`: 0 -> 0, 110 -> 150, 150 -> 230, 420 -> 580, 600 -> 810, 780 -> 1090, 900 -> 1200

Move every key in `BOWLED_TRACKS` through `W`, except the bounce below. Frame shares, of 1200: miss 230, hit 350,
land 230, dazed 233, out 157.

| Moment | Old | New |
|---|---|---|
| Ball runs into the stumps | 0-110 | 0-150 |
| **He flinches** (too short to see at 40) | 110-150 | **150-230** |
| Stumps burst, he is thrown up; board says out (`STRUCK_MS`) | 150-420; 150 | 230-580; 230 |
| He lands, in the dust | 420-600 | 580-810 |
| **His bounce: down, up, down** (too short at 50 each; not on `W`) | 420, 470, 520, 570 | **580, 650, 730, 810** |
| Stars; bowler's second jump | 600-750; 420-760 | 810-1043; 580-1059 |
| Helmet, the last thing moving, comes to rest | 780 | 1090 |
| Still | 120 | 110 |

### Filmy: into the croc

This beat has no keys, only frames. Give each its new share of 1200; the hero's `drift` distances and ease stay, and
stretch with their frames.

| Frame | Old | New |
|---|---|---|
| Slip: his hand comes off | 0-150 | 0-220 |
| Fall, speeding up | 150-420 | 220-590 |
| Splash, jaws snap shut | 420-600 | 590-830 |
| **Gulp: the croc grins** (the joke, too short to read at 150) | 600-750 | **830-1050** |
| Gone: eyes and floating scarf | 750-900 | 1050-1200 |

The last picture stays 150: the flop screen opens on the same one.
