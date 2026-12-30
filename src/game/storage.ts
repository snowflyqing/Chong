/**
 * Save-data abstraction layer for 《冲冲冲！清理大师》.
 * Uses Douyin Mini-Site cloud storage in the Douyin runtime (enforcing <= 500 KB per record)
 * and falls back seamlessly to browser localStorage during local/standalone preview.
 */

export const SAVE_STORAGE_KEY = 'chongchong_cleaner_best_times_v1';
export const MAX_CLOUD_SAVE_BYTES = 500 * 1024; // 500 KB hard ceiling per save slot

export interface SaveRecord {
  version: 1;
  bestTimes: Record<string, number>;
  updatedAt: number;
}

export interface SaveWriteResult {
  ok: boolean;
  bytes: number;
  adapter: 'douyin-cloud' | 'local-storage' | 'memory';
}

export interface SaveStorageAdapter {
  readonly kind: 'douyin-cloud' | 'local-storage' | 'memory';
  load(): Promise<SaveRecord>;
  save(record: SaveRecord): Promise<SaveWriteResult>;
}

export interface DouyinCloudKVItem {
  key: string;
  value: string;
}

export interface DouyinGlobalRuntime {
  __DOUYIN_CLOUD_STORAGE__?: {
    getCloudData?: (key: string) => Promise<string | null> | string | null;
    setCloudData?: (key: string, value: string) => Promise<void> | void;
  };
  tt?: {
    getCloudStorage?: (opts: {
      keyList: string[];
      success?: (res: { data?: DouyinCloudKVItem[]; KVDataList?: DouyinCloudKVItem[] }) => void;
      fail?: (err: unknown) => void;
    }) => void;
    setCloudStorage?: (opts: {
      KVDataList: DouyinCloudKVItem[];
      success?: () => void;
      fail?: (err: unknown) => void;
    }) => void;
    getUserCloudStorage?: (opts: {
      keyList: string[];
      success?: (res: { data?: DouyinCloudKVItem[]; KVDataList?: DouyinCloudKVItem[] }) => void;
      fail?: (err: unknown) => void;
    }) => void;
    setUserCloudStorage?: (opts: {
      KVDataList: DouyinCloudKVItem[];
      success?: () => void;
      fail?: (err: unknown) => void;
    }) => void;
  };
}

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return Buffer.byteLength(text, 'utf8');
}

export function sanitizeBestTimes(raw: unknown): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === 'string' && k.length > 0 && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      clean[k] = Math.round(v * 1000) / 1000;
    }
  }
  return clean;
}

export function mergeBestTimes(
  a: Record<string, number>,
  b: Record<string, number>
): Record<string, number> {
  const merged: Record<string, number> = { ...sanitizeBestTimes(a) };
  for (const [presetId, sec] of Object.entries(sanitizeBestTimes(b))) {
    if (merged[presetId] === undefined || sec < merged[presetId]) {
      merged[presetId] = sec;
    }
  }
  return merged;
}

export function createEmptySaveRecord(now = Date.now()): SaveRecord {
  return { version: 1, bestTimes: {}, updatedAt: now };
}

/**
 * Serializes a SaveRecord while strictly enforcing <= maxBytes (default 500 KB).
 * Drops excess entries deterministically if the serialized blob ever approaches the cap.
 */
export function serializeSaveWithinLimit(
  record: SaveRecord,
  maxBytes = MAX_CLOUD_SAVE_BYTES
): { json: string; bytes: number; withinLimit: boolean } {
  const sanitized = sanitizeBestTimes(record.bestTimes);
  const updatedAt =
    typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
      ? Math.round(record.updatedAt)
      : Date.now();

  let working: SaveRecord = {
    version: 1,
    bestTimes: sanitized,
    updatedAt,
  };
  let json = JSON.stringify(working);
  let bytes = utf8ByteLength(json);

  if (bytes > maxBytes) {
    const entries = Object.entries(sanitized);
    while (entries.length > 0 && bytes > maxBytes) {
      entries.pop();
      working = {
        version: 1,
        bestTimes: Object.fromEntries(entries),
        updatedAt,
      };
      json = JSON.stringify(working);
      bytes = utf8ByteLength(json);
    }
  }

  return { json, bytes, withinLimit: bytes <= maxBytes };
}

export function parseSaveRecord(raw: string | null | undefined): SaveRecord {
  if (!raw || typeof raw !== 'string') return createEmptySaveRecord();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return createEmptySaveRecord();
    const obj = parsed as Record<string, unknown>;
    // Support both versioned SaveRecord and legacy flat bestTimes map
    if ('bestTimes' in obj && obj.bestTimes && typeof obj.bestTimes === 'object') {
      return {
        version: 1,
        bestTimes: sanitizeBestTimes(obj.bestTimes),
        updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
      };
    }
    return {
      version: 1,
      bestTimes: sanitizeBestTimes(obj),
      updatedAt: Date.now(),
    };
  } catch {
    return createEmptySaveRecord();
  }
}

