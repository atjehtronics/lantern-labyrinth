// main.js — Lantern Labyrinth game state, input, timer and win flow.
// Walk the hedges, collect 3 moon keys from dead ends, open the golden gate.

import { cellKey, findPath, generateMaze, pickSpots, scatter } from "./maze.js";
import { drawMaze, drawMinimap, mazeGeometry } from "./render.js";
import * as sfx from "./audio.js";

const LEVELS = [
  { name: "Dawn Garden", icon: "🌅", cols: 19, rows: 13, seed: 20261212, thorns: 5, darkness: 0.30 },
  { name: "Dusk Hedge", icon: "🌇", cols: 23, rows: 15, seed: 11235813, thorns: 9, darkness: 0.42 },
  { name: "Midnight Batik", icon: "🌙", cols: 27, rows: 17, seed: 987654, thorns: 14, darkness: 0.54 },
];

const $ = (id) => document.getElementById(id);
const mazeCanvas = $("maze");
const mazeCtx = mazeCanvas.getContext("2d");
const mapCtx = $("minimap").getContext("2d");

let state = null;
let pickedLevel = 0;
let toastTimer = 0;

function toast(message, ms = 2600) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

/** Build a fresh garden: maze, keys in dead ends, fireflies, thorn beds. */
function newGame(levelIndex) {
  const level = LEVELS[levelIndex];
  const maze = generateMaze(level.cols, level.rows, level.seed);
  const exit = { x: level.cols - 1, y: level.rows - 1 };
  const taken = new Set([cellKey(0, 0), cellKey(exit.x, exit.y)]);
  const keySpots = pickSpots(maze, 3, maze.rand, taken);
  keySpots.forEach((k) => taken.add(cellKey(k.x, k.y)));
  const flies = scatter(maze, 6, maze.rand, taken).map((f) => ({ ...f, taken: false }));
  flies.forEach((f) => taken.add(cellKey(f.x, f.y)));
  const thornSpots = scatter(maze, level.thorns, maze.rand, taken);
  state = {
    level, levelIndex, maze, exit,
    player: { x: 0, y: 0, px: 0, py: 0, face: 1, moving: false },
    keys: keySpots.map((k) => ({ ...k, taken: false })),
    keysHeld: 0,
    flies, fliesHeld: 0,
    thorns: new Set(thornSpots.map((t) => cellKey(t.x, t.y))),
    explored: new Set(),
    chalk: new Set(), chalkOn: false,
    flares: 3, flareUntil: 0,
    steps: 0, elapsed: 0, penalty: 0,
    running: false, won: false,
    walkQueue: [], moveFrom: null, moveTo: null, moveT: 0,
    par: (findPath(maze, 0, 0, exit.x, exit.y) || []).length,
  };
  reveal(0, 0, 2);
  updateHud();
  $("level-name").textContent = `${level.icon} Garden ${levelIndex + 1} · ${level.name}`;
  const best = localStorage.getItem("lantern-labyrinth-best-" + levelIndex);
  $("best-line").textContent = best ? `Best escape: ${best}` : "Best escape: — be the first!";
  document.querySelectorAll(".level-btn[data-level]").forEach((b) =>
    b.classList.toggle("picked", Number(b.dataset.level) === levelIndex));
}

/** Lantern light reveals nearby cells; the map fills in for good. */
function reveal(x, y, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < state.maze.cols && ny < state.maze.rows) {
        state.explored.add(cellKey(nx, ny));
      }
    }
  }
}

function goalCell() {
  const nextKey = state.keys.find((k) => !k.taken);
  return nextKey || state.exit;
}

