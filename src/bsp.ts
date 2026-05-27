/**
 * bsp.ts — Binary Space Partitioning dungeon generator
 * ─────────────────────────────────────────────────────
 *
 * HOW BSP WORKS (the short version):
 *
 *   1. Start with one rectangle covering the whole map.
 *   2. Pick a random axis (horizontal / vertical) and a cut point
 *      somewhere in the middle third — split the rectangle into two children.
 *   3. Recurse on each child until it is too small to split further
 *      OR we hit maxDepth.  The surviving small rectangles are "leaves".
 *   4. Carve a room (a slightly inset rect) inside each leaf.
 *   5. Walk back up the tree.  At each internal node, connect one room
 *      from the left subtree to one from the right subtree with an
 *      L-shaped corridor.
 *
 * Result: rooms that can never overlap (each lives in its own partition)
 * and a fully-connected dungeon (every leaf is reachable from any other).
 *
 * REPRODUCIBILITY:
 *   All randomness goes through a seeded PRNG (Mulberry32).  The same seed
 *   string always produces the same dungeon — essential for "share your seed".
 */

// ── Seeded PRNG ───────────────────────────────────────────────────────────────

/**
 * Mulberry32 — a fast, high-quality 32-bit generator.
 * Returns a closure that yields floats in [0, 1).
 * Reference: https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
 */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * FNV-1a string hash → 32-bit integer.
 * Lets users type any string as a seed ("dungeon", "hello", "42").
 */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ── Shared types ──────────────────────────────────────────────────────────────

/** An axis-aligned rectangle in canvas pixel space. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A room is just a Rect — the alias keeps intent clear. */
export type Room = Rect;

/**
 * A line segment.  Used to represent BSP split lines for rendering.
 * Storing them separately from the tree lets the renderer draw them
 * without re-traversing the tree.
 */
export interface SplitLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * An L-shaped corridor connecting two room centers.
 * "h-first": go horizontal first, then vertical.
 * "v-first": go vertical first, then horizontal.
 */
export interface Corridor {
  x1: number;
  y1: number; // start  (center of room A)
  x2: number;
  y2: number; // end    (center of room B)
  corner: 'h-first' | 'v-first';
}

/**
 * A full snapshot of the dungeon's state at one step of generation.
 * The renderer is a pure function of this snapshot — no mutable state escapes.
 */
export interface GenerationStep {
  phase: 'split' | 'room' | 'corridor';
  description: string;
  splitLines: SplitLine[]; // all partition lines drawn so far
  rooms: Room[];           // all rooms placed so far
  corridors: Corridor[];   // all corridors drawn so far
  highlight: Rect | null;  // partition currently being processed (for visual emphasis)
}

/** Configuration passed to generate(). */
export interface BSPConfig {
  canvasW: number;
  canvasH: number;
  maxDepth: number;       // recursion depth cap (2–7 typical)
  minSize: number;        // smallest allowed partition edge in pixels
  roomPadding: number;    // maximum random inset from partition edge to room edge
  seed: string;
}

// ── Internal node type ────────────────────────────────────────────────────────

