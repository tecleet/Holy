import type { BookConcordance, EnochJubileesCrosswalk, LangCode, PsalmChapterMapEntry, PsalmsCrosswalk, AudioTimestampSpan } from './types.js';

export interface DawitDivision {
  dayKey: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  titleEn: string;
  titleAm: string;
  start: number;
  end: number;
}

export const DAWIT_SEVEN_DAY_DIVISIONS: readonly DawitDivision[] = [
  { dayKey: 'monday', titleEn: 'Monday (Zesenuy)', titleAm: 'ሰኞ (ዘሠኑይ)', start: 1, end: 30 },
  { dayKey: 'tuesday', titleEn: 'Tuesday (Zeselus)', titleAm: 'ማክሰኞ (ዘሠሉስ)', start: 31, end: 60 },
  { dayKey: 'wednesday', titleEn: 'Wednesday (Zerebu)', titleAm: 'ረቡዕ (ዘረቡዕ)', start: 61, end: 80 },
  { dayKey: 'thursday', titleEn: 'Thursday (Zehamus)', titleAm: 'ሐሙስ (ዘሐሙስ)', start: 81, end: 105 },
  { dayKey: 'friday', titleEn: 'Friday (Zearb)', titleAm: 'ዓርብ (ዘዓርብ)', start: 106, end: 120 },
  { dayKey: 'saturday', titleEn: 'Saturday (Zeqedamit)', titleAm: 'ቅዳሜ (ዘቀዳሚት)', start: 121, end: 135 },
  { dayKey: 'sunday', titleEn: 'Sunday (Zesenbet)', titleAm: 'እሑድ (ዘሰንበት)', start: 136, end: 151 }
] as const;

/**
 * Deterministic Canonical (1..151) -> Amharic & Ge'ez/LXX Dawit numbering crosswalk
 * matching Keflemariam/mezmure-dawit CHAPTER_RECONCILIATION_TABLE.md plus Psalm 151.
 */
export function buildPsalmReconciliationTable(): PsalmChapterMapEntry[] {
  const rows: PsalmChapterMapEntry[] = [];
  for (let c = 1; c <= 151; c++) {
    let amLocal: number;
    let gezLocal: number;
    let notes: string | undefined;

    if (c <= 8) {
      amLocal = c;
      gezLocal = c;
    } else if (c === 9) {
      amLocal = 9;
      gezLocal = 9;
      notes = 'AM & GEZ merge canonical 9–10 into 9';
    } else if (c === 10) {
      amLocal = 9;
      gezLocal = 9;
      notes = 'Merged with canonical 9 in AM & GEZ';
    } else if (c <= 22) {
      amLocal = c - 1;
      gezLocal = c - 1;
    } else if (c === 23) {
      amLocal = 22;
      gezLocal = 22;
      notes = 'GEZ merges canonical 23–24 into 22';
    } else if (c === 24) {
      amLocal = 23;
      gezLocal = 22;
      notes = 'Merged with canonical 23 in GEZ';
    } else if (c <= 113) {
      amLocal = c - 1;
      gezLocal = c - 2;
    } else if (c === 114) {
      amLocal = 113;
      gezLocal = 112;
      notes = 'GEZ merges canonical 114–115 into 112';
    } else if (c === 115) {
      amLocal = 114;
      gezLocal = 112;
      notes = 'Merged with canonical 114 in GEZ';
    } else if (c === 116) {
      amLocal = 115;
      gezLocal = 113;
      notes = 'LXX/Ge\'ez tradition splits canonical 116 (v1–9 / v10–19)';
    } else if (c <= 125) {
      amLocal = c - 1;
      gezLocal = c - 2;
    } else if (c === 126) {
      amLocal = 125;
      gezLocal = 124;
      notes = 'GEZ merges canonical 126–127 into 124';
    } else if (c === 127) {
      amLocal = 126;
      gezLocal = 124;
      notes = 'Merged with canonical 126 in GEZ';
    } else if (c <= 146) {
      amLocal = c - 1;
      gezLocal = c - 2;
    } else if (c === 147) {
      amLocal = 146;
      gezLocal = 144;
      notes = 'Canonical 147 corresponds to split chapters 146–147 (AM) / 144–145 (GEZ)';
    } else if (c <= 150) {
      amLocal = c;
      gezLocal = c - 2;
    } else {
      amLocal = 151;
      gezLocal = 151;
      notes = 'Psalm 151 (outside 150-psalm numbering)';
    }

    rows.push({
      canonical: c,
      enLocal: c,
      amLocal,
      gezLocal,
      ...(notes ? { notes } : {})
    });
  }
  return rows;
}

const DEFAULT_PSALM_TABLE = buildPsalmReconciliationTable();

