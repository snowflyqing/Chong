/**
 * Pure game rules, scoring, mask brush math, and parameter mapping
 * for 《冲冲冲！清理大师》. Decoupled from DOM / Three.js for fast unit testing.
 */

export type SceneMode = 'feed' | 'detail';
export type GamePhase = 'playing' | 'victory';
export type ToolMode = 'foam' | 'rinse';
export type NozzleMode = '集中柱' | '均衡喷' | '宽扇雾';
export type DirtStage = 'clean' | 'speckle' | 'faded' | 'heavy';

export const FEED_TAPS_TO_UNLOCK = 3;
export const VICTORY_CLEAN_THRESHOLD = 99; // percent (0-100) — auto-completes to 100%
export const HIGHLIGHT_HINT_THRESHOLD = 72; // subtly suggest residual dirt highlight
export const CLEAN_MILESTONES = [50, 80, 95] as const;
export const MIN_FLOW = 0.4;
export const MAX_FLOW = 1.8;
export const DEFAULT_FLOW = 1.0;

export interface FlowParams {
  flow: number;
  /** Brush radius in UV space (0..1) */
  brushRadiusUv: number;
  /** Slightly wider creamy coverage radius when spraying snow foam */
  foamRadiusUv: number;
  /** Brush cleaning strength per stamp (calibrated for 3-pass washing) */
  brushStrength: number;
  /** Extra piercing power against stubborn dark grime patches */
  stubbornPower: number;
  /** Particle burst count multiplier */
  particlesPerTick: number;
  /** Audio master gain (0..1) */
  audioVolume: number;
  /** Jet cylinder radius scale */
  jetRadius: number;
  /** Soft mist cone flare width */
  mistSpread: number;
  /** Plain-Chinese label describing nozzle spray shape */
  nozzleMode: NozzleMode;
}

export interface CarpetPreset {
  id: string;
  name: string;
  primary: string;
  primaryDark: string;
  border: string;
  accent: string;
  gold: string;
  ivory: string;
}

export const CARPET_PRESETS: readonly CarpetPreset[] = [
  {
    id: 'crimson-royal',
    name: '草莓珊瑚红',
    primary: '#e65b55',
    primaryDark: '#bf3e3b',
    border: '#5fa89f',
    accent: '#4f998e',
    gold: '#f5be4f',
    ivory: '#fff5e0',
  },
  {
    id: 'sapphire-court',
    name: '海盐薄荷蓝',
    primary: '#4b86b4',
    primaryDark: '#33628a',
    border: '#e66c5f',
    accent: '#63b3a6',
    gold: '#f7c95f',
    ivory: '#fff7e8',
  },
  {
    id: 'emerald-oasis',
    name: '开心果嫩绿',
    primary: '#529b7c',
    primaryDark: '#38755c',
    border: '#e87e5c',
    accent: '#f0b64e',
    gold: '#f8d275',
    ivory: '#fff8e7',
  },
];

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

/**
 * Classifies a normalized remaining-dirt sample (0..1) into the 4 visual stages:
 * heavy mud -> faded damp silt -> scattered residual speckles -> spotless clean wool.
 */
export function computeDirtStageFromValue(dirt01: number): DirtStage {
  const d = clamp(dirt01, 0, 1);
  if (d <= 0.06) return 'clean';
  if (d <= 0.36) return 'speckle';
  if (d <= 0.68) return 'faded';
  return 'heavy';
}

/**
 * Maps the bottom-left water flow slider (0.4 .. 1.8) into synchronized
 * rinse radius, foam spread, stubborn grime piercing, mist flare, particles, audio volume, and nozzle mode.
 */
