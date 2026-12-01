import type { Manifest, MelkaaIndex, SearchManifest } from '@biblevdawit/core';
import { getTodayWorshipSummary } from '@biblevdawit/core';
import { clearOfflineStorage, putOfflineJson, putOfflinePack, type OfflinePackRecord } from './db';
import { fetchDataWithFallback, parseJsonResponse, parseJsonResponseWithBytes } from './remoteData';

export type PackId = 'dawit' | 'liturgy' | 'full-81';

export interface PackProgress {
  packId: PackId;
  completed: number;
  total: number;
  bytes: number;
}

const AUDIO_CACHE_NAME = 'audio-offline-v1';

async function fetchAndStoreJsonPaths(
  paths: string[],
  packId: PackId,
  onProgress: (p: PackProgress) => void,
  cacheBustVersion?: string,
  signal?: AbortSignal
): Promise<{ itemCount: number; byteCount: number }> {
  let completed = 0;
  let byteCount = 0;
  const total = paths.length;
  const CONCURRENCY = 10;
  onProgress({ packId, completed: 0, total, bytes: 0 });

  let cursor = 0;
  async function worker() {
    while (cursor < paths.length) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const idx = cursor++;
      const rel = paths[idx];
      if (!rel) continue;
      const res = await fetchDataWithFallback(rel, {
        signal,
        cache: 'no-cache',
        ...(cacheBustVersion ? { cacheBustVersion } : {})
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading ${rel}`);
      }
      const { data: parsed, byteCount: itemBytes } = await parseJsonResponseWithBytes<unknown>(
        res,
        rel
      );
      byteCount += itemBytes;
      await putOfflineJson(rel, parsed);
      completed++;
      onProgress({ packId, completed, total, bytes: byteCount });
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, paths.length)) }, () =>
    worker()
  );
  await Promise.all(workers);
  return { itemCount: completed, byteCount };
}

export async function downloadOfflinePack(
  packId: PackId,
  manifest: Manifest,
  onProgress: (p: PackProgress) => void,
  signal?: AbortSignal
): Promise<OfflinePackRecord> {
  const paths: string[] = ['manifest.json'];
  let label = '';
  const versionStamp = manifest.generatedAt || undefined;

  if (packId === 'dawit') {
    label = 'Mezmure Dawit (Psalms 1–151 + Crosswalk)';
    paths.push('crosswalks/psalms.json', 'audio/PSA.json', 'audio/PS2.json', 'books/PS2/1.json');
    for (let ch = 1; ch <= 150; ch++) {
      paths.push(`books/PSA/${ch}.json`);
    }
  } else if (packId === 'liturgy') {
    label = 'Daily Prayers, Weddase, Misbak, Seatat & Current Month';
    const today = getTodayWorshipSummary();
    paths.push(
      'liturgy/wudase.json',
      'liturgy/misbak-366.json',
      'liturgy/seatat.json',
      'liturgy/companions.json',
      'liturgy/melkaa/index.json',
      `liturgy/gitsawe/${today.liturgyMonth}.json`,
      `liturgy/senkessar/${today.liturgyMonth}.json`
    );
    try {
      const idxRes = await fetchDataWithFallback('liturgy/melkaa/index.json', {
        signal,
        cache: 'no-cache',
        ...(versionStamp ? { cacheBustVersion: versionStamp } : {})
      });
      if (idxRes.ok) {
        const idx = await parseJsonResponse<MelkaaIndex>(idxRes, 'liturgy/melkaa/index.json');
        for (const entry of idx.entries) {
          paths.push(entry.path);
        }
      }
    } catch {
      // Best-effort melkaa prefetch
    }
  } else {
    label = 'Full 81+ Book Trilingual Scripture & Search Index';
    paths.push('crosswalks/psalms.json', 'crosswalks/enoch-jubilees.json');
    for (const book of manifest.books) {
      paths.push(`audio/${book.canonId}.json`);
      for (let ch = 1; ch <= book.chapters; ch++) {
        paths.push(`books/${book.canonId}/${ch}.json`);
      }
    }
    try {
      const sRes = await fetchDataWithFallback('search/manifest.json', {
        signal,
        cache: 'no-cache',
        ...(versionStamp ? { cacheBustVersion: versionStamp } : {})
      });
      if (sRes.ok) {
        const sm = await parseJsonResponse<SearchManifest>(sRes, 'search/manifest.json');
        paths.push('search/manifest.json');
        for (const shard of sm.shards) {
          paths.push(shard.path);
        }
      }
    } catch {
      // Optional search shard prefetch
    }
  }

  const deduped = Array.from(new Set(paths));
  const stats = await fetchAndStoreJsonPaths(deduped, packId, onProgress, versionStamp, signal);

  // Cache local begena ambient track via CacheStorage after JSON packs finish cleanly
  if (packId === 'liturgy' && 'caches' in window) {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const audioRes = await fetchDataWithFallback('audio/begena.mp3', {
        signal,
        cache: 'no-cache'
      });
      if (audioRes.ok && audioRes.status === 200 && audioRes.type !== 'opaque') {
        await cache.put('/audio/begena.mp3', audioRes);
      }
    } catch {
      // Optional offline audio cache
    }
  }
  const record: OfflinePackRecord = {
    packId,
    label,
    itemCount: stats.itemCount,
    byteCount: stats.byteCount,
    downloadedAt: Date.now()
  };
  await putOfflinePack(record);
  return record;
}

export async function cacheAudioUrlOffline(url: string): Promise<boolean> {
  if (!('caches' in window)) return false;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok || res.status !== 200 || res.type === 'opaque') {
      return false;
    }
    const cache = await caches.open(AUDIO_CACHE_NAME);
    await cache.put(url, res);
    return true;
  } catch {
    return false;
  }
}

export async function isAudioUrlCached(url: string): Promise<boolean> {
  if (!('caches' in window)) return false;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(url);
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function clearAllOfflinePacks(): Promise<void> {
  await clearOfflineStorage();
  if ('caches' in window) {
    await caches.delete(AUDIO_CACHE_NAME);
  }
}

export async function getStorageUsageSummary(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  if (!navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0
    };
  } catch {
    return null;
  }
}
