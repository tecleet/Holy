import { ETHIOPIAN_MONTHS } from './calendar.js';
import { EOTC_CANON_REGISTRY, type CanonicalBookDescriptor } from './canon.js';
import { fromGeezNumeral, normalizeEthiopic } from './ethiopic.js';
import type { WudaseDayKey } from './types.js';

export type LiturgyTargetKind =
  | 'wudase'
  | 'daily_prayer'
  | 'anqetse_birhan'
  | 'yiwedsewa_melaekt'
  | 'senkessar'
  | 'gitsawe'
  | 'misbak'
  | 'seatat'
  | 'melkaa'
  | 'qiddase';

export type ParsedReference =
  | {
      kind: 'scripture';
      canonId: string;
      chapter: number;
      verseStart?: number;
      verseEnd?: number;
      confidence: number;
    }
  | {
      kind: 'liturgy';
      target: LiturgyTargetKind;
      dayKey?: WudaseDayKey;
      month?: number;
      day?: number;
      confidence: number;
    }
  | {
      kind: 'search';
      query: string;
    };

interface BookAliasEntry {
  book: CanonicalBookDescriptor;
  normalizedAlias: string;
}

const BOOK_ALIASES: BookAliasEntry[] = (() => {
  const entries: BookAliasEntry[] = [];
  for (const book of EOTC_CANON_REGISTRY) {
    const rawAliases = [
      book.canonId,
      book.titles.en,
      book.titles.am,
      book.titles.gez,
      ...book.aliases
    ];
    const seen = new Set<string>();
    for (const raw of rawAliases) {
      const norm = normalizeForMatch(raw);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        entries.push({ book, normalizedAlias: norm });
      }
    }
  }
  // Longest aliases match first so "1 meqabyan" beats "meq" or "1".
  entries.sort((a, b) => b.normalizedAlias.length - a.normalizedAlias.length);
  return entries;
})();

const LITURGY_PATTERNS: Array<{
  target: LiturgyTargetKind;
  keywords: string[];
}> = [
  { target: 'wudase', keywords: ['weddase', 'wudase', 'widase', 'praises of mary', 'ውዳሴ', 'ውዳሴ ማርያም'] },
  { target: 'anqetse_birhan', keywords: ['anqetse', 'anqetse berhan', 'gate of light', 'አንቀጸ ብርሃን', 'አንቀፀ ብርሃን'] },
  { target: 'yiwedsewa_melaekt', keywords: ['yiwedsewa', 'melaekt', 'ይዌድስዋ', 'ይዌድስዋ መላእክት'] },
  { target: 'daily_prayer', keywords: ['daily prayer', 'ዘዘወትር', 'የዘወትር', 'የዘወትር ጸሎት', 'ጸሎት ዘዘወትር'] },
  { target: 'senkessar', keywords: ['senkessar', 'synaxarium', 'sinksar', 'ስንክሳር'] },
  { target: 'gitsawe', keywords: ['gitsawe', 'lectionary', 'ግጻዌ', 'ግፃዌ'] },
  { target: 'misbak', keywords: ['misbak', 'ምስባክ'] },
  { target: 'seatat', keywords: ['seatat', 'horologium', 'hours', 'ሰዓታት', 'መጽሐፈ ሰዓታት'] },
  { target: 'melkaa', keywords: ['melka', 'melkaa', "melka'a", 'መልክአ', 'መልክዐ'] },
  { target: 'qiddase', keywords: ['qiddase', 'kidase', 'liturgy', 'anaphora', 'ቅዳሴ'] }
];

const WEEKDAY_ALIASES: Array<{ dayKey: Exclude<WudaseDayKey, 'daily' | 'anqetse_birhan' | 'yiwedsewa_melaekt' | 'melka_mariam' | 'melka_eyesus'>; terms: string[] }> = [
  { dayKey: 'monday', terms: ['mon', 'monday', 'ሰኞ', 'ሠኑይ', 'ዘሠኑይ'] },
  { dayKey: 'tuesday', terms: ['tue', 'tues', 'tuesday', 'ማክሰኞ', 'ሠሉስ', 'ዘሠሉስ', 'ዘሰሉስ'] },
  { dayKey: 'wednesday', terms: ['wed', 'wednesday', 'ረቡዕ', 'ዘረቡዕ'] },
  { dayKey: 'thursday', terms: ['thu', 'thur', 'thurs', 'thursday', 'ሐሙስ', 'ዘሐሙስ'] },
  { dayKey: 'friday', terms: ['fri', 'friday', 'ዓርብ', 'አርብ', 'ዘዓርብ', 'ዘአርብ'] },
  { dayKey: 'saturday', terms: ['sat', 'saturday', 'ቅዳሜ', 'ቀዳሚት', 'ዘቀዳሚት'] },
  { dayKey: 'sunday', terms: ['sun', 'sunday', 'እሑድ', 'እሁድ', 'ሰንበት', 'ዘሰንበት'] }
];