function updateHud() {
  $("hud-time").textContent = formatTime(state.elapsed + state.penalty);
  $("hud-steps").textContent = state.steps;
  $("hud-keys").textContent = `${state.keysHeld} / 3`;
  $("hud-flies").textContent = `${state.fliesHeld} / 6`;
  $("flare-count").textContent = "×" + state.flares;
  $("chalk-state").textContent = state.chalkOn ? "on" : "off";
  const pct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  $("explore-fill").style.width = pct + "%";
  $("explore-text").textContent = pct + "% explored";
  const g = goalCell();
  const angle = Math.atan2(g.y - state.player.y, g.x - state.player.x) * 180 / Math.PI;
  $("hud-compass").style.transform = `rotate(${angle}deg)`;
  $("foot-goal").textContent = state.keysHeld >= 3
    ? "🗝 The gate is open — run for the EXIT! →"
    : `🧭 Compass points to moon key ${state.keysHeld + 1} of 3 · gate at the far corner`;
}

/** Try to step one cell; walls bump, thorns sting, keys and flies collect. */
function tryStep(dx, dy) {
  if (!state.running || state.won || state.moveTo) return false;
  const p = state.player;
  const cell = state.maze.at(p.x, p.y);
  const wallIndex = dy === -1 ? 0 : dx === 1 ? 1 : dy === 1 ? 2 : 3;
  if (cell.walls[wallIndex]) { sfx.playBump(); return false; }
  state.moveFrom = { x: p.x, y: p.y };
  state.moveTo = { x: p.x + dx, y: p.y + dy };
  state.moveT = 0;
  p.moving = true;
  if (dx !== 0) p.face = dx;
  return true;
}

function arrive() {
  const p = state.player;
  p.x = state.moveTo.x; p.y = state.moveTo.y;
  p.px = p.x; p.py = p.y; p.moving = false;
  state.moveFrom = null; state.moveTo = null;
  state.steps++;
  reveal(p.x, p.y, 2);
  if (state.chalkOn) state.chalk.add(cellKey(p.x, p.y));
  sfx.playStep();

  const key = state.keys.find((k) => !k.taken && k.x === p.x && k.y === p.y);
  if (key) {
    key.taken = true;
    state.keysHeld++;
    sfx.playKey();
    toast(state.keysHeld >= 3
      ? "🗝 Third moon key! The golden gate swings open — EXIT!"
      : `🗝 Moon key ${state.keysHeld} of 3! ${3 - state.keysHeld} still hidden in dead ends.`);
  }
  const fly = state.flies.find((f) => !f.taken && f.x === p.x && f.y === p.y);
  if (fly) {
    fly.taken = true;
    state.fliesHeld++;
    sfx.playFirefly();
    toast(`✨ Firefly ${state.fliesHeld} of 6 joins your lantern!`, 1600);
  }
  if (state.thorns.has(cellKey(p.x, p.y))) {
    state.penalty += 5;
    sfx.playThorn();
    toast("🌵 Thorn bed! +5 seconds on the clock.", 1800);
  }
  if (p.x === state.exit.x && p.y === state.exit.y) {
    if (state.keysHeld >= 3) winGame();
    else {
      sfx.playGateLocked();
      toast(`🔒 The golden gate is chained — ${3 - state.keysHeld} moon key(s) still missing!`);
    }
  }
  updateHud();
}

