// maze.js — seeded maze generation, pathfinding and placement helpers.
// A maze is a grid of cells; each cell knows its four walls [N, E, S, W].

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: "north" },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: "east" },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: "south" },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: "west" },
];

export const cellKey = (x, y) => x + "," + y;

/** Small deterministic PRNG so every garden is the same for every player. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a perfect maze with a recursive backtracker, then knock down a
 * few extra walls so there are loops: a wrong turn can be recovered from,
 * but it still costs time and steps.
 */
export function generateMaze(cols, rows, seed, loopChance = 0.07) {
  const rand = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, 0)];
  at(0, 0).visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, nx: cur.x + d.dx, ny: cur.y + d.dy }))
      .filter(({ nx, ny }) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, nx, ny } = options[Math.floor(rand() * options.length)];
    cur.walls[d.wall] = false;
    at(nx, ny).walls[d.opposite] = false;
    at(nx, ny).visited = true;
    stack.push(at(nx, ny));
  }
  // Extra openings make loops (and shortcuts worth discovering).
  for (const cell of cells) {
    for (const d of [DIRS[1], DIRS[2]]) {
      const nx = cell.x + d.dx, ny = cell.y + d.dy;
      if (nx < cols && ny < rows && cell.walls[d.wall] && rand() < loopChance) {
        cell.walls[d.wall] = false;
        at(nx, ny).walls[d.opposite] = false;
      }
    }
  }
  return { cols, rows, cells, at, rand };
}

/** Open neighbours of a cell (no wall between). */
export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  return DIRS
    .filter((d) => !cell.walls[d.wall])
    .map((d) => ({ x: x + d.dx, y: y + d.dy, dir: d }));
}

/** Breadth-first shortest path from (sx,sy) to (tx,ty), start excluded. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map([[cellKey(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length) {
    const cur = queue.shift();
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const k = cellKey(n.x, n.y);
      if (prev.has(k)) continue;
      prev.set(k, cur);
      if (n.x === tx && n.y === ty) {
        const path = [];
        let node = { x: tx, y: ty };
        while (node && !(node.x === sx && node.y === sy)) {
          path.unshift(node);
          node = prev.get(cellKey(node.x, node.y));
        }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

/** Walking distance from a start cell to every cell (BFS flood). */
export function distancesFrom(maze, sx, sy) {
  const dist = new Map([[cellKey(sx, sy), 0]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length) {
    const cur = queue.shift();
    const d0 = dist.get(cellKey(cur.x, cur.y));
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const k = cellKey(n.x, n.y);
      if (!dist.has(k)) { dist.set(k, d0 + 1); queue.push(n); }
    }
  }
  return dist;
}

/** Cells with three walls — the dead ends where treasure likes to hide. */
export function deadEnds(maze) {
  return maze.cells.filter((c) => c.walls.filter(Boolean).length === 3);
}

/**
 * Pick `count` treasure spots: far from the start, preferring dead ends,
 * and spread apart so each key is its own little expedition.
 */
export function pickSpots(maze, count, rand, taken, minSpread = 5) {
  const dist = distancesFrom(maze, 0, 0);
  const ends = deadEnds(maze)
    .filter((c) => !taken.has(cellKey(c.x, c.y)))
    .sort((a, b) => dist.get(cellKey(b.x, b.y)) - dist.get(cellKey(a.x, a.y)));
  const pool = ends.length >= count ? ends : maze.cells
    .filter((c) => !taken.has(cellKey(c.x, c.y)))
    .sort((a, b) => dist.get(cellKey(b.x, b.y)) - dist.get(cellKey(a.x, a.y)));
  const picked = [];
  for (const cand of pool) {
    if (picked.length >= count) break;
    if (picked.every((p) => Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) >= minSpread)) {
      picked.push({ x: cand.x, y: cand.y });
    }
  }
  while (picked.length < count && pool.length) {
    const cand = pool[Math.floor(rand() * pool.length)];
    if (!picked.some((p) => p.x === cand.x && p.y === cand.y)) picked.push({ x: cand.x, y: cand.y });
  }
  return picked;
}

/** Random free cells for fireflies and thorn beds. */
export function scatter(maze, count, rand, taken) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < 4000) {
    const x = Math.floor(rand() * maze.cols);
    const y = Math.floor(rand() * maze.rows);
    const k = cellKey(x, y);
    if (taken.has(k) || out.some((p) => p.x === x && p.y === y)) continue;
    if (x + y < 4) continue; // keep the entrance gentle
    out.push({ x, y });
  }
  return out;
}
