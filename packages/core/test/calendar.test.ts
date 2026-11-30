import { describe, expect, it } from 'vitest';
import {
  ethiopianToGregorian,
  getEthiopianMonthDays,
  getTodayWorshipSummary,
  gregorianToEthiopian,
  isEthiopianLeapYear
} from '../src/calendar.js';

describe('Ethiopian 13-month calendar', () => {
  it('converts known Meskerem 1 New Year dates accurately', () => {
    expect(gregorianToEthiopian(2023, 9, 12)).toMatchObject({ year: 2016, month: 1, day: 1 });
    expect(gregorianToEthiopian(2024, 9, 11)).toMatchObject({ year: 2017, month: 1, day: 1 });
    expect(gregorianToEthiopian(2025, 9, 11)).toMatchObject({ year: 2018, month: 1, day: 1 });
    expect(gregorianToEthiopian(2026, 9, 11)).toMatchObject({ year: 2019, month: 1, day: 1 });
  });

  it('handles Ethiopian leap years and Pagumen 6 accurately', () => {
    expect(isEthiopianLeapYear(2015)).toBe(true);
    expect(isEthiopianLeapYear(2016)).toBe(false);
    expect(isEthiopianLeapYear(2019)).toBe(true);

    expect(getEthiopianMonthDays(2015, 13)).toBe(6);
    expect(getEthiopianMonthDays(2016, 13)).toBe(5);

    expect(gregorianToEthiopian(2023, 9, 11)).toMatchObject({
      year: 2015,
      month: 13,
      day: 6,
      isLeapYear: true
    });
    expect(gregorianToEthiopian(2027, 9, 11)).toMatchObject({
      year: 2019,
      month: 13,
      day: 6,
      isLeapYear: true
    });

    expect(() => ethiopianToGregorian(2016, 13, 6)).toThrow(RangeError);
  });

  it('computes weekday, Weddase key, and Dawit range for Today Worship Summary', () => {
    const friday = new Date(2026, 10, 27); // Nov 27, 2026 (Friday)
    const summary = getTodayWorshipSummary(friday);
    expect(summary.ethiopianDate).toMatchObject({ year: 2019, month: 3, day: 18 });
    expect(summary.ethiopianDate.monthInfo.en).toBe('Hidar');
    expect(summary.wudaseKey).toBe('friday');
    expect(summary.dawitRange).toMatchObject({ start: 106, end: 120 });
    expect(summary.liturgyMonth).toBe(3);
    expect(summary.liturgyDay).toBe(18);
  });

  it('round-trips Gregorian <-> Ethiopian across 1,500 consecutive days', () => {
    const cursor = new Date(Date.UTC(2023, 0, 1));
    for (let i = 0; i < 1500; i++) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth() + 1;
      const d = cursor.getUTCDate();
      const eth = gregorianToEthiopian(y, m, d);
      const back = ethiopianToGregorian(eth.year, eth.month, eth.day);
      expect(back).toEqual({ year: y, month: m, day: d });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  });
});
