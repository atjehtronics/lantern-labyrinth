// render.js — all canvas painting: the hedge maze by lantern light,
// the golden gate, keys and fireflies, and the map that fills as you go.

import { cellKey } from "./maze.js";

const HEDGE_DARK = "#14532d";
const HEDGE = "#1e7a45";
const HEDGE_LIGHT = "#3fae62";
const GOLD = "#ffd968";
const GOLD_DEEP = "#d9a51f";

/** Deterministic per-cell hash for flowers and stone flecks. */
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

export function mazeGeometry(canvas, maze) {
  const cell = Math.floor(Math.min(canvas.width / maze.cols, canvas.height / maze.rows));
  return {
    cell,
    ox: Math.floor((canvas.width - cell * maze.cols) / 2),
    oy: Math.floor((canvas.height - cell * maze.rows) / 2),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Stone path tiles: warm where the lantern has been, cool night elsewhere. */
function drawPaths(ctx, state, geo) {
  const { maze, explored } = state;
  const { cell, ox, oy } = geo;
  ctx.fillStyle = "#0a2436";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const c of maze.cells) {
    const seen = explored.has(cellKey(c.x, c.y));
    const checker = (c.x + c.y) % 2 === 0;
    ctx.fillStyle = seen
      ? (checker ? "#3d6b57" : "#356350")
      : (checker ? "#17394a" : "#143242");
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
    if (seen && hash(c.x, c.y, 7) > 0.72) {
      ctx.fillStyle = "rgba(255, 230, 160, .16)";
      ctx.beginPath();
      ctx.arc(ox + (c.x + 0.25 + hash(c.x, c.y, 8) * 0.5) * cell,
              oy + (c.y + 0.25 + hash(c.x, c.y, 9) * 0.5) * cell, 2.2, 0, 7);
      ctx.fill();
    }
  }
}

/** Hedge walls as fat rounded strokes with leafy highlights and flowers. */
function drawHedges(ctx, state, geo) {
  const { maze, explored } = state;
  const { cell, ox, oy } = geo;
  const thick = Math.max(7, cell * 0.30);
  const segments = [];
  for (const c of maze.cells) {
    const x0 = ox + c.x * cell, y0 = oy + c.y * cell;
    if (c.walls[0]) segments.push([x0, y0, x0 + cell, y0, c]);
    if (c.walls[3]) segments.push([x0, y0, x0, y0 + cell, c]);
    if (c.x === maze.cols - 1 && c.walls[1]) segments.push([x0 + cell, y0, x0 + cell, y0 + cell, c]);
    if (c.y === maze.rows - 1 && c.walls[2]) segments.push([x0, y0 + cell, x0 + cell, y0 + cell, c]);
  }
  ctx.lineCap = "round";
  for (const pass of [0, 1, 2]) {
    for (const [x1, y1, x2, y2, c] of segments) {
      const seen = explored.has(cellKey(c.x, c.y));
      ctx.strokeStyle = pass === 0 ? "#0a3520"
        : pass === 1 ? (seen ? HEDGE : "#175c3d")
        : (seen ? HEDGE_LIGHT : "#22714a");
      ctx.lineWidth = pass === 0 ? thick + 3 : pass === 1 ? thick : thick * 0.45;
      ctx.beginPath();
      const lift = pass === 2 ? -thick * 0.16 : 0;
      ctx.moveTo(x1, y1 + lift);
      ctx.lineTo(x2, y2 + lift);
      ctx.stroke();
    }
  }
  // Batik-garden flowers dotted along the hedges.
  for (const [x1, y1, x2, y2, c] of segments) {
    const h = hash(c.x, c.y, x1 === x2 ? 31 : 37);
    if (h < 0.62) continue;
    const t = 0.2 + h * 0.6;
    const fx = x1 + (x2 - x1) * t, fy = y1 + (y2 - y1) * t - thick * 0.18;
    ctx.fillStyle = h > 0.86 ? "#ff9ecb" : "#ffd968";
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, 2.1, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, 7); ctx.fill();
  }
}