export function computeFlowParams(rawFlow: number): FlowParams {
  const flow = clamp(rawFlow, MIN_FLOW, MAX_FLOW);
  const t = (flow - MIN_FLOW) / (MAX_FLOW - MIN_FLOW); // 0..1
  const nozzleMode: NozzleMode =
    t < 0.34 ? '集中柱' : t < 0.7 ? '均衡喷' : '宽扇雾';
  const brushRadiusUv = 0.048 + t * 0.078;
  return {
    flow,
    brushRadiusUv,
    foamRadiusUv: brushRadiusUv * 1.24,
    // Calibrated so a single pass fades mud, second leaves mud speckles, third shines clean!
    brushStrength: 0.40 + t * 0.18,
    // Focused narrow jet pierces stubborn oil/moss grime much faster!
    stubbornPower: 1.65 - t * 0.68,
    particlesPerTick: Math.round(4 + t * 12),
    audioVolume: 0.18 + t * 0.54,
    jetRadius: 0.017 + t * 0.036,
    mistSpread: 0.16 + t * 0.32,
    nozzleMode,
  };
}

/** Updates best clear time map when a faster run finishes. */
export function updateBestTime(
  currentBest: number | null | undefined,
  runSeconds: number
): { bestSeconds: number; isNewRecord: boolean } {
  const cleanRun = Math.max(0.1, runSeconds);
  if (typeof currentBest !== 'number' || !Number.isFinite(currentBest) || cleanRun < currentBest) {
    return { bestSeconds: cleanRun, isNewRecord: true };
  }
  return { bestSeconds: currentBest, isNewRecord: false };
}

/**
 * Computes star rating (1..3) based on elapsed active washing seconds (calibrated for 100% clean).
 */
export function computeStars(elapsedSeconds: number): 1 | 2 | 3 {
  if (elapsedSeconds <= 45) return 3;
  if (elapsedSeconds <= 80) return 2;
  return 1;
}

/**
 * Checks whether the player has unlocked the Detail page button in Feed mode.
 */
export function shouldShowEnterDetail(scene: SceneMode, feedTaps: number): boolean {
  return scene === 'feed' && feedTaps >= FEED_TAPS_TO_UNLOCK;
}

/**
 * Validates that a Feed interaction is a crisp single tap (rejecting drags,
 * vertical swipes, long-presses, and rapid double-trigger bounce).
 */
export function isValidFeedSingleTap(params: {
  dragDistPx: number;
  pressDurationMs: number;
  msSinceLastTap: number;
}): boolean {
  return (
    params.dragDistPx <= 14 &&
    params.pressDurationMs <= 400 &&
    params.msSinceLastTap >= 120
  );
}

/**
 * Checks whether cleanliness percentage reaches the settlement target.
 */
export function hasReachedVictory(cleanPercent: number): boolean {
  return cleanPercent >= VICTORY_CLEAN_THRESHOLD;
}

/**
 * Formats seconds as mm:ss.d (tabular-friendly).
 */
export function formatElapsedTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/**
 * Computes overall cleanliness percent (0..100) from the RGBA mask buffer
 * where R = dirt remaining (0 = clean, 255 = full mud).
 * Samples only pixels belonging to the carpet body (inside mask bounds).
 */
export function calculateCleanPercentFromDirtSum(
  dirtSum: number,
  initialDirtSum: number
): number {
  if (initialDirtSum <= 0) return 100;
  const cleanedRatio = 1 - dirtSum / initialDirtSum;
  return clamp(cleanedRatio * 100, 0, 100);
}

/**
 * Generates evenly spaced interpolation points along a drag segment in UV space
 * so fast drags never leave dry dotted gaps on the carpet.
 */
export function interpolateStrokePoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stepUv: number
): Array<{ x: number; y: number }> {
  const safeStep = Math.max(0.004, stepUv);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < safeStep * 0.5) {
    return [{ x: x1, y: y1 }];
  }
  const steps = Math.min(48, Math.ceil(dist / safeStep));
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    points.push({ x: x0 + dx * f, y: y0 + dy * f });
  }
  return points;
}

/**
 * Deterministic pseudo-random helper for repeatable procedural patterns/tests.
 */
export function hash2D(ix: number, iy: number, seed = 1337): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function pickNextCarpetPresetId(currentId: string): string {
  const idx = CARPET_PRESETS.findIndex((p) => p.id === currentId);
  const nextIdx = (idx + 1) % CARPET_PRESETS.length;
  return CARPET_PRESETS[nextIdx].id;
}
