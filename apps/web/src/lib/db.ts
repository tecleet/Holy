import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CanonMode, LangCode, ThemePreference } from '@biblevdawit/core';

export type ReaderDisplayMode = 'en' | 'am' | 'gez' | '2col' | '3col';
export type HighlightPalette = 'gold' | 'rose' | 'sky' | 'sage';

export interface LocalPrefs {
  id: 'local';
  theme: ThemePreference;
  displayMode: ReaderDisplayMode;
  parallelPair: [LangCode, LangCode];
  canonMode: CanonMode;
  rubricRed: boolean;
  geezNumerals: boolean;
  psalmLxxBadges: boolean;
  fontScale: number;
  lastRead: {
    canonId: string;
    chapter: number;
    verse: number;
  };
  audioLang: LangCode;
  audioRate: number;
  continuousPlay: boolean;
  begenaEnabled: boolean;
  begenaVolume: number;
  lastAudioSec?: number;
  updatedAt: number;
}

export interface LocalBookmark {
  id: string;
  canonId: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  lang: LangCode;
  label?: string;
  color: 'gold' | 'crimson' | 'sapphire' | 'emerald';
  createdAt: number;
  updatedAt: number;
}

export interface LocalHighlight {
  id: string;
  canonId: string;
  chapter: number;
  verse: number;
  lang: LangCode;
  palette: HighlightPalette;
  createdAt: number;
  updatedAt: number;
}

export interface LocalNote {
  id: string;
  canonId: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  title?: string;
  body: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface LocalProgress {
  canonId: string;
  lastChapter: number;
  lastVerse: number;
  audioSec?: number;
  completedChapters: number[];
  updatedAt: number;
}

export interface OfflineJsonRecord {
  path: string;
  data: unknown;
  cachedAt: number;
}

export interface OfflinePackRecord {
  packId: 'dawit' | 'liturgy' | 'full-81';
  label: string;
  itemCount: number;
  byteCount: number;
  downloadedAt: number;
}

interface BibleVdawitDB extends DBSchema {
  prefs: {
    key: 'local';
    value: LocalPrefs;
  };
  bookmarks: {
    key: string;
    value: LocalBookmark;
    indexes: { 'by-ref': [string, number] };
  };
  highlights: {
    key: string;
    value: LocalHighlight;
    indexes: { 'by-ref': [string, number] };
  };
  notes: {
    key: string;
    value: LocalNote;
    indexes: { 'by-ref': [string, number] };
  };
  progress: {
    key: string;
    value: LocalProgress;
  };
  offline_json: {
    key: string;
    value: OfflineJsonRecord;
  };
  offline_packs: {
    key: string;
    value: OfflinePackRecord;
  };
}

export const DEFAULT_PREFS: LocalPrefs = {
  id: 'local',
  theme: 'system',
  displayMode: '3col',
  parallelPair: ['gez', 'am'],
  canonMode: 'narrow-81',
  rubricRed: true,
  geezNumerals: true,
  psalmLxxBadges: true,
  fontScale: 1,
  lastRead: {
    canonId: 'PSA',
    chapter: 1,
    verse: 1
  },
  audioLang: 'am',
  audioRate: 1,
  continuousPlay: true,
  begenaEnabled: false,
  begenaVolume: 0.25,
  updatedAt: Date.now()
};

let dbPromise: Promise<IDBPDatabase<BibleVdawitDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<BibleVdawitDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BibleVdawitDB>('biblevdawit-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('prefs')) {
          db.createObjectStore('prefs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
          store.createIndex('by-ref', ['canonId', 'chapter']);
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const store = db.createObjectStore('highlights', { keyPath: 'id' });
          store.createIndex('by-ref', ['canonId', 'chapter']);
        }
        if (!db.objectStoreNames.contains('notes')) {
          const store = db.createObjectStore('notes', { keyPath: 'id' });
          store.createIndex('by-ref', ['canonId', 'chapter']);
        }
        if (!db.objectStoreNames.contains('progress')) {
          db.createObjectStore('progress', { keyPath: 'canonId' });
        }
        if (!db.objectStoreNames.contains('offline_json')) {
          db.createObjectStore('offline_json', { keyPath: 'path' });
        }
        if (!db.objectStoreNames.contains('offline_packs')) {
          db.createObjectStore('offline_packs', { keyPath: 'packId' });
        }
      }
    });
  }
  return dbPromise;
}

export async function loadLocalPrefs(): Promise<LocalPrefs> {
  try {
    const db = await getDb();
    const row = await db.get('prefs', 'local');
    return row ? { ...DEFAULT_PREFS, ...row } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveLocalPrefs(prefs: LocalPrefs): Promise<void> {
  try {
    const db = await getDb();
    await db.put('prefs', { ...prefs, id: 'local', updatedAt: Date.now() });
  } catch {
    // Storage quota or private browsing fallback
  }
}

export async function getBookmarksForChapter(canonId: string, chapter: number): Promise<LocalBookmark[]> {
  const db = await getDb();
  return db.getAllFromIndex('bookmarks', 'by-ref', [canonId, chapter]);
}

export async function getAllBookmarks(): Promise<LocalBookmark[]> {
  const db = await getDb();
  return db.getAll('bookmarks');
}

export async function putBookmark(item: LocalBookmark): Promise<void> {
  const db = await getDb();
  await db.put('bookmarks', item);
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('bookmarks', id);
}

export async function getHighlightsForChapter(canonId: string, chapter: number): Promise<LocalHighlight[]> {
  const db = await getDb();
  return db.getAllFromIndex('highlights', 'by-ref', [canonId, chapter]);
}

export async function putHighlight(item: LocalHighlight): Promise<void> {
  const db = await getDb();
  await db.put('highlights', item);
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('highlights', id);
}

export async function getNotesForChapter(canonId: string, chapter: number): Promise<LocalNote[]> {
  const db = await getDb();
  return db.getAllFromIndex('notes', 'by-ref', [canonId, chapter]);
}

export async function getAllNotes(): Promise<LocalNote[]> {
  const db = await getDb();
  return db.getAll('notes');
}

export async function putNote(item: LocalNote): Promise<void> {
  const db = await getDb();
  await db.put('notes', item);
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('notes', id);
}

export async function getProgressForBook(canonId: string): Promise<LocalProgress | undefined> {
  const db = await getDb();
  return db.get('progress', canonId);
}

export async function putProgress(item: LocalProgress): Promise<void> {
  const db = await getDb();
  await db.put('progress', item);
}

export async function getOfflineJson<T>(path: string): Promise<T | undefined> {
  try {
    const db = await getDb();
    const rec = await db.get('offline_json', path);
    return rec?.data as T | undefined;
  } catch {
    return undefined;
  }
}

export async function putOfflineJson(path: string, data: unknown): Promise<void> {
  try {
    const db = await getDb();
    await db.put('offline_json', { path, data, cachedAt: Date.now() });
  } catch {
    // Ignore IDB quota write errors during opportunistic caching
  }
}

export async function getOfflinePacks(): Promise<OfflinePackRecord[]> {
  try {
    const db = await getDb();
    return db.getAll('offline_packs');
  } catch {
    return [];
  }
}

export async function putOfflinePack(pack: OfflinePackRecord): Promise<void> {
  const db = await getDb();
  await db.put('offline_packs', pack);
}

export async function clearOfflineJsonCache(): Promise<void> {
  try {
    const db = await getDb();
    await db.clear('offline_json');
  } catch {
    // Ignore IDB clear errors
  }
}

export async function clearOfflineStorage(): Promise<void> {
  const db = await getDb();
  await db.clear('offline_json');
  await db.clear('offline_packs');
}
