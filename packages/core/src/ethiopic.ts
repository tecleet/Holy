const ETHIOPIC_PUNCTUATION_RE = /[\u1360-\u1368.,;:!?'"()\[\]{}<>«»‹›\-–—/\\|]+/g;

/**
 * Homophone normalization map for Ethiopic (Ge'ez & Amharic) search indexing & query folding.
 * Folds classical sound-equivalent Fidel families:
 * - ሀ / ሐ / ኀ -> ሀ (including 4th-order ሃ / ሓ / ኃ -> ሀ, preserving orders u/i/e/ə/o)
 * - ሠ -> ሰ (all 7 orders + ሧ -> ሷ)
 * - አ / ዐ -> አ (including 4th-order ኣ / ዓ -> አ, preserving orders u/i/e/ə/o)
 * - ጸ -> ፀ (all 7 orders, aligning ጸ/ፀ -> ፀ)
 */
const HOMOPHONE_CHAR_MAP: Record<string, string> = {
  // ሀ / ሐ / ኀ family -> ሀ family (and 4th order ha -> ሀ)
  '\u1200': '\u1200', // ሀ
  '\u1201': '\u1201', // ሁ
  '\u1202': '\u1202', // ሂ
  '\u1203': '\u1200', // ሃ -> ሀ
  '\u1204': '\u1204', // ሄ
  '\u1205': '\u1205', // ህ
  '\u1206': '\u1206', // ሆ
  '\u1210': '\u1200', // ሐ -> ሀ
  '\u1211': '\u1201', // ሑ -> ሁ
  '\u1212': '\u1202', // ሒ -> ሂ
  '\u1213': '\u1200', // ሓ -> ሀ
  '\u1214': '\u1204', // ሔ -> ሄ
  '\u1215': '\u1205', // ሕ -> ህ
  '\u1216': '\u1206', // ሖ -> ሆ
  '\u1217': '\u1288', // ሗ -> ኋ
  '\u1280': '\u1200', // ኀ -> ሀ
  '\u1281': '\u1201', // ኁ -> ሁ
  '\u1282': '\u1202', // ኂ -> ሂ
  '\u1283': '\u1200', // ኃ -> ሀ
  '\u1284': '\u1204', // ኄ -> ሄ
  '\u1285': '\u1205', // ኅ -> ህ
  '\u1286': '\u1206', // ኆ -> ሆ
  '\u1288': '\u1288', // ኋ

  // ሠ -> ሰ family
  '\u1220': '\u1230', // ሠ -> ሰ
  '\u1221': '\u1231', // ሡ -> ሱ
  '\u1222': '\u1232', // ሢ -> ሲ
  '\u1223': '\u1233', // ሣ -> ሳ
  '\u1224': '\u1234', // ሤ -> ሴ
  '\u1225': '\u1235', // ሥ -> ስ
  '\u1226': '\u1236', // ሦ -> ሶ
  '\u1227': '\u1237', // ሧ -> ሷ

  // ዐ -> አ family (and 4th order a -> አ)
  '\u12A3': '\u12A0', // ኣ -> አ
  '\u12D0': '\u12A0', // ዐ -> አ
  '\u12D1': '\u12A1', // ዑ -> ኡ
  '\u12D2': '\u12A2', // ዒ -> ኢ
  '\u12D3': '\u12A0', // ዓ -> አ
  '\u12D4': '\u12A4', // ዔ -> ኤ
  '\u12D5': '\u12A5', // ዕ -> እ
  '\u12D6': '\u12A6', // ዖ -> ኦ

  // ጸ -> ፀ family
  '\u1338': '\u1340', // ጸ -> ፀ
  '\u1339': '\u1341', // ጹ -> ፁ
  '\u133A': '\u1342', // ጺ -> ፂ
  '\u133B': '\u1343', // ጻ -> ፃ
  '\u133C': '\u1344', // ጼ -> ፄ
  '\u133D': '\u1345', // ጽ -> ፅ
  '\u133E': '\u1346', // ጾ -> ፆ
  '\u133F': '\u1347'  // ጿ -> ፇ
};

const GEEZ_ONES = ['', '፩', '፪', '፫', '፬', '፭', '፮', '፯', '፰', '፱'];
const GEEZ_TENS = ['', '፲', '፳', '፴', '፵', '፶', '፷', '፸', '፹', '፺'];

const GEEZ_DIGIT_VALUES: Record<string, number> = {
  '፩': 1, '፪': 2, '፫': 3, '፬': 4, '፭': 5, '፮': 6, '፯': 7, '፰': 8, '፱': 9,
  '፲': 10, '፳': 20, '፴': 30, '፵': 40, '፶': 50, '፷': 60, '፸': 70, '፹': 80, '፺': 90
};

export interface NormalizeEthiopicOptions {
  /** Also collapse Ethiopic 7-order vowel markers to base 6th/1st order consonant skeleton. */
  foldVowels?: boolean;
  /** Remove Ethiopic & ASCII punctuation (default: false). */
  stripPunctuation?: boolean;
}

/**
 * Normalize Ethiopic script text for search indexing and fuzzy matching.
 */
export function normalizeEthiopic(input: string, options: NormalizeEthiopicOptions = {}): string {
  const nfc = input.normalize('NFC');
  let out = '';
  for (const ch of nfc) {
    let mapped = HOMOPHONE_CHAR_MAP[ch] ?? ch;
    if (options.foldVowels) {
      const code = mapped.codePointAt(0);
      if (code !== undefined && code >= 0x1200 && code <= 0x1357) {
        const offset = code % 8;
        if (offset < 7) {
          mapped = String.fromCodePoint(code - offset);
        }
      }
    }
    out += mapped;
  }
  if (options.stripPunctuation) {
    out = out.replace(ETHIOPIC_PUNCTUATION_RE, ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function stripEthiopicPunctuation(text: string): string {
  return text.replace(ETHIOPIC_PUNCTUATION_RE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Tokenize a search query across Ethiopic and Latin scripts with homophone folding.
 */
export function tokenizeSearchQuery(query: string): string[] {
  const cleaned = stripEthiopicPunctuation(query.normalize('NFC').toLowerCase());
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map((tok) => normalizeEthiopic(tok))
    .filter((tok) => tok.length > 0);
}

/**
 * Check if a string contains Ethiopic Unicode characters (U+1200..U+137F, U+2D80..U+2DDF, U+AB00..U+AB2F).
 */
export function containsEthiopic(text: string): boolean {
  return /[\u1200-\u137F\u2D80-\u2DDF\uAB00-\uAB2F]/.test(text);
}

/**
 * Convert a positive integer (1..999,999,999) into traditional Ge'ez numerals (፩..፼).
 * Returns String(n) for non-positive or non-integer inputs.
 */
export function toGeezNumeral(n: number): string {
  if (!Number.isInteger(n) || n <= 0) return String(n);

  // Split number into base-100 pairs from least significant to most significant.
  const groups: number[] = [];
  let remaining = n;
  while (remaining > 0) {
    groups.push(remaining % 100);
    remaining = Math.floor(remaining / 100);
  }

  let result = '';
  for (let i = groups.length - 1; i >= 0; i--) {
    const val = groups[i] ?? 0;
    const isMyriadBoundary = i > 0 && i % 2 === 0;
    const isHundredBoundary = i % 2 === 1;

    if (val === 0) {
      if (isMyriadBoundary) {
        result += '፼';
      }
      continue;
    }

    const tens = Math.floor(val / 10);
    const ones = val % 10;
    const digits = `${GEEZ_TENS[tens] ?? ''}${GEEZ_ONES[ones] ?? ''}`;

    // Traditional Ethiopic rule omits leading ፩ before ፻ or ፼ (e.g. 100 = ፻, 150 = ፻፶, 10000 = ፼),
    // except when 10000 sits in a higher ፼ compound where ፩ is omitted at the start only.
    const omitOne = val === 1 && (isHundredBoundary || (isMyriadBoundary && result.length === 0));
    if (!omitOne) {
      result += digits;
    }

    if (isHundredBoundary) {
      result += '፻';
    } else if (isMyriadBoundary) {
      result += '፼';
    }
  }

  return result;
}

/**
 * Parse a Ge'ez numeral string (e.g. '፩', '፺፩', '፻፶፩', '፲፱፻፺፱', '፼') into an integer.
 * Returns null if the string is empty or contains invalid characters.
 */
export function fromGeezNumeral(input: string): number | null {
  const s = input.trim();
  if (!s) return null;

  let total = 0;
  let block = 0;
  let current = 0;

  for (const ch of s) {
    if (ch in GEEZ_DIGIT_VALUES) {
      current += GEEZ_DIGIT_VALUES[ch]!;
    } else if (ch === '፻') {
      const factor = current === 0 ? 1 : current;
      block += factor * 100;
      current = 0;
    } else if (ch === '፼') {
      const myriadVal = block + current;
      const factor = myriadVal === 0 ? 1 : myriadVal;
      total += factor * 10000;
      block = 0;
      current = 0;
    } else {
      return null;
    }
  }

  const parsed = total + block + current;
  return parsed > 0 ? parsed : null;
}
