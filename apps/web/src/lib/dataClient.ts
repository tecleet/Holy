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
import { getOfflineJson, putOfflineJson } from './db';
import { fetchDataWithFallback, isCapacitorNative, parseJsonResponse } from './remoteData';

const memoryCache = new Map<string, unknown>();

async function fetchJson<T>(relativePath: string, persistInIdb = false): Promise<T> {
  const clean = relativePath.replace(/^\/+/, '');
  if (memoryCache.has(clean)) {
    return memoryCache.get(clean) as T;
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

  try {
    const res = await fetchDataWithFallback(clean, { nativeFallback: native });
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

export function fetchManifest(): Promise<Manifest> {
  return fetchJson<Manifest>('manifest.json', true);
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