function readLocalFallback(): SaveRecord {
  try {
    if (typeof localStorage === 'undefined') return createEmptySaveRecord();
    return parseSaveRecord(localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return createEmptySaveRecord();
  }
}

function writeLocalFallback(json: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SAVE_STORAGE_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function createCloudAdapter(
  runtime: DouyinGlobalRuntime,
  key = SAVE_STORAGE_KEY
): SaveStorageAdapter | null {
  const custom = runtime.__DOUYIN_CLOUD_STORAGE__;
  if (custom?.getCloudData && custom?.setCloudData) {
    return {
      kind: 'douyin-cloud',
      async load(): Promise<SaveRecord> {
        try {
          const raw = await custom.getCloudData!(key);
          const cloudRec = parseSaveRecord(raw);
          const localRec = readLocalFallback();
          return {
            version: 1,
            bestTimes: mergeBestTimes(cloudRec.bestTimes, localRec.bestTimes),
            updatedAt: Math.max(cloudRec.updatedAt, localRec.updatedAt),
          };
        } catch {
          return readLocalFallback();
        }
      },
      async save(record: SaveRecord): Promise<SaveWriteResult> {
        const { json, bytes, withinLimit } = serializeSaveWithinLimit(record, MAX_CLOUD_SAVE_BYTES);
        if (!withinLimit) return { ok: false, bytes, adapter: 'douyin-cloud' };
        try {
          await custom.setCloudData!(key, json);
          writeLocalFallback(json);
          return { ok: true, bytes, adapter: 'douyin-cloud' };
        } catch {
          const ok = writeLocalFallback(json);
          return { ok, bytes, adapter: 'local-storage' };
        }
      },
    };
  }

  const tt = runtime.tt;
  const getFn = tt?.getCloudStorage ?? tt?.getUserCloudStorage;
  const setFn = tt?.setCloudStorage ?? tt?.setUserCloudStorage;
  if (getFn && setFn) {
    return {
      kind: 'douyin-cloud',
      load(): Promise<SaveRecord> {
        return new Promise((resolve) => {
          try {
            getFn({
              keyList: [key],
              success: (res) => {
                const list = res?.KVDataList ?? res?.data ?? [];
                const hit = list.find((item) => item.key === key);
                const cloudRec = parseSaveRecord(hit?.value);
                const localRec = readLocalFallback();
                resolve({
                  version: 1,
                  bestTimes: mergeBestTimes(cloudRec.bestTimes, localRec.bestTimes),
                  updatedAt: Math.max(cloudRec.updatedAt, localRec.updatedAt),
                });
              },
              fail: () => resolve(readLocalFallback()),
            });
          } catch {
            resolve(readLocalFallback());
          }
        });
      },
      save(record: SaveRecord): Promise<SaveWriteResult> {
        const { json, bytes, withinLimit } = serializeSaveWithinLimit(record, MAX_CLOUD_SAVE_BYTES);
        if (!withinLimit) return Promise.resolve({ ok: false, bytes, adapter: 'douyin-cloud' });
        return new Promise((resolve) => {
          try {
            setFn({
              KVDataList: [{ key, value: json }],
              success: () => {
                writeLocalFallback(json);
                resolve({ ok: true, bytes, adapter: 'douyin-cloud' });
              },
              fail: () => {
                const ok = writeLocalFallback(json);
                resolve({ ok, bytes, adapter: 'local-storage' });
              },
            });
          } catch {
            const ok = writeLocalFallback(json);
            resolve({ ok, bytes, adapter: 'local-storage' });
          }
        });
      },
    };
  }

  return null;
}

export function createSaveAdapter(
  runtime: DouyinGlobalRuntime = globalThis as unknown as DouyinGlobalRuntime
): SaveStorageAdapter {
  const cloud = createCloudAdapter(runtime);
  if (cloud) return cloud;

  if (typeof localStorage !== 'undefined') {
    return {
      kind: 'local-storage',
      async load(): Promise<SaveRecord> {
        return readLocalFallback();
      },
      async save(record: SaveRecord): Promise<SaveWriteResult> {
        const { json, bytes, withinLimit } = serializeSaveWithinLimit(record, MAX_CLOUD_SAVE_BYTES);
        if (!withinLimit) return { ok: false, bytes, adapter: 'local-storage' };
        const ok = writeLocalFallback(json);
        return { ok, bytes, adapter: 'local-storage' };
      },
    };
  }

  let memoryJson = JSON.stringify(createEmptySaveRecord());
  return {
    kind: 'memory',
    async load(): Promise<SaveRecord> {
      return parseSaveRecord(memoryJson);
    },
    async save(record: SaveRecord): Promise<SaveWriteResult> {
      const { json, bytes, withinLimit } = serializeSaveWithinLimit(record, MAX_CLOUD_SAVE_BYTES);
      if (!withinLimit) return { ok: false, bytes, adapter: 'memory' };
      memoryJson = json;
      return { ok: true, bytes, adapter: 'memory' };
    },
  };
}