function drawStartFlag(ctx, geo) {
  const { cell, ox, oy } = geo;
  const x = ox + cell * 0.30, y = oy + cell * 0.78;
  ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - cell * 0.62); ctx.stroke();
  ctx.fillStyle = "#2ee6a8";
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.62);
  ctx.lineTo(x + cell * 0.42, y - cell * 0.50);
  ctx.lineTo(x, y - cell * 0.38);
  ctx.closePath(); ctx.fill();
  ctx.font = `800 ${Math.max(10, cell * 0.30)}px Trebuchet MS, sans-serif`;
  ctx.fillStyle = "#d8ffe9";
  ctx.fillText("START", ox + cell * 0.10, oy + cell * 0.30);
}

/** The way out: a golden gate, chained until the three moon keys turn. */
function drawGoldenGate(ctx, state, geo, now) {
  const { cell, ox, oy } = geo;
  const ex = ox + state.exit.x * cell, ey = oy + state.exit.y * cell;
  const cx = ex + cell / 2, open = state.keysHeld >= 3;
  const pulse = 0.75 + Math.sin(now / 320) * 0.25;
  const glow = ctx.createRadialGradient(cx, ey + cell / 2, 2, cx, ey + cell / 2, cell * 1.5);
  glow.addColorStop(0, open ? `rgba(140,255,170,${0.55 * pulse})` : `rgba(255,200,70,${0.42 * pulse})`);
  glow.addColorStop(1, "rgba(255,200,70,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(ex - cell, ey - cell, cell * 3, cell * 3);
  // Posts and arch.
  ctx.fillStyle = GOLD_DEEP;
  roundRect(ctx, ex + cell * 0.08, ey + cell * 0.18, cell * 0.16, cell * 0.82, 3); ctx.fill();
  roundRect(ctx, ex + cell * 0.76, ey + cell * 0.18, cell * 0.16, cell * 0.82, 3); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(4, cell * 0.13);
  ctx.beginPath();
  ctx.arc(cx, ey + cell * 0.42, cell * 0.36, Math.PI, 0);
  ctx.stroke();
  // Door: glowing opening when unlocked, barred gold when locked.
  ctx.fillStyle = open ? "#baffd2" : "#8a5f08";
  roundRect(ctx, ex + cell * 0.26, ey + cell * 0.30, cell * 0.48, cell * 0.70, cell * 0.20); ctx.fill();
  if (!open) {
    ctx.strokeStyle = "#5c3f08"; ctx.lineWidth = 3;
    for (const fx of [0.38, 0.50, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(ex + cell * fx, ey + cell * 0.32);
      ctx.lineTo(ex + cell * fx, ey + cell * 0.98);
      ctx.stroke();
    }
    ctx.font = `${cell * 0.42}px serif`;
    ctx.textAlign = "center";
    ctx.fillText("🔒", cx, ey + cell * 0.78);
    ctx.textAlign = "left";
  } else {
    ctx.font = `${cell * 0.44}px serif`;
    ctx.textAlign = "center";
    ctx.fillText("🌟", cx, ey + cell * 0.76);
    ctx.textAlign = "left";
  }
  // EXIT banner above the arch.
  const label = open ? "✦ EXIT · OPEN ✦" : "✦ EXIT ✦";
  ctx.font = `900 ${Math.max(12, cell * 0.40)}px Trebuchet MS, sans-serif`;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = open ? "#0d5c34" : "#7a4d00";
  const bx = Math.max(4, Math.min(cx - w / 2, ctx.canvas.width - w - 4));
  roundRect(ctx, bx, ey - cell * 0.34, w, cell * 0.44, 8); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#fff3cf"; ctx.textAlign = "center";
  ctx.fillText(label, bx + w / 2, ey - cell * 0.34 + cell * 0.33);
  ctx.textAlign = "left";
}

function drawMoonKey(ctx, x, y, s, now) {
  const bob = Math.sin(now / 380 + x) * s * 0.08;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = "rgba(255,190,60,.95)";
  ctx.shadowBlur = 14;
  ctx.strokeStyle = GOLD; ctx.lineWidth = s * 0.14;
  ctx.beginPath(); ctx.arc(-s * 0.22, -s * 0.16, s * 0.24, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, 0); ctx.lineTo(s * 0.42, s * 0.34);
  ctx.moveTo(s * 0.24, s * 0.17); ctx.lineTo(s * 0.36, s * 0.02);
  ctx.moveTo(s * 0.38, s * 0.30); ctx.lineTo(s * 0.52, s * 0.16);
  ctx.stroke();
  ctx.restore();
}

function drawThorns(ctx, cx, cy, s) {
  ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(a + 0.5) * s * 0.34, cy + Math.sin(a + 0.5) * s * 0.34,
      cx + Math.cos(a) * s * 0.46, cy + Math.sin(a) * s * 0.46);
    ctx.stroke();
  }
  ctx.fillStyle = "#7e22ce";
  ctx.beginPath(); ctx.arc(cx, cy, s * 0.13, 0, 7); ctx.fill();
}

