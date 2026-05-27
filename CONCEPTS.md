# Technical Concepts — Sample 1: BSP Dungeon Generator

_This file is the quick-read for the evaluation board._

---

## Binary Space Partitioning (BSP)

A spatial partitioning technique that recursively divides a rectangle into
two halves along a random axis (horizontal or vertical). The process
continues until partitions are too small to divide further or a depth
limit is reached. The resulting structure is a binary tree where each
leaf represents a region of the map guaranteed not to overlap with any other.

**Why it matters:** BSP gives non-overlapping rooms by construction — no
collision detection needed. It is widely used in classic roguelikes
(NetHack, Angband) and AAA level-generation pipelines.

---

## Seeded Pseudo-Random Number Generation (PRNG)

All randomness runs through **Mulberry32**, a 32-bit PRNG that produces a
deterministic sequence from a single integer seed. The same seed always
produces the same dungeon — this is a core feature, not an accident.

```
seed string → FNV-1a hash → 32-bit integer → Mulberry32 stream
```

**FNV-1a** (Fowler–Noll–Vo) is a fast, well-distributed non-cryptographic
hash function used to map an arbitrary string ("dungeon", "h_da", "42") to
the integer seed space.

---

## Binary Tree Traversal (DFS)

Three separate depth-first traversals drive the three generation phases:

1. **Split phase** — pre-order DFS: split the current node before recursing
   into children. This mirrors how a human would physically divide a room.
2. **Room placement** — post-order on leaves: visit only nodes with no
   children and carve a room into each.
3. **Corridor connection** — post-order on internal nodes: connect sibling
   subtrees bottom-up so deep connections are laid before shallow ones,
   ensuring full reachability.

---

## Snapshot-Based Algorithm Visualisation

Rather than stepping through live mutable state, the generator runs to
completion in a single synchronous pass and produces an **ordered array
of immutable snapshots** — one per meaningful event (split line, room
placed, corridor added). The renderer then plays these back at any speed
via `requestAnimationFrame`.

Benefits:
- Trivial scrubbing: step forward/backward with no re-simulation.
- Renderer is a pure function: `(ctx, step) → pixels`, fully testable.
- Separation of concerns: algorithm, state, and display are independent.

---

## HTML5 Canvas 2D Rendering Pipeline

All drawing is done through the browser's native `CanvasRenderingContext2D`
API — no WebGL, no framework. Key techniques:

- **Sub-pixel correction** (`x + 0.5`) to keep 1 px lines crisp on integer
  coordinates.
- **`setLineDash`** for the dashed highlight outline during the split phase.
- **Painter's algorithm** draw order: background → highlight → partition
  lines → corridors → rooms. Corridors are rendered before rooms so room
  edges sit cleanly on top.
- **Viewport scaling** via `ctx.scale()` to support HiDPI displays without
  changing the logical coordinate system.

---

## Concepts Summary (keyword list for quick scanning)

- Binary Space Partitioning
- Recursive tree construction
- Depth-first search (DFS) — pre-order and post-order
- Seeded PRNG (Mulberry32)
- FNV-1a string hashing
- Deterministic / reproducible generation
- Snapshot-based algorithm playback
- `requestAnimationFrame` animation loop
- HTML5 Canvas 2D — pure-function renderer
- Painter's algorithm draw order
- Sub-pixel rendering correction
