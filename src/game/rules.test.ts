import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARPET_PRESETS,
  FEED_TAPS_TO_UNLOCK,
  VICTORY_CLEAN_THRESHOLD,
  calculateCleanPercentFromDirtSum,
  computeDirtStageFromValue,
  computeFlowParams,
  computeStars,
  formatElapsedTime,
  hasReachedVictory,
  interpolateStrokePoints,
  isValidFeedSingleTap,
  pickNextCarpetPresetId,
  shouldShowEnterDetail,
  updateBestTime,
} from './rules';

test('computeFlowParams clamps input and scales radius, particles, volume monotonically', () => {
  const low = computeFlowParams(0.1);
  const mid = computeFlowParams(1.0);
  const high = computeFlowParams(2.9);

  assert.equal(low.flow, 0.4);
  assert.equal(high.flow, 1.8);
  assert.ok(low.brushRadiusUv < mid.brushRadiusUv && mid.brushRadiusUv < high.brushRadiusUv);
  assert.ok(low.particlesPerTick < mid.particlesPerTick && mid.particlesPerTick < high.particlesPerTick);
  assert.ok(low.audioVolume < mid.audioVolume && mid.audioVolume < high.audioVolume);
  assert.ok(low.jetRadius < mid.jetRadius && mid.jetRadius < high.jetRadius);
});

test('shouldShowEnterDetail unlocks only in feed mode after 3 taps', () => {
  assert.equal(FEED_TAPS_TO_UNLOCK, 3);
  assert.equal(shouldShowEnterDetail('feed', 0), false);
  assert.equal(shouldShowEnterDetail('feed', 2), false);
  assert.equal(shouldShowEnterDetail('feed', 3), true);
  assert.equal(shouldShowEnterDetail('feed', 5), true);
  assert.equal(shouldShowEnterDetail('detail', 5), false);
});

test('isValidFeedSingleTap allows quick single taps and rejects drags, long presses, and bounces', () => {
  assert.equal(isValidFeedSingleTap({ dragDistPx: 3, pressDurationMs: 120, msSinceLastTap: 250 }), true);
  assert.equal(isValidFeedSingleTap({ dragDistPx: 22, pressDurationMs: 120, msSinceLastTap: 250 }), false);
  assert.equal(isValidFeedSingleTap({ dragDistPx: 2, pressDurationMs: 520, msSinceLastTap: 250 }), false);
  assert.equal(isValidFeedSingleTap({ dragDistPx: 2, pressDurationMs: 90, msSinceLastTap: 60 }), false);
});

test('hasReachedVictory triggers strictly at 99%', () => {
  assert.equal(VICTORY_CLEAN_THRESHOLD, 99);
  assert.equal(hasReachedVictory(98.99), false);
  assert.equal(hasReachedVictory(99), true);
  assert.equal(hasReachedVictory(100), true);
});

test('computeStars assigns 3, 2, 1 stars by elapsed time', () => {
  assert.equal(computeStars(24.5), 3);
  assert.equal(computeStars(45), 3);
  assert.equal(computeStars(62), 2);
  assert.equal(computeStars(80), 2);
  assert.equal(computeStars(96), 1);
});

test('calculateCleanPercentFromDirtSum clamps cleanly between 0 and 100', () => {
  assert.equal(calculateCleanPercentFromDirtSum(1000, 1000), 0);
  assert.equal(calculateCleanPercentFromDirtSum(80, 1000), 92);
  assert.equal(calculateCleanPercentFromDirtSum(0, 1000), 100);
  assert.equal(calculateCleanPercentFromDirtSum(1200, 1000), 0);
});

test('interpolateStrokePoints fills gaps along fast drag segments', () => {
  const pts = interpolateStrokePoints(0.1, 0.2, 0.5, 0.2, 0.05);
  assert.equal(pts.length, 8);
  assert.ok(Math.abs(pts[pts.length - 1].x - 0.5) < 1e-6);
  assert.ok(Math.abs(pts[pts.length - 1].y - 0.2) < 1e-6);

  const tiny = interpolateStrokePoints(0.3, 0.3, 0.31, 0.3, 0.05);
  assert.equal(tiny.length, 1);
});

test('formatElapsedTime prints zero-padded mm:ss.d', () => {
  assert.equal(formatElapsedTime(0), '00:00.0');
  assert.equal(formatElapsedTime(12.37), '00:12.3');
  assert.equal(formatElapsedTime(75.9), '01:15.9');
});

test('computeFlowParams maps nozzle modes, stubborn piercing, and mist spread', () => {
  const low = computeFlowParams(0.4);
  const mid = computeFlowParams(1.1);
  const high = computeFlowParams(1.8);
  assert.equal(low.nozzleMode, '集中柱');
  assert.equal(mid.nozzleMode, '均衡喷');
  assert.equal(high.nozzleMode, '宽扇雾');
  assert.ok(low.stubbornPower > high.stubbornPower);
  assert.ok(low.mistSpread < high.mistSpread);
  assert.ok(mid.foamRadiusUv > mid.brushRadiusUv);
  assert.ok(high.brushStrength < 0.7);
});

test('computeDirtStageFromValue distinguishes heavy, faded, speckle, and clean stages', () => {
  assert.equal(computeDirtStageFromValue(0.95), 'heavy');
  assert.equal(computeDirtStageFromValue(0.55), 'faded');
  assert.equal(computeDirtStageFromValue(0.22), 'speckle');
  assert.equal(computeDirtStageFromValue(0.03), 'clean');
});

test('updateBestTime tracks faster runs and detects new records', () => {
  const first = updateBestTime(null, 28.4);
  assert.equal(first.bestSeconds, 28.4);
  assert.equal(first.isNewRecord, true);

  const slower = updateBestTime(first.bestSeconds, 35.0);
  assert.equal(slower.bestSeconds, 28.4);
  assert.equal(slower.isNewRecord, false);

  const faster = updateBestTime(first.bestSeconds, 21.2);
  assert.equal(faster.bestSeconds, 21.2);
  assert.equal(faster.isNewRecord, true);
});

test('pickNextCarpetPresetId cycles through all presets', () => {
  const first = CARPET_PRESETS[0].id;
  const second = pickNextCarpetPresetId(first);
  const third = pickNextCarpetPresetId(second);
  assert.notEqual(first, second);
  assert.equal(pickNextCarpetPresetId(third), first);
});
