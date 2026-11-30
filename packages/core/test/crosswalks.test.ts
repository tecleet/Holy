import { describe, expect, it } from 'vitest';
import {
  getDawitDivisionForPsalm,
  getEnochJubileesConcordance,
  getPsalmTimestampRange,
  reconcilePsalmChapter
} from '../src/crosswalks.js';

describe('Psalm & Enoch/Jubilees crosswalks', () => {
  it('reconciles canonical 1..151 Psalms to Amharic & Ge\'ez LXX numbering', () => {
    expect(reconcilePsalmChapter(9)).toMatchObject({ canonical: 9, amLocal: 9, gezLocal: 9 });
    expect(reconcilePsalmChapter(10)).toMatchObject({ canonical: 10, amLocal: 9, gezLocal: 9 });
    expect(reconcilePsalmChapter(23)).toMatchObject({ canonical: 23, amLocal: 22, gezLocal: 22 });
    expect(reconcilePsalmChapter(24)).toMatchObject({ canonical: 24, amLocal: 23, gezLocal: 22 });
    expect(reconcilePsalmChapter(114)).toMatchObject({ canonical: 114, amLocal: 113, gezLocal: 112 });
    expect(reconcilePsalmChapter(115)).toMatchObject({ canonical: 115, amLocal: 114, gezLocal: 112 });
    expect(reconcilePsalmChapter(126)).toMatchObject({ canonical: 126, amLocal: 125, gezLocal: 124 });
    expect(reconcilePsalmChapter(127)).toMatchObject({ canonical: 127, amLocal: 126, gezLocal: 124 });
    expect(reconcilePsalmChapter(150)).toMatchObject({ canonical: 150, amLocal: 150, gezLocal: 148 });
    expect(reconcilePsalmChapter(151)).toMatchObject({ canonical: 151, amLocal: 151, gezLocal: 151 });
    expect(reconcilePsalmChapter(152)).toBeNull();
  });

  it('resolves traditional 7-day Dawit reading division & timestamps', () => {
    expect(getDawitDivisionForPsalm(1)?.dayKey).toBe('monday');
    expect(getDawitDivisionForPsalm(91)?.dayKey).toBe('thursday');
    expect(getDawitDivisionForPsalm(151)?.dayKey).toBe('sunday');

    expect(
      getPsalmTimestampRange({ '23': { start: 1200, end: 1265 } }, 23)
    ).toEqual({ start: 1200, end: 1265 });
  });

  it('provides structural concordance for Enoch (42 vs 108) and Jubilees (34 vs 50)', () => {
    const enochMatch = getEnochJubileesConcordance('1EN', 14, 'am', 'en');
    expect(enochMatch).toMatchObject({
      canonId: '1EN',
      targetStart: 37,
      targetEnd: 71
    });

    const jubMatch = getEnochJubileesConcordance('JUB', 12, 'gez', 'am');
    expect(jubMatch).toMatchObject({
      canonId: 'JUB',
      targetStart: 9,
      targetEnd: 17
    });

    expect(getEnochJubileesConcordance('GEN', 1, 'en', 'am')).toBeNull();
  });
});
