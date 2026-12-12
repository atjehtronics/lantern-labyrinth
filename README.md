# lantern-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/atjehtronics/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/atjehtronics/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth — The Batik Garden.** Night has fallen on a hedge maze
dotted with batik-gold flowers. You carry a paper lantern: the paths you
walk light up and your garden map fills in as you explore. Three **moon
keys** hide in dead ends — only with all three does the chained **golden
gate** (the EXIT, far corner) swing open. Fireflies are glory, thorn beds
cost +5 seconds, and every run is timed and step-counted.

## Play

Open `game/index.html` in a desktop browser, or serve it (below).

| Input | What it does |
| --- | --- |
| Arrow keys / WASD | Walk the hedges |
| Mouse click on a path | Stroll there along the open route |
| On-screen D-pad | Walk, for mouse-only play |
| Space / 🔥 Flare | Lantern flare — reveals a wide circle (3 per garden) |
| C / 🖍️ Chalk | Toggle a chalk trail marking where you have been |
| R | Restart the garden |
| M | Sound on/off (WebAudio chimes, no audio files) |

Three gardens grow harder for a reason: **Dawn Garden** (19×13),
**Dusk Hedge** (23×15) and **Midnight Batik** (27×17) — bigger mazes,
more thorn beds, deeper night beyond your lantern. A compass chip always
points at the next moon key (then the gate), wrong turns cost time and
steps, and finishing earns 1–3 stars from your route efficiency and
fireflies. Best escape times are kept per garden.

## Run it

Requires Node.js 22.18 or later (a newer release such as 24 or 26 works too).

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain
static files — no build step, no libraries, no network request; all art is
drawn on canvas and all sound is synthesised with WebAudio.

## How it is built

- `game/index.html` + `game/style.css` — page, HUD chips (time, steps,
  moon keys, fireflies, compass), side panel with the filling map.
- `game/src/maze.js` — seeded maze generation (backtracker + loops),
  BFS pathfinding, dead-end treasure placement.
- `game/src/render.js` — canvas painting: hedges, lantern light, golden
  gate, moon keys, fireflies, thorns, and the minimap.
- `game/src/audio.js` — tiny WebAudio synth for steps, chimes and fanfare.
- `game/src/main.js` — game state, input, timer, collectibles, win flow,
  and `?shot=cover|start|keys|win` staging used for the screenshots.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` and
  writes `dossier.json` with make.fun's vendored library.
- `vendor/makefun-game.ts` — make.fun's dossier library, copied from the
  kit unchanged.

Screenshots are real headless-Chrome renders of the game's own code.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
