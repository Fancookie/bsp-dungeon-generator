/**
 * renderer.ts — pure canvas renderer
 * ────────────────────────────────────
 * Takes a GenerationStep snapshot and paints it onto a 2D canvas context.
 * No state, no side-effects: same snapshot → same pixels every call.
 */

import type { GenerationStep, Corridor } from './bsp';

// ── Colour palette ────────────────────────────────────────────────────────────
// Dark dungeon aesthetic — low-brightness background, blue accent tones.
const C = {
  bg:             '#090912',          // map background (void / undiscovered)
  splitLine:      '#1c3a58',          // BSP partition boundary
  highlightFill:  'rgba(60,130,220,0.07)', // subtle tint over active partition
  highlightEdge:  'rgba(60,130,220,0.45)', // dashed outline of active partition
  roomFill:       '#0f1c2c',          // room floor colour
  roomEdge:       '#3070b8',          // room wall outline
  corridorFill:   'rgba(48,112,184,0.55)', // corridor (semi-transparent)
} as const;

const CORRIDOR_W = 3; // corridor width in pixels

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Render one step of the BSP generation onto `ctx`.
 * Call this inside requestAnimationFrame for smooth playback.
 */
export function renderStep(
  ctx: CanvasRenderingContext2D,
  step: GenerationStep,
): void {
  const { width, height } = ctx.canvas;

  // 1. Clear canvas
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Draw highlight — translucent fill + dashed outline around the
  //    partition currently being processed.  Gives the viewer a "this is
  //    where the algorithm is right now" anchor.
  if (step.highlight) {
    const h = step.highlight;
    ctx.fillStyle = C.highlightFill;
    ctx.fillRect(h.x, h.y, h.w, h.h);

    ctx.strokeStyle = C.highlightEdge;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(h.x + 0.5, h.y + 0.5, h.w - 1, h.h - 1);
    ctx.setLineDash([]);
  }

  // 3. Draw BSP split lines (accumulated partition boundaries)
  ctx.strokeStyle = C.splitLine;
  ctx.lineWidth = 0.5;
  for (const ln of step.splitLines) {
    ctx.beginPath();
    ctx.moveTo(ln.x1 + 0.5, ln.y1 + 0.5);
    ctx.lineTo(ln.x2 + 0.5, ln.y2 + 0.5);
    ctx.stroke();
  }

  // 4. Draw corridors — underneath rooms so room edges stay crisp
  ctx.fillStyle = C.corridorFill;
  for (const c of step.corridors) {
    drawCorridor(ctx, c);
  }

  // 5. Draw rooms
  for (const r of step.rooms) {
    ctx.fillStyle = C.roomFill;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    ctx.strokeStyle = C.roomEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
}

// ── Internal helpers ──────────────────────────────────────────────────────────

/**
 * Draw an L-shaped corridor as two filled rectangles.
 *
 * "h-first": horizontal segment from (x1,y1)→(x2,y1), then vertical (x2,y1)→(x2,y2).
 * "v-first": vertical segment first, then horizontal.
 *
 * hw = half-width offset so the corridor is centred on the line between room centers.
 */
function drawCorridor(ctx: CanvasRenderingContext2D, c: Corridor): void {
  const hw = Math.floor(CORRIDOR_W / 2);

  if (c.corner === 'h-first') {
    // Horizontal leg
    const x = Math.min(c.x1, c.x2);
    const w = Math.abs(c.x2 - c.x1) + CORRIDOR_W;
    ctx.fillRect(x - hw, c.y1 - hw, w, CORRIDOR_W);

    // Vertical leg
    const y = Math.min(c.y1, c.y2);
    const h = Math.abs(c.y2 - c.y1) + CORRIDOR_W;
    ctx.fillRect(c.x2 - hw, y - hw, CORRIDOR_W, h);
  } else {
    // Vertical leg first
    const y = Math.min(c.y1, c.y2);
    const h = Math.abs(c.y2 - c.y1) + CORRIDOR_W;
    ctx.fillRect(c.x1 - hw, y - hw, CORRIDOR_W, h);

    // Horizontal leg
    const x = Math.min(c.x1, c.x2);
    const w = Math.abs(c.x2 - c.x1) + CORRIDOR_W;
    ctx.fillRect(x - hw, c.y2 - hw, w, CORRIDOR_W);
  }
}