function winGame() {
  state.won = true;
  state.running = false;
  sfx.playWin();
  const total = state.elapsed + state.penalty;
  const efficiency = state.par / Math.max(1, state.steps);
  const stars = efficiency > 0.62 && state.fliesHeld >= 3 ? 3 : efficiency > 0.42 ? 2 : 1;
  $("win-stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  $("win-stats").innerHTML =
    `⏱ Escape time <b>${formatTime(total)}</b> &middot; 👣 <b>${state.steps}</b> steps<br>` +
    `🗝 Moon keys <b>3 / 3</b> &middot; ✨ Fireflies <b>${state.fliesHeld} / 6</b> &middot; ` +
    `🗺️ Explored <b>${Math.round(state.explored.size / (state.maze.cols * state.maze.rows) * 100)}%</b><br>` +
    `${state.level.icon} ${state.level.name} complete — the garden glows behind you.`;
  const bestKey = "lantern-labyrinth-best-" + state.levelIndex;
  const prev = localStorage.getItem(bestKey);
  if (!prev || formatTime(total) < prev) localStorage.setItem(bestKey, formatTime(total));
  $("btn-next").textContent = state.levelIndex < LEVELS.length - 1 ? "Next garden →" : "↻ Dawn again";
  setTimeout(() => $("overlay-win").classList.remove("hidden"), 650);
}

function startRun() {
  $("overlay-start").classList.add("hidden");
  $("overlay-win").classList.add("hidden");
  state.running = true;
  toast("🏮 Find 3 moon keys in the dead ends, then the golden EXIT!", 3200);
}

function useFlare() {
  if (!state.running || state.won) return;
  if (state.flares <= 0) { toast("🔥 No flares left — trust the map!"); return; }
  state.flares--;
  state.flareUntil = performance.now() + 4200;
  reveal(state.player.x, state.player.y, 5);
  sfx.playFlare();
  toast("🔥 Lantern flare! The garden lights up around you.");
  updateHud();
}

/** Click-to-stroll: walk the shortest open path to the clicked cell. */
function strollTo(tx, ty) {
  if (!state.running || state.won) return;
  const path = findPath(state.maze, state.player.x, state.player.y, tx, ty);
  if (!path || !path.length) return;
  state.walkQueue = path;
}

// ---------- input ----------
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
const held = new Set();
window.addEventListener("keydown", (e) => {
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    held.add(e.code);
    state.walkQueue = [];
    tryStep(...KEY_DIRS[e.code]);
  } else if (e.code === "Space") { e.preventDefault(); useFlare(); }
  else if (e.code === "KeyC") toggleChalk();
  else if (e.code === "KeyR") { newGame(state.levelIndex); startRun(); }
  else if (e.code === "KeyM") toggleSound();
  else if (e.code === "Enter" && !state.running) startRun();
});
window.addEventListener("keyup", (e) => held.delete(e.code));

function toggleChalk() {
  state.chalkOn = !state.chalkOn;
  if (state.chalkOn) state.chalk.add(cellKey(state.player.x, state.player.y));
  toast(state.chalkOn ? "🖍️ Chalk trail on — mark where you have been." : "🖍️ Chalk trail off.", 1500);
  updateHud();
}
function toggleSound() {
  sfx.setSoundEnabled(!sfx.soundEnabled());
  $("sound-state").textContent = sfx.soundEnabled() ? "on" : "off";
}

mazeCanvas.addEventListener("click", (e) => {
  const rect = mazeCanvas.getBoundingClientRect();
  const geo = mazeGeometry(mazeCanvas, state.maze);
  const tx = Math.floor(((e.clientX - rect.left) * mazeCanvas.width / rect.width - geo.ox) / geo.cell);
  const ty = Math.floor(((e.clientY - rect.top) * mazeCanvas.height / rect.height - geo.oy) / geo.cell);
  if (tx >= 0 && ty >= 0 && tx < state.maze.cols && ty < state.maze.rows) strollTo(tx, ty);
});

document.querySelectorAll("#dpad button").forEach((b) =>
  b.addEventListener("click", () => {
    const [dx, dy] = b.dataset.dir.split(",").map(Number);
    state.walkQueue = [];
    tryStep(dx, dy);
  }));
document.querySelectorAll(".level-btn[data-level]").forEach((b) =>
  b.addEventListener("click", () => { pickedLevel = Number(b.dataset.level); newGame(pickedLevel); }));
$("btn-start").addEventListener("click", startRun);
$("btn-flare").addEventListener("click", useFlare);
$("btn-chalk").addEventListener("click", toggleChalk);
$("btn-sound").addEventListener("click", toggleSound);
$("btn-restart").addEventListener("click", () => { newGame(state.levelIndex); startRun(); });
$("btn-menu").addEventListener("click", () => {
  state.running = false;
  $("overlay-win").classList.add("hidden");
  $("overlay-start").classList.remove("hidden");
});
$("btn-again").addEventListener("click", () => { newGame(state.levelIndex); startRun(); });
$("btn-next").addEventListener("click", () => {
  pickedLevel = (state.levelIndex + 1) % LEVELS.length;
  newGame(pickedLevel);
  startRun();
});

