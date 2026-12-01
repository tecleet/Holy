export type LangCode = 'en' | 'am' | 'gez';

export type CanonMode = 'narrow-81' | 'broad-81' | 'protestant-66';

export type BibleSection =
  | 'pentateuch'
  | 'historical'
  | 'wisdom'
  | 'major_prophets'
  | 'minor_prophets'
  | 'deuterocanon_ot'
  | 'gospels'
  | 'acts'
  | 'pauline'
  | 'general_epistles'
  | 'revelation'
  | 'deuterocanon_nt';

export interface TrilingualText {
  en: string;
  am: string;
  gez: string;
}

export interface LanguageCoverageMap {
  en: boolean;
  am: boolean;
  gez: boolean;
}

export type AudioTier = 'human' | 'tts' | 'none';
export type AudioFormat = 'mp3' | 'm4a' | 'aac' | 'wma';

export interface AudioLanguageAvailability {
  available?: boolean;
  tier: AudioTier;
  chapters?: number;
  provider?: string;
}

export interface BookMeta {
  canonId: string;
  order: number;
  section: BibleSection;
  titles: TrilingualText;
  chapters: number;
  chapterCountsByLang?: Partial<Record<LangCode, number>>;
  languages: LanguageCoverageMap;
  canons?: CanonMode[];
  audio?: Partial<Record<LangCode, AudioLanguageAvailability | AudioTier | boolean>>;
  divergenceNote?: string;
  sourceIds: string[];
}

export interface LiturgyCatalogEntry {
  id: string;
  title: TrilingualText;
  path: string;
  languages: LanguageCoverageMap;
  hasAudio?: boolean;
  count?: number;
  notes?: string;
}

export interface Manifest {
  version: string;
  profile: 'full-nc' | 'pd-apache-only' | string;
  generatedAt: string;
  canons: Record<CanonMode, string[]>;
  books: BookMeta[];
  liturgy: LiturgyCatalogEntry[];
}

export interface VerseRow {
  key: string;
  order: number;
  merged?: number[];
  en?: string;
  am?: string;
  gez?: string;
  translit?: string;
}

export interface ChapterPayload {
  canonId: string;
  chapter: number;
  titles?: Partial<TrilingualText>;
  verses: VerseRow[];
  divergenceNotice?: string;
}

export interface AudioTimestampSpan {
  start: number;
  end?: number;
}

export interface AudioTrack {
  lang: LangCode;
  tier: AudioTier;
  provider: string;
  title: string;
  url?: string;
  format?: AudioFormat;
  needsTranscode?: boolean;
  startSec?: number;
  endSec?: number;
  timestamps?: Record<string, AudioTimestampSpan>;
}

export interface ChapterAudioEntry {
  chapter: number;
  tracks: AudioTrack[];
}

export interface BookAudioPayload {
  canonId: string;
  chapters: ChapterAudioEntry[];
}

export interface PsalmChapterMapEntry {
  canonical: number;
  enLocal: number;
  amLocal: number;
  gezLocal: number;
  notes?: string;
}

export interface PsalmsCrosswalk {
  chapters: PsalmChapterMapEntry[];
  merges?: {
    amharic?: number[][];
    geez?: number[][];
  };
  yonatannnnTimestamps?: Record<string, AudioTimestampSpan>;
}

export interface ConcordanceRange {
  amStart: number;
  amEnd: number;
  gezStart: number;
  gezEnd: number;
  enStart: number;
  enEnd: number;
  label: string;
}

export interface BookConcordance {
  canonId: string;
  chaptersByLang: Record<LangCode, number>;
  divergenceNote: string;
  ranges: ConcordanceRange[];
}

export interface EnochJubileesCrosswalk {
  enoch: BookConcordance;
  jubilees: BookConcordance;
}

export type WudaseDayKey =
  | 'daily'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'
  | 'anqetse_birhan'
  | 'yiwedsewa_melaekt'
  | 'melka_mariam'
  | 'melka_eyesus';

export interface WudaseSection {
  id: string;
  title: Partial<TrilingualText>;
  content: Partial<TrilingualText>;
  audioUrl?: string;
  audioTier?: AudioTier;
  zemaLinks?: Array<{ label: string; url: string; format: AudioFormat; needsTranscode?: boolean }>;
}

export interface WudaseData {
  sections: Record<string, WudaseSection>;
}

export interface MisbakDay {
  ethiopianMonth: string;
  monthIndex?: number;
  ethiopianDay: number;
  hasEntry: boolean;
  lines: string[];
  am?: string;
  en?: string;
  psalmRef?: string;
  type?: string;
  audioUrl?: string;
  audioFormat?: AudioFormat;
  needsTranscode?: boolean;
}

