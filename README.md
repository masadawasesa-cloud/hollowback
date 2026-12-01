# HOLLOWBACK — The Walking Shelter

[![Competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/masadawasesa-cloud/hollowback/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/masadawasesa-cloud/hollowback/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A survival game about keeping each other alive.

You are a seed-keeper crossing a valley that is slowly closing under spore fog.
Your home is a **Hollowback** — a six-legged beast with a hollow in its back
where a cargo frame still stands. You freed it. Now it carries your shelter,
and you keep it fed, mended and safe. Reach the Glasshouse in three days.

**Your home is alive. It is hungry, it can be hurt — and it is the only way out.**

## How it plays

- **Gather by day** — berries, driftwood, reed fiber, resin. Every handful has
  more than one job: food feeds *you*, feeds *the beast*, or baits a predator;
  wood builds, repairs, or cooks; fiber binds a roof or a wound; resin lights
  a flare or seals the canopy against rain.
- **Build on its back** — four snap-on modules on the cargo frame: Rain Canopy
  (shelter + the night lamp), Cooking Rack (meals worth double, but smoke
  draws hunters), Cargo Basket (carry more), Side Guard (softer slashes).
- **Travel between rest points** — the beast walks when you give the order and
  waits if you fall behind. It will not travel at night.
- **Survive the night** — Reedstalkers hunt in the dark. You hear the grass
  rustle and see the coral eyes before the lunge: answer with a spear, a
  flare, a bait, or the lamp's light.
- **Three days** — rain on day 2 tests your roof; the fog takes the valley
  after day 4. Health, hunger and the beast's condition are all on screen,
  all the time.

## Controls

WASD / arrows — walk · **E** (hold) — gather · mouse + click / Space — spear ·
**1** eat · **2** feed · **3–7** build · **8** repair · **9** cook ·
**F** flare · **B** bandage · **T** bait · **G** travel · **C** call the beast ·
**R** — restart after the end. Every action is also a labelled button.

## Run it

```
node serve.ts          # then open http://localhost:8080
```

Plain static files under `game/` — no libraries, no network, everything drawn
and sounded procedurally. `node main.ts` packages the entry and writes the
dossier.

## Structure

- `game/src/world.js` — the simulation: resources, day/night, weather, the beast's journey, the stalkers
- `game/src/creature.js` — the Hollowback: tripod gait, breathing, a head with behaviours
- `game/src/render.js` — the valley, the light, the rain
- `game/src/hud.js` — every labelled readout and the action bar
- `game/src/audio.js` — a small WebAudio synth; danger has a sound
- `game/src/main.js` — boot, input, screens
- `game/src/shots.js` — dev-hook staging for the screenshots (`window.__hb`)
