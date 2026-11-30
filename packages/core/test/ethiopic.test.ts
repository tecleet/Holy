import { describe, expect, it } from 'vitest';
import {
  containsEthiopic,
  fromGeezNumeral,
  normalizeEthiopic,
  toGeezNumeral,
  tokenizeSearchQuery
} from '../src/ethiopic.js';

describe('Ethiopic normalization & numerals', () => {
  it('folds homophone Fidel families (ሀ/ሐ/ኀ, ሠ/ሰ, አ/ዐ, ጸ/ፀ)', () => {
    expect(normalizeEthiopic('ሐመልማል')).toBe(normalizeEthiopic('ሀመልማል'));
    expect(normalizeEthiopic('ኀይል')).toBe(normalizeEthiopic('ሀይል'));
    expect(normalizeEthiopic('ሃሌሉያ')).toBe(normalizeEthiopic('ሀሌሉያ'));
    expect(normalizeEthiopic('ንጉሠ')).toBe(normalizeEthiopic('ንጉሰ'));
    expect(normalizeEthiopic('ዓለም')).toBe(normalizeEthiopic('አለም'));
    expect(normalizeEthiopic('ጸሎት')).toBe(normalizeEthiopic('ፀሎት'));
  });

  it('tokenizes mixed Ethiopic and Latin queries cleanly', () => {
    expect(tokenizeSearchQuery('  ጸሎት።   ሃሌሉያ,  Dawit! ')).toEqual(['ፀሎት', 'ሀሌሉያ', 'dawit']);
    expect(containsEthiopic('መዝሙር 23')).toBe(true);
    expect(containsEthiopic('Psalm 23')).toBe(false);
  });

  it('converts Arabic <-> Ge\'ez numerals across edge values', () => {
    const cases: Array<[number, string]> = [
      [1, '፩'],
      [9, '፱'],
      [10, '፲'],
      [15, '፲፭'],
      [91, '፺፩'],
      [100, '፻'],
      [101, '፻፩'],
      [150, '፻፶'],
      [151, '፻፶፩'],
      [200, '፪፻'],
      [1000, '፲፻'],
      [1999, '፲፱፻፺፱'],
      [2026, '፳፻፳፮'],
      [10000, '፼'],
      [20000, '፪፼']
    ];

    for (const [num, expected] of cases) {
      expect(toGeezNumeral(num)).toBe(expected);
      expect(fromGeezNumeral(expected)).toBe(num);
    }

    expect(fromGeezNumeral('')).toBeNull();
    expect(fromGeezNumeral('abc')).toBeNull();
  });
});
