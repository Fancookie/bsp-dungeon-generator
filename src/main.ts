/**
 * main.ts — UI wiring + animation loop
 * ──────────────────────────────────────
 * Connects HTML controls → BSP generator → canvas renderer.
 * Keeps all DOM/RAF state here so bsp.ts and renderer.ts stay pure.
 */

import { generate }    from './bsp';
import { renderStep }  from './renderer';
import type { GenerationStep } from './bsp';

// ── DOM references ────────────────────────────────────────────────────────────

const canvas        = document.getElementById('canvas')       as HTMLCanvasElement;
const ctx           = canvas.getContext('2d')!;

const seedInput     = document.getElementById('seed')         as HTMLInputElement;
const depthSlider   = document.getElementById('depth')        as HTMLInputElement;
const minSizeSlider = document.getElementById('minSize')      as HTMLInputElement;
const paddingSlider = document.getElementById('padding')      as HTMLInputElement;
const speedSlider   = document.getElementById('speed')        as HTMLInputElement;

const depthVal      = document.getElementById('depthVal')     as HTMLSpanElement;
const minSizeVal    = document.getElementById('minSizeVal')   as HTMLSpanElement;
const paddingVal    = document.getElementById('paddingVal')   as HTMLSpanElement;
const speedVal      = document.getElementById('speedVal')     as HTMLSpanElement;

const btnGenerate   = document.getElementById('btnGenerate')  as HTMLButtonElement;
const btnPlayPause  = document.getElementById('btnPlayPause') as HTMLButtonElement;
const btnReset      = document.getElementById('btnReset')     as HTMLButtonElement;
const btnPrev       = document.getElementById('btnPrev')      as HTMLButtonElement;
const btnNext       = document.getElementById('btnNext')      as HTMLButtonElement;

const stepNum       = document.getElementById('stepNum')      as HTMLSpanElement;
const phaseLabel    = document.getElementById('phaseLabel')   as HTMLSpanElement;
const stepDesc      = document.getElementById('stepDesc')     as HTMLSpanElement;
const progressBar   = document.getElementById('progressBar')  as HTMLDivElement;
const dotSplit      = document.getElementById('dotSplit')     as HTMLDivElement;
const dotRoom       = document.getElementById('dotRoom')      as HTMLDivElement;
const dotCorridor   = document.getElementById('dotCorridor')  as HTMLDivElement;

// ── Playback state ────────────────────────────────────────────────────────────

let steps: GenerationStep[] = [];
let cursor   = 0;    // index into steps[]
let playing  = false;
let lastTime = 0;
let rafId    = 0;

// ── Slider live value labels ──────────────────────────────────────────────────

function bindLabel(slider: HTMLInputElement, label: HTMLSpanElement): void {
  label.textContent = slider.value;
  slider.addEventListener('input', () => { label.textContent = slider.value; });
}

bindLabel(depthSlider,   depthVal);
bindLabel(minSizeSlider, minSizeVal);
bindLabel(paddingSlider, paddingVal);
bindLabel(speedSlider,   speedVal);

// ── Generation ────────────────────────────────────────────────────────────────

function runGeneration(): void {
  stopPlayback();
  steps = generate({
    canvasW:     canvas.width,
    canvasH:     canvas.height,
    maxDepth:    parseInt(depthSlider.value),
    minSize:     parseInt(minSizeSlider.value),
    roomPadding: parseInt(paddingSlider.value),
    seed:        seedInput.value.trim() || 'dungeon',
  });
  cursor = 0;
  drawAt(cursor);
  startPlayback();
}

// ── Rendering ─────────────────────────────────────────────────────────────────

function drawAt(i: number): void {
  if (steps.length === 0) return;
  const step = steps[Math.min(i, steps.length - 1)];
  renderStep(ctx, step);
  updateUI(step, i);
}

function updateUI(step: GenerationStep, i: number): void {
  const total = steps.length;

  // Step counter
  stepNum.textContent   = `${Math.min(i + 1, total)} / ${total}`;
  phaseLabel.textContent = step.phase.toUpperCase();
  stepDesc.textContent  = step.description;

  // Progress bar
  progressBar.style.width = total > 1 ? `${(i / (total - 1)) * 100}%` : '100%';

  // Phase dots — show which phase we're in / have passed
  const phaseSeen = new Set(steps.slice(0, i + 1).map(s => s.phase));
  const isActive  = (p: GenerationStep['phase']) => step.phase === p;
  const isDone    = (p: GenerationStep['phase']) => !isActive(p) && phaseSeen.has(p);

  setDot(dotSplit,     isActive('split'),     isDone('split'));
  setDot(dotRoom,      isActive('room'),      isDone('room'));
  setDot(dotCorridor,  isActive('corridor'),  isDone('corridor'));
}

function setDot(dot: HTMLDivElement, active: boolean, done: boolean): void {
  dot.className = 'dot' + (active ? ' active' : done ? ' done' : '');
}

// ── Playback loop ─────────────────────────────────────────────────────────────

function startPlayback(): void {
  if (playing) return;
  playing = true;
  btnPlayPause.textContent = '[ ⏸ PAUSE ]';
  lastTime = performance.now();
  rafId = requestAnimationFrame(tick);
}

function stopPlayback(): void {
  playing = false;
  btnPlayPause.textContent = '[ ▶ PLAY ]';
  cancelAnimationFrame(rafId);
}

function tick(now: number): void {
  if (!playing) return;

  const stepsPerSec = parseInt(speedSlider.value);
  const interval    = 1000 / stepsPerSec;

  if (now - lastTime >= interval) {
    lastTime = now;
    if (cursor < steps.length - 1) {
      cursor++;
      drawAt(cursor);
    } else {
      stopPlayback(); // reached the end
      return;
    }
  }

  rafId = requestAnimationFrame(tick);
}

// ── Button handlers ───────────────────────────────────────────────────────────

btnGenerate.addEventListener('click', runGeneration);

btnPlayPause.addEventListener('click', () => {
  if (playing) {
    stopPlayback();
  } else if (cursor < steps.length - 1) {
    startPlayback();
  } else {
    // At the end — rewind and play again
    cursor = 0;
    startPlayback();
  }
});

btnReset.addEventListener('click', () => {
  stopPlayback();
  cursor = 0;
  drawAt(0);
});

btnPrev.addEventListener('click', () => {
  stopPlayback();
  if (cursor > 0) { cursor--; drawAt(cursor); }
});

btnNext.addEventListener('click', () => {
  stopPlayback();
  if (cursor < steps.length - 1) { cursor++; drawAt(cursor); }
});

// Regenerate on Enter in the seed field
seedInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runGeneration();
});

// ── Kick off on load ──────────────────────────────────────────────────────────

runGeneration();