function normalizeForMatch(raw: string): string {
  return normalizeEthiopic(raw.normalize('NFC').toLowerCase())
    .replace(/[()[\]{}.,'"·፡፤፥፧።]+/g, ' ')
    .replace(/(?:^|\s)ቍ(?:\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumberToken(token: string): number | null {
  if (/^\d+$/.test(token)) {
    const val = Number.parseInt(token, 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  return fromGeezNumeral(token);
}

function tryParseLiturgy(norm: string): ParsedReference | null {
  for (const pattern of LITURGY_PATTERNS) {
    const matched = pattern.keywords.some((kw) => {
      const nkw = normalizeForMatch(kw);
      return norm === nkw || norm.startsWith(`${nkw} `) || norm.includes(` ${nkw}`);
    });
    if (!matched) continue;

    let dayKey: WudaseDayKey | undefined;
    if (pattern.target === 'wudase') {
      for (const wd of WEEKDAY_ALIASES) {
        if (wd.terms.some((t) => norm.split(' ').includes(normalizeForMatch(t)))) {
          dayKey = wd.dayKey;
          break;
        }
      }
    }

    let month: number | undefined;
    let day: number | undefined;
    if (pattern.target === 'senkessar' || pattern.target === 'gitsawe' || pattern.target === 'misbak') {
      const tokens = norm.split(' ');
      for (const m of ETHIOPIAN_MONTHS) {
        const mNames = [m.en, m.am, m.gez].map(normalizeForMatch);
        if (tokens.some((tok) => mNames.includes(tok))) {
          month = m.index;
          break;
        }
      }
      for (let i = tokens.length - 1; i >= 0; i--) {
        const parsed = parseNumberToken(tokens[i]!);
        if (parsed !== null && parsed >= 1 && parsed <= 30) {
          day = parsed;
          break;
        }
      }
    }

    return {
      kind: 'liturgy',
      target: pattern.target,
      ...(dayKey ? { dayKey } : {}),
      ...(month !== undefined ? { month } : {}),
      ...(day !== undefined ? { day } : {}),
      confidence: 0.95
    };
  }
  return null;
}

/**
 * Parse fast user jump queries across English, Amharic, Ge'ez, and transliterations.
 * Examples: "Jn 3:16", "ዮሐ 3 16", "ዮሐንስ ፫፥፲፮", "Dawit 91", "መዝ 50", "Henok 14", "1Meq 1", "Weddase Tue".
 */
export function parseSmartReference(rawInput: string): ParsedReference {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'search', query: '' };
  }

  const norm = normalizeForMatch(trimmed);

  // 1. Check liturgy jumps first so "Weddase Tue" or "Senkessar Meskerem 1" resolve directly.
  const liturgyHit = tryParseLiturgy(norm);
  if (liturgyHit) {
    return liturgyHit;
  }

  // 2. Separate trailing numeric reference (e.g. "3:16", "3 16", "፫፥፲፮", "91", "1:1-5") from book prefix.
  const refMatch = norm.match(
    /^(.*?)\s+([\d፩-፼]+)(?:\s*[:፥.\s]\s*([\d፩-፼]+)(?:\s*[-–]\s*([\d፩-፼]+))?)?$/
  );

  let bookPart = norm;
  let chapter = 1;
  let verseStart: number | undefined;
  let verseEnd: number | undefined;
  let hasExplicitChapter = false;

  if (refMatch && refMatch[1]) {
    const chVal = parseNumberToken(refMatch[2]!);
    if (chVal !== null) {
      bookPart = refMatch[1].trim();
      chapter = chVal;
      hasExplicitChapter = true;

      if (refMatch[3]) {
        const vs = parseNumberToken(refMatch[3]);
        if (vs !== null) verseStart = vs;
      }
      if (refMatch[4]) {
        const ve = parseNumberToken(refMatch[4]);
        if (ve !== null) verseEnd = ve;
      }
    }
  }

  // Handle compact prefix like "1Meq 1" vs "1meq" or "ps151".
  const bookPartCompact = bookPart.replace(/\s+/g, '');
  let bestMatch: { book: CanonicalBookDescriptor; confidence: number } | null = null;

  for (const entry of BOOK_ALIASES) {
    const aliasCompact = entry.normalizedAlias.replace(/\s+/g, '');
    if (bookPart === entry.normalizedAlias || bookPartCompact === aliasCompact) {
      bestMatch = { book: entry.book, confidence: 1.0 };
      break;
    }
    if (
      !bestMatch &&
      entry.normalizedAlias.length >= 2 &&
      (entry.normalizedAlias.startsWith(bookPart) || aliasCompact.startsWith(bookPartCompact))
    ) {
      bestMatch = { book: entry.book, confidence: 0.85 };
    }
  }

  if (bestMatch) {
    // Special case: "Ps 151" or "Dawit 151" routes directly to Psalm 151 (PS2 ch 1).
    if (bestMatch.book.canonId === 'PSA' && chapter === 151) {
      return {
        kind: 'scripture',
        canonId: 'PS2',
        chapter: 1,
        ...(verseStart !== undefined ? { verseStart } : {}),
        ...(verseEnd !== undefined ? { verseEnd } : {}),
        confidence: bestMatch.confidence
      };
    }

    const clampedChapter = Math.min(Math.max(chapter, 1), bestMatch.book.chapters);
    return {
      kind: 'scripture',
      canonId: bestMatch.book.canonId,
      chapter: hasExplicitChapter ? clampedChapter : 1,
      ...(verseStart !== undefined ? { verseStart } : {}),
      ...(verseEnd !== undefined ? { verseEnd } : {}),
      confidence: bestMatch.confidence
    };
  }

  // Bare number in command jump defaults to Mezmure Dawit if <= 151.
  if (!hasExplicitChapter) {
    const bareNum = parseNumberToken(norm);
    if (bareNum !== null && bareNum >= 1 && bareNum <= 151) {
      if (bareNum === 151) {
        return { kind: 'scripture', canonId: 'PS2', chapter: 1, confidence: 0.7 };
      }
      return { kind: 'scripture', canonId: 'PSA', chapter: bareNum, confidence: 0.7 };
    }
  }

  return { kind: 'search', query: trimmed };
}
