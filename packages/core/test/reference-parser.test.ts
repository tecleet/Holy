import { describe, expect, it } from 'vitest';
import { parseSmartReference } from '../src/reference-parser.js';

describe('Smart trilingual reference parser', () => {
  it('parses English, Amharic, and Ge\'ez Bible references', () => {
    expect(parseSmartReference('Jn 3:16')).toMatchObject({
      kind: 'scripture',
      canonId: 'JHN',
      chapter: 3,
      verseStart: 16
    });
    expect(parseSmartReference('ዮሐ 3 16')).toMatchObject({
      kind: 'scripture',
      canonId: 'JHN',
      chapter: 3,
      verseStart: 16
    });
    expect(parseSmartReference('ዮሐንስ ፫፥፲፮')).toMatchObject({
      kind: 'scripture',
      canonId: 'JHN',
      chapter: 3,
      verseStart: 16
    });
    expect(parseSmartReference('ዘፍ 1')).toMatchObject({
      kind: 'scripture',
      canonId: 'GEN',
      chapter: 1
    });
  });

  it('parses Mezmure Dawit & EOTC Deuterocanonical references', () => {
    expect(parseSmartReference('Ps 23')).toMatchObject({ kind: 'scripture', canonId: 'PSA', chapter: 23 });
    expect(parseSmartReference('Dawit 91')).toMatchObject({ kind: 'scripture', canonId: 'PSA', chapter: 91 });
    expect(parseSmartReference('መዝ 50')).toMatchObject({ kind: 'scripture', canonId: 'PSA', chapter: 50 });
    expect(parseSmartReference('Ps 151')).toMatchObject({ kind: 'scripture', canonId: 'PS2', chapter: 1 });
    expect(parseSmartReference('91')).toMatchObject({ kind: 'scripture', canonId: 'PSA', chapter: 91 });
    expect(parseSmartReference('Henok 14')).toMatchObject({ kind: 'scripture', canonId: '1EN', chapter: 14 });
    expect(parseSmartReference('ሄኖክ 1')).toMatchObject({ kind: 'scripture', canonId: '1EN', chapter: 1 });
    expect(parseSmartReference('Kufale 2')).toMatchObject({ kind: 'scripture', canonId: 'JUB', chapter: 2 });
    expect(parseSmartReference('1Meq 1')).toMatchObject({ kind: 'scripture', canonId: '1MEQ', chapter: 1 });
    expect(parseSmartReference('Tob 5')).toMatchObject({ kind: 'scripture', canonId: 'TOB', chapter: 5 });
    expect(parseSmartReference('4Bar 2')).toMatchObject({ kind: 'scripture', canonId: '4BAR', chapter: 2 });
    expect(parseSmartReference('ትምህርተ ኅቡዓት 2')).toMatchObject({ kind: 'scripture', canonId: 'TEACH', chapter: 2 });
    expect(parseSmartReference('MYSHE 3')).toMatchObject({ kind: 'scripture', canonId: 'MYSHE', chapter: 3 });
  });

  it('parses liturgical shortcuts and falls back to full-text search', () => {
    expect(parseSmartReference('Weddase Tue')).toMatchObject({
      kind: 'liturgy',
      target: 'wudase',
      dayKey: 'tuesday'
    });
    expect(parseSmartReference('ውዳሴ ማክሰኞ')).toMatchObject({
      kind: 'liturgy',
      target: 'wudase',
      dayKey: 'tuesday'
    });
    expect(parseSmartReference('Senkessar Meskerem 1')).toMatchObject({
      kind: 'liturgy',
      target: 'senkessar',
      month: 1,
      day: 1
    });
    expect(parseSmartReference('Misbak')).toMatchObject({ kind: 'liturgy', target: 'misbak' });
    expect(parseSmartReference('Seatat')).toMatchObject({ kind: 'liturgy', target: 'seatat' });
    expect(parseSmartReference('shepherd of Israel')).toEqual({
      kind: 'search',
      query: 'shepherd of Israel'
    });
  });
});