export function reconcilePsalmChapter(
  canonicalChapter: number,
  crosswalk?: PsalmsCrosswalk
): PsalmChapterMapEntry | null {
  if (!Number.isInteger(canonicalChapter) || canonicalChapter < 1 || canonicalChapter > 151) {
    return null;
  }
  if (crosswalk?.chapters?.length) {
    const found = crosswalk.chapters.find((entry) => entry.canonical === canonicalChapter);
    if (found) return found;
  }
  return DEFAULT_PSALM_TABLE[canonicalChapter - 1] ?? null;
}

export function getDawitDivisionForPsalm(canonicalChapter: number): DawitDivision | null {
  return (
    DAWIT_SEVEN_DAY_DIVISIONS.find(
      (div) => canonicalChapter >= div.start && canonicalChapter <= div.end
    ) ?? null
  );
}

export function getPsalmTimestampRange(
  timestamps: Record<string, AudioTimestampSpan> | undefined,
  canonicalChapter: number
): AudioTimestampSpan | null {
  if (!timestamps) return null;
  return timestamps[String(canonicalChapter)] ?? null;
}

export const DEFAULT_ENOCH_CONCORDANCE: BookConcordance = {
  canonId: '1EN',
  chaptersByLang: { en: 108, am: 42, gez: 108 },
  divergenceNote:
    'Amharic 1 Enoch uses 42 traditional Ethiopian chapters, while Ge\'ez & R.H. Charles English use 108 chapters. Align at section level rather than 1:1 chapter numbers.',
  ranges: [
    { amStart: 1, amEnd: 10, gezStart: 1, gezEnd: 36, enStart: 1, enEnd: 36, label: 'Book of the Watchers' },
    { amStart: 11, amEnd: 20, gezStart: 37, gezEnd: 71, enStart: 37, enEnd: 71, label: 'Book of Parables' },
    { amStart: 21, amEnd: 25, gezStart: 72, gezEnd: 82, enStart: 72, enEnd: 82, label: 'Astronomical Book' },
    { amStart: 26, amEnd: 31, gezStart: 83, gezEnd: 90, enStart: 83, enEnd: 90, label: 'Book of Dream Visions' },
    { amStart: 32, amEnd: 42, gezStart: 91, gezEnd: 108, enStart: 91, enEnd: 108, label: 'Epistle of Enoch' }
  ]
};

export const DEFAULT_JUBILEES_CONCORDANCE: BookConcordance = {
  canonId: 'JUB',
  chaptersByLang: { en: 50, am: 34, gez: 50 },
  divergenceNote:
    'Amharic Kufale uses 34 Ethiopian chapters, while Ge\'ez & English use 50 chapters.',
  ranges: [
    { amStart: 1, amEnd: 8, gezStart: 1, gezEnd: 10, enStart: 1, enEnd: 10, label: 'Creation through Noah' },
    { amStart: 9, amEnd: 17, gezStart: 11, gezEnd: 23, enStart: 11, enEnd: 23, label: 'Abraham' },
    { amStart: 18, amEnd: 26, gezStart: 24, gezEnd: 38, enStart: 24, enEnd: 38, label: 'Isaac & Jacob' },
    { amStart: 27, amEnd: 34, gezStart: 39, gezEnd: 50, enStart: 39, enEnd: 50, label: 'Joseph & Sinai Covenant' }
  ]
};

export interface StructuralConcordanceMatch {
  canonId: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  sourceChapter: number;
  targetStart: number;
  targetEnd: number;
  sectionLabel: string;
  divergenceNote: string;
}

export function getEnochJubileesConcordance(
  canonId: string,
  chapter: number,
  sourceLang: LangCode,
  targetLang: LangCode,
  crosswalk?: EnochJubileesCrosswalk
): StructuralConcordanceMatch | null {
  const upper = canonId.toUpperCase();
  let concordance: BookConcordance | undefined;
  if (upper === '1EN') concordance = crosswalk?.enoch ?? DEFAULT_ENOCH_CONCORDANCE;
  else if (upper === 'JUB') concordance = crosswalk?.jubilees ?? DEFAULT_JUBILEES_CONCORDANCE;
  if (!concordance) return null;

  const startKey = sourceLang === 'am' ? 'amStart' : sourceLang === 'gez' ? 'gezStart' : 'enStart';
  const endKey = sourceLang === 'am' ? 'amEnd' : sourceLang === 'gez' ? 'gezEnd' : 'enEnd';
  const tgtStartKey = targetLang === 'am' ? 'amStart' : targetLang === 'gez' ? 'gezStart' : 'enStart';
  const tgtEndKey = targetLang === 'am' ? 'amEnd' : targetLang === 'gez' ? 'gezEnd' : 'enEnd';

  const matched =
    concordance.ranges.find((r) => chapter >= r[startKey] && chapter <= r[endKey]) ??
    concordance.ranges[0];

  if (!matched) return null;

  return {
    canonId: upper,
    sourceLang,
    targetLang,
    sourceChapter: chapter,
    targetStart: matched[tgtStartKey],
    targetEnd: matched[tgtEndKey],
    sectionLabel: matched.label,
    divergenceNote: concordance.divergenceNote
  };
}