function drawFirefly(ctx, cx, cy, s, now, seed) {
  const bob = Math.sin(now / 300 + seed * 9) * s * 0.14;
  const glow = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, s * 0.62);
  glow.addColorStop(0, "rgba(255,240,150,.95)");
  glow.addColorStop(0.35, "rgba(255,220,90,.45)");
  glow.addColorStop(1, "rgba(255,220,90,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy + bob, s * 0.62, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff7c2";
  ctx.beginPath(); ctx.arc(cx, cy + bob, s * 0.13, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath(); ctx.ellipse(cx - s * 0.16, cy + bob - s * 0.12, s * 0.16, s * 0.08, -0.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + s * 0.16, cy + bob - s * 0.12, s * 0.16, s * 0.08, 0.6, 0, 7); ctx.fill();
}

/** The lantern-bearer: teal hood, warm face, swinging paper lantern. */
function drawPlayer(ctx, state, geo, now) {
  const { cell, ox, oy } = geo;
  const p = state.player;
  const cx = ox + (p.px + 0.5) * cell;
  const cy = oy + (p.py + 0.5) * cell;
  const s = cell;
  const stepBob = p.moving ? Math.abs(Math.sin(now / 90)) * s * 0.06 : 0;
  // Lantern glow pool.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 2.6);
  glow.addColorStop(0, "rgba(255,205,90,.34)");
  glow.addColorStop(0.55, "rgba(255,180,70,.13)");
  glow.addColorStop(1, "rgba(255,180,70,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, s * 2.6, 0, 7); ctx.fill();
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.40, s * 0.30, s * 0.11, 0, 0, 7); ctx.fill();
  // Cloak.
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.42 - stepBob);
  ctx.quadraticCurveTo(cx + s * 0.34, cy - s * 0.05, cx + s * 0.30, cy + s * 0.40);
  ctx.quadraticCurveTo(cx, cy + s * 0.50, cx - s * 0.30, cy + s * 0.40);
  ctx.quadraticCurveTo(cx - s * 0.34, cy - s * 0.05, cx, cy - s * 0.42 - stepBob);
  ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  // Hood and face.
  ctx.fillStyle = "#115e59";
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.24 - stepBob, s * 0.235, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd9b3";
  ctx.beginPath(); ctx.arc(cx + p.face * s * 0.03, cy - s * 0.20 - stepBob, s * 0.165, 0, 7); ctx.fill();
  ctx.fillStyle = "#263238";
  ctx.beginPath(); ctx.arc(cx - s * 0.06 + p.face * s * 0.03, cy - s * 0.22 - stepBob, 2.1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.06 + p.face * s * 0.03, cy - s * 0.22 - stepBob, 2.1, 0, 7); ctx.fill();
  ctx.strokeStyle = "#b4653a"; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx + p.face * s * 0.03, cy - s * 0.16 - stepBob, s * 0.07, 0.25, Math.PI - 0.25); ctx.stroke();
  // Lantern on a stick, held out front.
  const lx = cx + (p.face || 1) * s * 0.42;
  const ly = cy + s * 0.02 - stepBob + Math.sin(now / 420) * 2;
  ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx + (p.face || 1) * s * 0.18, cy + s * 0.10); ctx.lineTo(lx, ly - s * 0.26); ctx.stroke();
  ctx.shadowColor = "rgba(255,190,60,1)"; ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffb52e";
  roundRect(ctx, lx - s * 0.15, ly - s * 0.24, s * 0.30, s * 0.40, s * 0.13); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#fff3cf";
  ctx.font = `900 ${s * 0.26}px serif`; ctx.textAlign = "center";
  ctx.fillText("✦", lx, ly + s * 0.08);
  ctx.textAlign = "left";
}

