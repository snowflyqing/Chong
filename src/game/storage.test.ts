import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CLOUD_SAVE_BYTES,
  createSaveAdapter,
  mergeBestTimes,
  parseSaveRecord,
  serializeSaveWithinLimit,
} from './storage';

test('serializeSaveWithinLimit enforces <= 500KB cap and strips invalid values', () => {
  const res = serializeSaveWithinLimit({
    version: 1,
    bestTimes: {
      'crimson-royal': 24.5129,
      'invalid-neg': -5,
      'invalid-nan': Number.NaN,
    },
    updatedAt: 1700000000000,
  });

  assert.equal(res.withinLimit, true);
  assert.ok(res.bytes <= MAX_CLOUD_SAVE_BYTES);
  const parsed = parseSaveRecord(res.json);
  assert.equal(parsed.bestTimes['crimson-royal'], 24.513);
  assert.equal(parsed.bestTimes['invalid-neg'], undefined);
  assert.equal(parsed.bestTimes['invalid-nan'], undefined);
});

test('serializeSaveWithinLimit trims oversized payloads to stay <= maxBytes', () => {
  const huge: Record<string, number> = {};
  for (let i = 0; i < 600; i++) {
    huge[`preset_extra_long_key_${i}`] = 10 + i * 0.1;
  }
  const res = serializeSaveWithinLimit(
    { version: 1, bestTimes: huge, updatedAt: 1700000000000 },
    2048
  );
  assert.equal(res.withinLimit, true);
  assert.ok(res.bytes <= 2048);
});

test('createSaveAdapter prefers Douyin cloud bridge when available and falls back otherwise', async () => {
  const cloudStore = new Map<string, string>();
  const cloudAdapter = createSaveAdapter({
    __DOUYIN_CLOUD_STORAGE__: {
      async getCloudData(k) {
        return cloudStore.get(k) ?? null;
      },
      async setCloudData(k, v) {
        cloudStore.set(k, v);
      },
    },
  });
  assert.equal(cloudAdapter.kind, 'douyin-cloud');

  const writeRes = await cloudAdapter.save({
    version: 1,
    bestTimes: { 'crimson-royal': 31.4 },
    updatedAt: 1700000000000,
  });
  assert.equal(writeRes.ok, true);
  assert.equal(writeRes.adapter, 'douyin-cloud');
  assert.ok(writeRes.bytes <= MAX_CLOUD_SAVE_BYTES);

  const loaded = await cloudAdapter.load();
  assert.equal(loaded.bestTimes['crimson-royal'], 31.4);

  // Without Douyin global runtime in Node (no localStorage), falls back cleanly
  const fallbackAdapter = createSaveAdapter({});
  assert.notEqual(fallbackAdapter.kind, 'douyin-cloud');
});

test('mergeBestTimes retains fastest positive record per preset', () => {
  const merged = mergeBestTimes(
    { 'crimson-royal': 28.0, 'sapphire-court': 42.5 },
    { 'crimson-royal': 33.0, 'sapphire-court': 39.2, 'emerald-oasis': 51.0 }
  );
  assert.equal(merged['crimson-royal'], 28.0);
  assert.equal(merged['sapphire-court'], 39.2);
  assert.equal(merged['emerald-oasis'], 51.0);
});
