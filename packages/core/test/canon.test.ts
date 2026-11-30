import { describe, expect, it } from 'vitest';
import { EOTC_CANON_REGISTRY, filterBooksByCanon, groupBooksBySection } from '../src/canon.js';
import { FIRESTORE_LIMITS, type BookMeta } from '../src/types.js';

const MOCK_BOOKS: BookMeta[] = EOTC_CANON_REGISTRY.map((b) => ({
  canonId: b.canonId,
  order: b.order,
  section: b.section,
  titles: b.titles,
  chapters: b.chapters,
  languages: { en: true, am: true, gez: true },
  canons: b.canons,
  sourceIds: ['test']
}));

describe('EOTC canon filtering & section grouping', () => {
  it('filters Protestant-66, Narrow-81, and Broad-81 accurately', () => {
    const prot66 = filterBooksByCanon(MOCK_BOOKS, 'protestant-66');
    const narrow81 = filterBooksByCanon(MOCK_BOOKS, 'narrow-81');
    const broad81 = filterBooksByCanon(MOCK_BOOKS, 'broad-81');

    expect(prot66).toHaveLength(66);
    expect(prot66.some((b) => b.canonId === '1MEQ')).toBe(false);
    expect(narrow81.some((b) => b.canonId === '1MEQ')).toBe(true);
    expect(narrow81.some((b) => b.canonId === '1EN')).toBe(true);
    expect(narrow81.some((b) => b.canonId === 'SIN')).toBe(false);
    expect(broad81.some((b) => b.canonId === 'SIN')).toBe(true);
    expect(broad81.some((b) => b.canonId === '1CLM')).toBe(true);
    expect(broad81.some((b) => b.canonId === 'DID')).toBe(true);
    expect(broad81.some((b) => b.canonId === 'MYSHE')).toBe(true);
    expect(broad81.some((b) => b.canonId === 'TEACH')).toBe(true);
  });

  it('keeps Ezekiel (EZK) distinct from Ezra Kale (1ES) and Ezra Sutuel (2ES)', () => {
    const ids = new Set(EOTC_CANON_REGISTRY.map((b) => b.canonId));
    expect(ids.size).toBe(EOTC_CANON_REGISTRY.length);
    expect(ids.has('EZK')).toBe(true);
    expect(ids.has('1ES')).toBe(true);
    expect(ids.has('2ES')).toBe(true);
  });

  it('groups books into ordered liturgical/biblical sections', () => {
    const groups = groupBooksBySection(MOCK_BOOKS, 'narrow-81');
    expect(groups[0]?.section).toBe('pentateuch');
    expect(groups.some((g) => g.section === 'deuterocanon_ot')).toBe(true);
    expect(groups.some((g) => g.section === 'deuterocanon_nt')).toBe(false);
  });

  it('validates FIRESTORE_LIMITS against all registry IDs and 366-day liturgy bounds', () => {
    for (const book of EOTC_CANON_REGISTRY) {
      expect(FIRESTORE_LIMITS.CANON_ID_RE.test(book.canonId)).toBe(true);
    }
    expect(FIRESTORE_LIMITS.CANON_ID_RE.test('wudase-mon')).toBe(true);
    expect(FIRESTORE_LIMITS.MAX_CHAPTER).toBe(366);
    expect(FIRESTORE_LIMITS.COMPLETED_MASK_RE.test('0123456789abcdef'.repeat(8))).toBe(true);
  });
});
