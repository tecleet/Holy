import type {
  BookAudioPayload,
  ChapterPayload,
  EnochJubileesCrosswalk,
  GitsaweMonth,
  LiturgyCompanion,
  Manifest,
  MelkaaEntry,
  MelkaaIndex,
  MisbakDay,
  PsalmsCrosswalk,
  SearchManifest,
  SeatatData,
  SenkessarMonth,
  WudaseData
} from '@biblevdawit/core';
import { clearOfflineJsonCache, getOfflineJson, putOfflineJson } from './db';
import { fetchDataWithFallback, isCapacitorNative, parseJsonResponse } from './remoteData';

const CORPUS_VERSION_STORAGE_KEY = 'biblevdawit:corpusGeneratedAt';
const memoryCache = new Map<string, unknown>();
let activeCorpusVersion = '';
let manifestInitPromise: Promise<Manifest> | null = null;

function readStoredCorpusVersion(): string {
  if (activeCorpusVersion) return activeCorpusVersion;
  if (typeof window === 'undefined') return '';
  try {
    activeCorpusVersion = window.localStorage.getItem(CORPUS_VERSION_STORAGE_KEY) ?? '';
  } catch {
    activeCorpusVersion = '';
  }
  return activeCorpusVersion;
}

async function purgeStaleCachesForNewCorpus(): Promise<void> {
  await clearOfflineJsonCache();
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await Promise.all([
        caches.delete('corpus-chunks-v1'),
        caches.delete('corpus-manifest-v1'),
        caches.delete('corpus-dynamic-v2'),
        caches.delete('corpus-books-v2')
      ]);
    } catch {
      // Best-effort CacheStorage cleanup
    }
  }
}

async function fetchJson<T>(relativePath: string, persistInIdb = false): Promise<T> {
  const clean = relativePath.replace(/^\/+/, '');
  if (memoryCache.has(clean)) {
    return memoryCache.get(clean) as T;
  }

  // Ensure manifest has initialized & purged any stale pre-deploy IndexedDB/HTTP cache
  if (clean !== 'manifest.json' && typeof navigator !== 'undefined' && navigator.onLine) {
    await fetchManifest().catch(() => undefined);
  }

  const native = isCapacitorNative();
  // Try IndexedDB offline store first if offline, or for immutable chunks already cached on native
  if (!navigator.onLine || (native && clean !== 'manifest.json')) {
    const offline = await getOfflineJson<T>(clean);
    if (offline !== undefined) {
      memoryCache.set(clean, offline);
      return offline;
    }
  }

  const cacheBust = clean === 'manifest.json' ? undefined : readStoredCorpusVersion() || undefined;
  try {
    const res = await fetchDataWithFallback(clean, {
      nativeFallback: native,
      ...(clean === 'manifest.json' ? { cache: 'no-cache' as RequestCache } : {}),
      ...(cacheBust && !native ? { cacheBustVersion: cacheBust } : {})
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching /data/v1/${clean}`);
    }
    const parsed = await parseJsonResponse<T>(res, clean);
    memoryCache.set(clean, parsed);
    if (persistInIdb || native) {
      void putOfflineJson(clean, parsed);
    }
    return parsed;
  } catch (err) {
    const offline = await getOfflineJson<T>(clean);
    if (offline !== undefined) {
      memoryCache.set(clean, offline);
      return offline;
    }
    throw err;
  }
}

export async function fetchManifest(): Promise<Manifest> {
  if (memoryCache.has('manifest.json')) {
    return memoryCache.get('manifest.json') as Manifest;
  }
  if (manifestInitPromise) {
    return manifestInitPromise;
  }
  manifestInitPromise = (async () => {
    const manifest = await fetchJson<Manifest>('manifest.json', true);
    if (typeof window !== 'undefined' && manifest?.generatedAt) {
      try {
        const prev = window.localStorage.getItem(CORPUS_VERSION_STORAGE_KEY);
        activeCorpusVersion = manifest.generatedAt;
        if (prev !== manifest.generatedAt) {
          memoryCache.clear();
          memoryCache.set('manifest.json', manifest);
          await purgeStaleCachesForNewCorpus();
          void putOfflineJson('manifest.json', manifest);
          window.localStorage.setItem(CORPUS_VERSION_STORAGE_KEY, manifest.generatedAt);
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
    return manifest;
  })();
  try {
    return await manifestInitPromise;
  } finally {
    manifestInitPromise = null;
  }
}

export function fetchChapter(canonId: string, chapter: number): Promise<ChapterPayload> {
  return fetchJson<ChapterPayload>(`books/${encodeURIComponent(canonId)}/${chapter}.json`);
}

export function fetchBookAudio(canonId: string): Promise<BookAudioPayload> {
  return fetchJson<BookAudioPayload>(`audio/${encodeURIComponent(canonId)}.json`);
}

export function fetchPsalmsCrosswalk(): Promise<PsalmsCrosswalk> {
  return fetchJson<PsalmsCrosswalk>('crosswalks/psalms.json', true);
}

export function fetchEnochJubileesCrosswalk(): Promise<EnochJubileesCrosswalk> {
  return fetchJson<EnochJubileesCrosswalk>('crosswalks/enoch-jubilees.json', true);
}

export function fetchWudase(): Promise<WudaseData> {
  return fetchJson<WudaseData>('liturgy/wudase.json', true);
}

export function fetchMisbak366(): Promise<{ days: MisbakDay[] }> {
  return fetchJson<{ days: MisbakDay[] }>('liturgy/misbak-366.json', true);
}

export function fetchGitsaweMonth(month: number): Promise<GitsaweMonth> {
  return fetchJson<GitsaweMonth>(`liturgy/gitsawe/${month}.json`);
}

export function fetchSenkessarMonth(month: number): Promise<SenkessarMonth> {
  return fetchJson<SenkessarMonth>(`liturgy/senkessar/${month}.json`);
}

export function fetchSeatat(): Promise<SeatatData> {
  return fetchJson<SeatatData>('liturgy/seatat.json');
}

export function fetchMelkaaIndex(): Promise<MelkaaIndex> {
  return fetchJson<MelkaaIndex>('liturgy/melkaa/index.json');
}

export function fetchMelkaaEntry(path: string): Promise<MelkaaEntry> {
  return fetchJson<MelkaaEntry>(path.replace(/^data\/v1\//, ''));
}

export function fetchLiturgyCompanions(): Promise<{ companions: LiturgyCompanion[] }> {
  return fetchJson<{ companions: LiturgyCompanion[] }>('liturgy/companions.json', true);
}

export function fetchSearchManifest(): Promise<SearchManifest> {
  return fetchJson<SearchManifest>('search/manifest.json', true);
}
