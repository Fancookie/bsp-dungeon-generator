# Sample 1 — BSP Dungeon Generator

**Procedural generation via Binary Space Partitioning**  
TypeScript · HTML5 Canvas · Vite · no external runtime dependencies

---

## What it is

A browser-based dungeon map generator that constructs rooms and corridors
algorithmically using Binary Space Partitioning. The generation plays back
step by step so the algorithm structure is fully visible: you watch the map
tree being cut, rooms appear in each leaf, then corridors stitch siblings
together.

Every result is reproducible — type any seed string and hit Enter to get
the same dungeon every time.

---

## What it demonstrates

| Concern | Technique |
|---------|-----------|
| Spatial partitioning | Binary Space Partitioning (recursive rectangle splitting) |
| Reproducible randomness | Seeded PRNG — Mulberry32 with FNV-1a string hashing |
| Data structures | Binary tree traversal (DFS for splits and corridor connection) |
| Algorithm visualisation | Snapshot-based step playback via `requestAnimationFrame` |
| Rendering pipeline | HTML5 Canvas 2D — pure-function renderer, no framework |

---

## How to run

```bash
cd 01-procedural-generation
npm install
npm run dev
```

Open `http://localhost:5173` in a browser. The dungeon generates and plays
back automatically on load.

No build step needed for development. `npm run build` produces a static
`dist/` folder that can be dropped on any static host.

---

## Controls

| Control | Effect |
|---------|--------|
| **Seed** text field + Enter | Regenerate with a new seed string |
| **[ GENERATE ]** | Regenerate with current settings and replay |
| **Max Depth** slider | Recursion depth cap — higher = more, smaller rooms |
| **Min Partition (px)** slider | Smallest allowed partition edge — lower = finer rooms |
| **Room Padding** slider | Random inset from partition edge to room wall |
| **Speed (steps/s)** slider | Playback speed from 1 (slow, educational) to 40 (near-instant) |
| **[ ▶ PLAY ] / [ ⏸ PAUSE ]** | Start or pause the animation |
| **[ ⟲ RESET ]** | Rewind to step 1 |
| **[ ◀ PREV ] / [ NEXT ▶ ]** | Step backward / forward one step at a time |

The phase indicator (SPLIT → ROOMS → CORRIDORS) and step counter update
in real time. The dashed yellow highlight shows which partition is currently
being processed.

---

## Screenshots

**Split phase in progress** — BSP lines accumulate, dashed outline marks
the active partition:

![Split phase](media/Screenshot%202026-05-27%20214618.png)

**Finished dungeon** — all rooms placed and corridors connected (seed: "dungeon"):

![Finished dungeon](media/Screenshot%202026-05-27%20214550.png)

**Different parameters** — Min Partition 70 px, Room Padding 14 — produces
more and smaller rooms:

![Different parameters](media/Screenshot%202026-05-27%20214705.png)

---

## Project structure

```
src/
  bsp.ts       — algorithm: PRNG, BSP split, room placement, corridor connection
  renderer.ts  — pure canvas draw function (snapshot → pixels, no side-effects)
  main.ts      — UI wiring + requestAnimationFrame playback loop
index.html     — layout + CSS (dark dungeon theme, no framework)
```

---

## Live demo

_TBD — to be hosted on GitHub Pages before submission._