interface BSPNode {
  rect: Rect;
  left?: BSPNode;
  right?: BSPNode;
  room?: Room; // only set on leaf nodes after Phase 2
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Run the full BSP dungeon generation and return every intermediate step.
 * The caller can play these back at any speed — the algorithm itself
 * runs instantly.
 */
export function generate(cfg: BSPConfig): GenerationStep[] {
  const rand = mulberry32(hashSeed(cfg.seed || 'dungeon'));
  const steps: GenerationStep[] = [];

  // Mutable accumulator arrays — we snapshot them (spread) into each step.
  const splitLines: SplitLine[] = [];
  const rooms: Room[] = [];
  const corridors: Corridor[] = [];

  /** Push a snapshot of the current state. */
  const snap = (
    phase: GenerationStep['phase'],
    description: string,
    highlight: Rect | null,
  ): void => {
    steps.push({
      phase,
      description,
      splitLines: [...splitLines],
      rooms: [...rooms],
      corridors: [...corridors],
      highlight,
    });
  };

  // ── Phase 1: Recursive splitting ─────────────────────────────────────────
  //
  // We traverse depth-first.  At each node we:
  //   a) Decide whether/how to split (or declare it a leaf).
  //   b) Record the split line.
  //   c) Save a snapshot showing the new line + the rect we just split.
  //   d) Recurse into the two children.
  //
  // Choosing the split axis:
  //   - If only one axis has room to split, use that.
  //   - If both do, prefer the LONGER dimension (avoids long thin slivers).
  //   - When the rect is square, flip a coin.
  //
  // Choosing the cut point:
  //   - Sample uniformly in [35 %, 65 %] of the chosen dimension.
  //   - This "safe zone" prevents degenerate near-zero partitions.

  const root: BSPNode = {
    rect: { x: 0, y: 0, w: cfg.canvasW, h: cfg.canvasH },
  };

  function split(node: BSPNode, depth: number): void {
    const { rect } = node;

    const canSplitV = rect.w >= cfg.minSize * 2; // space for a vertical cut
    const canSplitH = rect.h >= cfg.minSize * 2; // space for a horizontal cut

    if (depth >= cfg.maxDepth || (!canSplitV && !canSplitH)) {
      // This node becomes a leaf — nothing to record here;
      // it will get a room in Phase 2.
      return;
    }

    // Axis selection
    let horizontal: boolean;
    if (canSplitH && canSplitV) {
      horizontal =
        rect.h > rect.w ? true : rect.w > rect.h ? false : rand() < 0.5;
    } else {
      horizontal = canSplitH;
    }

    // Cut position (pixels from the top/left edge of this partition)
    const dim = horizontal ? rect.h : rect.w;
    const lo  = Math.floor(dim * 0.35);
    const hi  = Math.floor(dim * 0.65);
    const cut = lo + Math.floor(rand() * (hi - lo + 1));

    // Build child nodes and record the split line
    if (horizontal) {
      node.left  = { rect: { x: rect.x, y: rect.y,       w: rect.w, h: cut           } };
      node.right = { rect: { x: rect.x, y: rect.y + cut, w: rect.w, h: rect.h - cut  } };
      splitLines.push({
        x1: rect.x, y1: rect.y + cut,
        x2: rect.x + rect.w, y2: rect.y + cut,
      });
    } else {
      node.left  = { rect: { x: rect.x,       y: rect.y, w: cut,          h: rect.h } };
      node.right = { rect: { x: rect.x + cut, y: rect.y, w: rect.w - cut, h: rect.h } };
      splitLines.push({
        x1: rect.x + cut, y1: rect.y,
        x2: rect.x + cut, y2: rect.y + rect.h,
      });
    }

    snap(
      'split',
      `Depth ${depth} — ${horizontal ? 'horizontal' : 'vertical'} cut`,
      rect,
    );

    split(node.left,  depth + 1);
    split(node.right, depth + 1);
  }

  split(root, 0);

  // ── Phase 2: Room placement ───────────────────────────────────────────────
  //
  // Visit every leaf node and carve a room inside its partition.
  // The room is randomly inset from each edge by 2…roomPadding pixels.
  // This ensures rooms never touch partition boundaries (= always have walls).

  function placeRooms(node: BSPNode): void {
    if (node.left || node.right) {
      if (node.left)  placeRooms(node.left);
      if (node.right) placeRooms(node.right);
      return;
    }

    // Leaf: carve room
    const { rect } = node;
    const maxP = cfg.roomPadding;

    const padL = 2 + Math.floor(rand() * maxP);
    const padT = 2 + Math.floor(rand() * maxP);
    const padR = 2 + Math.floor(rand() * maxP);
    const padB = 2 + Math.floor(rand() * maxP);

    const room: Room = {
      x: rect.x + padL,
      y: rect.y + padT,
      w: Math.max(6, rect.w - padL - padR),
      h: Math.max(6, rect.h - padT - padB),
    };

    node.room = room;
    rooms.push(room);
    snap('room', `Room in partition ${rect.w}×${rect.h}`, rect);
  }

  placeRooms(root);

  // ── Phase 3: Corridor connection ──────────────────────────────────────────
  //
  // Walk the tree bottom-up.  At each internal node, pick one room from the
  // left subtree and one from the right subtree and connect their centers
  // with an L-shaped corridor.
  //
  // "L-shaped" means two axis-aligned segments meeting at a corner.
  // We randomly choose whether to go horizontal first or vertical first —
  // this breaks the visual monotony.
  //
  // Width of each corridor segment: 3 pixels (readable but not chunky).

  function getAnyRoom(node: BSPNode): Room | undefined {
    if (node.room) return node.room;
    if (node.left)  return getAnyRoom(node.left);
    if (node.right) return getAnyRoom(node.right);
    return undefined;
  }

  function connectRooms(node: BSPNode): void {
    if (!node.left || !node.right) return;

    // Recurse first so deeper corridors are added before shallower ones
    connectRooms(node.left);
    connectRooms(node.right);

    const a = getAnyRoom(node.left);
    const b = getAnyRoom(node.right);
    if (!a || !b) return;

    corridors.push({
      x1: Math.floor(a.x + a.w / 2),
      y1: Math.floor(a.y + a.h / 2),
      x2: Math.floor(b.x + b.w / 2),
      y2: Math.floor(b.y + b.h / 2),
      corner: rand() < 0.5 ? 'h-first' : 'v-first',
    });

    snap('corridor', `Connect sibling rooms`, null);
  }

  connectRooms(root);

  return steps;
}