// ---------- main loop ----------
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.running && !state.won) {
    state.elapsed += dt;
    if (state.moveTo) {
      state.moveT += dt * 6.2; // cells per second
      const t = Math.min(1, state.moveT);
      const ease = t * t * (3 - 2 * t);
      state.player.px = state.moveFrom.x + (state.moveTo.x - state.moveFrom.x) * ease;
      state.player.py = state.moveFrom.y + (state.moveTo.y - state.moveFrom.y) * ease;
      if (t >= 1) arrive();
    } else if (state.walkQueue.length) {
      const next = state.walkQueue[0];
      if (tryStep(next.x - state.player.x, next.y - state.player.y)) state.walkQueue.shift();
      else state.walkQueue = [];
    } else {
      for (const code of held) { if (tryStep(...KEY_DIRS[code])) break; }
    }
    if (Math.floor(state.elapsed * 4) !== Math.floor((state.elapsed - dt) * 4)) updateHud();
  }
  drawMaze(mazeCtx, state, now);
  drawMinimap(mapCtx, state);
  requestAnimationFrame(frame);
}

// ---------- screenshot staging (?shot=cover|start|keys|win) ----------
// Drives the real game state along real paths so screenshots are honest renders.
function walkInstantlyTo(tx, ty) {
  const path = findPath(state.maze, state.player.x, state.player.y, tx, ty) || [];
  for (const step of path) {
    state.player.x = step.x; state.player.y = step.y;
    state.steps++;
    reveal(step.x, step.y, 2);
    if (state.chalkOn) state.chalk.add(cellKey(step.x, step.y));
    const key = state.keys.find((k) => !k.taken && k.x === step.x && k.y === step.y);
    if (key) { key.taken = true; state.keysHeld++; }
    const fly = state.flies.find((f) => !f.taken && f.x === step.x && f.y === step.y);
    if (fly) { fly.taken = true; state.fliesHeld++; }
  }
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  state.player.face = 1;
}

function stageShot(name) {
  if (name === "start") {
    newGame(0);
    reveal(2, 2, 3);
    state.elapsed = 0;
    updateHud();
    return; // start overlay stays up
  }
  if (name === "cover") {
    newGame(1);
    state.chalkOn = true;
    const sorted = [...state.keys].sort((a, b) =>
      (Math.abs(a.x) + Math.abs(a.y)) - (Math.abs(b.x) + Math.abs(b.y)));
    walkInstantlyTo(sorted[0].x, sorted[0].y);
    walkInstantlyTo(sorted[1].x, sorted[1].y);
    // Head part-way toward the third key so the run looks alive.
    const toward = findPath(state.maze, state.player.x, state.player.y, sorted[2].x, sorted[2].y) || [];
    const stop = toward[Math.min(toward.length - 1, 9)];
    if (stop) walkInstantlyTo(stop.x, stop.y);
    state.elapsed = 83; state.penalty = 5;
    startRun();
    toast("🗝 Moon key 2 of 3! One more hides in a dead end…", 60000);
    updateHud();
    state.running = false; // freeze the clock for the render
    return;
  }
  if (name === "keys") {
    newGame(0);
    state.chalkOn = true;
    for (const key of state.keys) walkInstantlyTo(key.x, key.y);
    const toward = findPath(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y) || [];
    const stop = toward[Math.max(0, toward.length - 5)];
    if (stop) walkInstantlyTo(stop.x, stop.y);
    state.elapsed = 127; state.penalty = 0;
    startRun();
    toast("🗝 Third moon key! The golden gate swings open — EXIT!", 60000);
    updateHud();
    state.running = false;
    return;
  }
  if (name === "win") {
    newGame(1);
    state.chalkOn = true;
    for (const key of state.keys) walkInstantlyTo(key.x, key.y);
    walkInstantlyTo(state.exit.x, state.exit.y);
    state.elapsed = 154; state.penalty = 5;
    $("overlay-start").classList.add("hidden");
    winGame();
    $("overlay-win").classList.remove("hidden");
    updateHud();
  }
}

newGame(0);
const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(shot);
requestAnimationFrame(frame);