export interface GitsaweDay {
  ethiopianMonth: string;
  monthIndex: number;
  ethiopianDay: number;
  commemoration?: string;
  readings?: Record<string, string>;
  am?: string;
  en?: string;
  gez?: string;
  audioUrl?: string;
  audioFormat?: AudioFormat;
}

export interface GitsaweMonth {
  monthIndex: number;
  ethiopianMonth: string;
  days: GitsaweDay[];
}

export interface SenkessarDay {
  ethiopianMonth: string;
  monthIndex: number;
  ethiopianDay: number;
  saints?: string[];
  am?: string;
  gez?: string;
  en?: string;
}

export interface SenkessarMonth {
  monthIndex: number;
  ethiopianMonth: string;
  days: SenkessarDay[];
}

export interface SeatatData {
  hours: Array<{
    id: string;
    title: Partial<TrilingualText>;
    am?: string;
    gez?: string;
    audioLinks?: Array<{ label: string; url: string; format: AudioFormat; needsTranscode?: boolean }>;
  }>;
}

export interface MelkaaIndexEntry {
  id: string;
  title: Partial<TrilingualText>;
  path: string;
}

export interface MelkaaIndex {
  entries: MelkaaIndexEntry[];
}

export interface MelkaaEntry {
  id: string;
  title: Partial<TrilingualText>;
  gez?: string;
  am?: string;
  stanzas?: Array<{ order: number; gez?: string; am?: string }>;
}

export interface LiturgyCompanion {
  id: string;
  title: TrilingualText;
  description: string;
  pdfs: Array<{ label: string; url: string }>;
  audio: Array<{ label: string; url: string; format: AudioFormat; needsTranscode?: boolean }>;
}

export interface SearchManifest {
  version: string;
  langs: LangCode[];
  shards: Array<{
    id: string;
    lang: LangCode;
    path: string;
    docCount: number;
  }>;
}

export interface SearchEntry {
  canonId: string;
  chapter: number;
  verseKey: string;
  text: string;
  normalized: string;
}

export interface SearchShard {
  id: string;
  lang: LangCode;
  entries: SearchEntry[];
}

export interface SearchHit {
  canonId: string;
  chapter: number;
  verseKey: string;
  lang: LangCode;
  snippet: string;
  score: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserPrefs {
  uid: string;
  displayName?: string;
  preferredLangs: LangCode[];
  canonMode: CanonMode;
  theme: ThemePreference;
  fontScale: number;
  rubricRed: boolean;
  lastRead?: {
    canonId: string;
    chapter: number;
    verse: number;
  };
  updatedAt: unknown;
}

export interface BookmarkItem {
  id?: string;
  uid: string;
  canonId: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  lang: LangCode;
  label?: string;
  color?: 'gold' | 'crimson' | 'sapphire' | 'emerald';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface NoteItem {
  id?: string;
  uid: string;
  canonId: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  title?: string;
  body: string;
  tags?: string[];
  createdAt: unknown;
  updatedAt: unknown;
}

export interface HighlightItem {
  id?: string;
  uid: string;
  canonId: string;
  chapter: number;
  verse: number;
  lang: LangCode;
  palette: 'gold' | 'rose' | 'sky' | 'sage';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Playlist {
  id?: string;
  uid: string;
  name: string;
  itemCount: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PlaylistItem {
  id?: string;
  uid: string;
  canonId: string;
  chapter: number;
  lang: LangCode;
  order: number;
  createdAt: unknown;
}

export interface BookProgress {
  uid: string;
  canonId: string;
  lastChapter: number;
  lastVerse: number;
  audioSec?: number;
  completedMask?: string;
  updatedAt: unknown;
}

/**
 * Shared validation bounds aligned strictly with firestore.rules.
 */
export const FIRESTORE_LIMITS = {
  CANON_ID_RE: /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/,
  CANON_ID_MIN: 2,
  CANON_ID_MAX: 32,
  MAX_CHAPTER: 366,
  MAX_VERSE: 300,
  COMPLETED_MASK_RE: /^[0-9a-f]{1,128}$/,
  COMPLETED_MASK_MAX_HEX: 128,
  MAX_DISPLAY_NAME: 60,
  MAX_NOTE_TITLE: 120,
  MAX_NOTE_BODY: 8000,
  MAX_TAGS: 5,
  MAX_TAG_LEN: 24,
  MAX_BOOKMARK_LABEL: 120,
  MAX_PLAYLIST_NAME: 80,
  MAX_PLAYLIST_ITEMS: 200,
  MAX_AUDIO_SEC: 86400,
  MIN_FONT_SCALE: 0.75,
  MAX_FONT_SCALE: 2.5
} as const;