/** Paint the whole garden. */
export function drawMaze(ctx, state, now) {
  const geo = mazeGeometry(ctx.canvas, state.maze);
  drawPaths(ctx, state, geo);
  // Chalk trail dots.
  if (state.chalkOn) {
    ctx.fillStyle = "rgba(255,244,200,.55)";
    for (const k of state.chalk) {
      const [x, y] = k.split(",").map(Number);
      ctx.beginPath();
      ctx.arc(geo.ox + (x + 0.5) * geo.cell, geo.oy + (y + 0.5) * geo.cell, 2, 0, 7);
      ctx.fill();
    }
  }
  for (const k of state.thorns) {
    const [x, y] = k.split(",").map(Number);
    if (state.explored.has(k)) drawThorns(ctx, geo.ox + (x + 0.5) * geo.cell, geo.oy + (y + 0.5) * geo.cell, geo.cell);
  }
  state.flies.forEach((f, i) => {
    if (!f.taken && state.explored.has(cellKey(f.x, f.y))) {
      drawFirefly(ctx, geo.ox + (f.x + 0.5) * geo.cell, geo.oy + (f.y + 0.5) * geo.cell, geo.cell, now, i + 1);
    }
  });
  for (const key of state.keys) {
    if (!key.taken && state.explored.has(cellKey(key.x, key.y))) {
      drawMoonKey(ctx, geo.ox + (key.x + 0.5) * geo.cell, geo.oy + (key.y + 0.5) * geo.cell, geo.cell, now);
    }
  }
  drawHedges(ctx, state, geo);
  drawStartFlag(ctx, geo);
  drawGoldenGate(ctx, state, geo, now);
  // Night vignette, lifted a little during a lantern flare.
  const p = state.player;
  const px = geo.ox + (p.px + 0.5) * geo.cell;
  const py = geo.oy + (p.py + 0.5) * geo.cell;
  const flare = now < state.flareUntil;
  const dark = ctx.createRadialGradient(px, py, geo.cell * (flare ? 5.5 : 3.2), px, py, geo.cell * (flare ? 13 : 10));
  dark.addColorStop(0, "rgba(4,10,28,0)");
  dark.addColorStop(1, `rgba(4,10,28,${state.level.darkness})`);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawPlayer(ctx, state, geo, now);
  return geo;
}

/** The side map: blank night that fills with explored paths and hedges. */
export function drawMinimap(ctx, state) {
  const { maze, explored } = state;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = "#08131f";
  ctx.fillRect(0, 0, W, H);
  const cell = Math.min(W / maze.cols, H / maze.rows);
  const ox = (W - cell * maze.cols) / 2, oy = (H - cell * maze.rows) / 2;
  for (const c of maze.cells) {
    const seen = explored.has(cellKey(c.x, c.y));
    ctx.fillStyle = seen ? ((c.x + c.y) % 2 ? "#1f7a5c" : "#238768") : "#0e2233";
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell - 0.5, cell - 0.5);
    if (!seen) {
      ctx.fillStyle = "rgba(140,180,210,.20)";
      ctx.beginPath();
      ctx.arc(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, 1.1, 0, 7);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "#0b3d24";
  ctx.lineWidth = Math.max(2, cell * 0.42);
  ctx.lineCap = "round";
  for (const c of maze.cells) {
    if (!explored.has(cellKey(c.x, c.y))) continue;
    const x0 = ox + c.x * cell, y0 = oy + c.y * cell;
    ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
    if (c.walls[3]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
    if (c.x === maze.cols - 1 && c.walls[1]) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
    if (c.y === maze.rows - 1 && c.walls[2]) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
    ctx.stroke();
  }
  // Gate always marked; keys appear once their dead end is explored.
  ctx.fillStyle = "#7dffb0";
  ctx.shadowColor = "#7dffb0"; ctx.shadowBlur = 7;
  ctx.fillRect(ox + state.exit.x * cell + 1, oy + state.exit.y * cell + 1, cell - 2, cell - 2);
  ctx.shadowBlur = 0;
  for (const key of state.keys) {
    if (!key.taken && explored.has(cellKey(key.x, key.y))) {
      ctx.fillStyle = "#ffb52e";
      ctx.beginPath();
      ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(2.6, cell * 0.30), 0, 7);
      ctx.fill();
    }
  }
  const p = state.player;
  ctx.fillStyle = "#ffdf6b";
  ctx.shadowColor = "#ffdf6b"; ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(ox + (p.px + 0.5) * cell, oy + (p.py + 0.5) * cell, Math.max(3, cell * 0.34), 0, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#7a4d00"; ctx.lineWidth = 1.6; ctx.stroke();
}
