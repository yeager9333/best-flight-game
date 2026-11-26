# Skyline Courier — Ring Run

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/yeager9333/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/yeager9333/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

An original, fully offline flight game: a chase-view sortie over a living
valley — patchwork fields, forest, a winding river, a farm road and a
runway strip — with the aircraft in frame, instruments lit, and a target
ring ahead. Fly three sorties: thread the rings, mind the fuel, fight the
wind, and bring her home to the strip. No network requests, no external
libraries or fonts, system fonts only, and all sound is synthesised in
code with WebAudio.

Referral code: `j4p3yzce`

## Play it

Serve `game/` with any static server and open `game/index.html`, or:

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

## Controls

- **↑ / ↓** pitch (climb / descend), **← / →** bank and turn
- **SHIFT / CTRL** throttle up / down (mouse wheel trims it too)
- **Mouse** steers when moved — bank toward the pointer
- **1 / 2 / 3** pick a sortie, **SPACE** start / continue, **P** pause, **M** sound

## The sorties

1. **First Solo** (Meadow Valley) — 6 rings, calm air, learn the plane.
2. **Canyon Run** (River Canyon) — 8 rings low through the canyon walls,
   with gusts pushing you wide.
3. **Storm Landing** (Home Runway, dusk) — 8 tight rings in rain and
   crosswind, then a real landing: gentle, slow, wings level, on the strip.

Each ring is worth points, a landing pays a bonus plus fuel left, and a
sortie pays a completion bonus. Run out of fuel and you glide; touch the
ground anywhere but the strip — or too hard on it — and the valley wins.

## Build (make.fun entrypoint)

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` into the output directory and writes `dossier.json` with
the vendored `vendor/makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and game loop
- `game/src/world.js` — flight model, rings, fuel, wind, landings, score
- `game/src/terrain.js` — the valley: height, river, road, runway, clouds
- `game/src/render.js` — chase camera, terrain, rings and the aircraft
- `game/src/hud.js` — instruments (altitude, speed, heading, attitude),
  compass, and the title / pause / over / complete screens
- `game/src/input.js` — keyboard, mouse and wheel controls
- `game/src/audio.js` — synthesised engine hum, ring chime, crash, fanfare
- `game/src/shots.js` — the deterministic autopilot behind the screenshots
- `shots.json` — which `?shot=` scene each screenshot was taken from
