import { toGeezNumeral } from './ethiopic.js';
import type { WudaseDayKey } from './types.js';

export interface EthiopianMonthInfo {
  index: number; // 1..13
  en: string;
  am: string;
  gez: string;
  sinqSlug: string;
}

export interface EotcWeekdayInfo {
  dayIndex: number; // 0 = Sunday .. 6 = Saturday
  en: string;
  am: string;
  gez: string;
  wudaseKey: Exclude<WudaseDayKey, 'daily' | 'anqetse_birhan' | 'yiwedsewa_melaekt' | 'melka_mariam' | 'melka_eyesus'>;
  dawitRange: {
    start: number;
    end: number;
    labelEn: string;
    labelAm: string;
  };
}

export interface EthiopianDate {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..5/6 in Pagumen)
  monthInfo: EthiopianMonthInfo;
  weekday: EotcWeekdayInfo;
  isLeapYear: boolean;
  formattedEn: string;
  formattedAm: string;
  formattedGeez: string;
}

export interface TodayWorshipSummary {
  ethiopianDate: EthiopianDate;
  wudaseKey: EotcWeekdayInfo['wudaseKey'];
  dawitRange: EotcWeekdayInfo['dawitRange'];
  liturgyMonth: number;
  liturgyDay: number;
}

export const ETHIOPIAN_MONTHS: readonly EthiopianMonthInfo[] = [
  { index: 1, en: 'Meskerem', am: 'መስከረም', gez: 'መስከረም', sinqSlug: 'meskerem' },
  { index: 2, en: 'Tikimt', am: 'ጥቅምት', gez: 'ጥቅምት', sinqSlug: 'tikimt' },
  { index: 3, en: 'Hidar', am: 'ኅዳር', gez: 'ኅዳር', sinqSlug: 'hidar' },
  { index: 4, en: 'Tahsas', am: 'ታኅሣሥ', gez: 'ታኅሣሥ', sinqSlug: 'tahsas' },
  { index: 5, en: 'Tir', am: 'ጥር', gez: 'ጥር', sinqSlug: 'tir' },
  { index: 6, en: 'Yekatit', am: 'የካቲት', gez: 'የካቲት', sinqSlug: 'yekatit' },
  { index: 7, en: 'Megabit', am: 'መጋቢት', gez: 'መጋቢት', sinqSlug: 'megabit' },
  { index: 8, en: 'Miyazya', am: 'ሚያዝያ', gez: 'ሚያዝያ', sinqSlug: 'miyazya' },
  { index: 9, en: 'Ginbot', am: 'ግንቦት', gez: 'ግንቦት', sinqSlug: 'ginbot' },
  { index: 10, en: 'Sene', am: 'ሰኔ', gez: 'ሰኔ', sinqSlug: 'sene' },
  { index: 11, en: 'Hamle', am: 'ሐምሌ', gez: 'ሐምሌ', sinqSlug: 'hamle' },
  { index: 12, en: 'Nehase', am: 'ነሐሴ', gez: 'ነሐሴ', sinqSlug: 'nehase' },
  { index: 13, en: 'Pagumen', am: 'ጳጉሜን', gez: 'ጳጕሜን', sinqSlug: 'pagumen' }
] as const;

export const EOTC_WEEKDAYS: readonly EotcWeekdayInfo[] = [
  {
    dayIndex: 0,
    en: 'Sunday',
    am: 'እሑድ',
    gez: 'ዘሰንበተ ክርስቲያን',
    wudaseKey: 'sunday',
    dawitRange: { start: 136, end: 151, labelEn: 'Psalms 136–151', labelAm: 'መዝ ፻፴፮–፻፶፩' }
  },
  {
    dayIndex: 1,
    en: 'Monday',
    am: 'ሰኞ',
    gez: 'ዘሠኑይ',
    wudaseKey: 'monday',
    dawitRange: { start: 1, end: 30, labelEn: 'Psalms 1–30', labelAm: 'መዝ ፩–፴' }
  },
  {
    dayIndex: 2,
    en: 'Tuesday',
    am: 'ማክሰኞ',
    gez: 'ዘሠሉስ',
    wudaseKey: 'tuesday',
    dawitRange: { start: 31, end: 60, labelEn: 'Psalms 31–60', labelAm: 'መዝ ፴፩–፷' }
  },
  {
    dayIndex: 3,
    en: 'Wednesday',
    am: 'ረቡዕ',
    gez: 'ዘረቡዕ',
    wudaseKey: 'wednesday',
    dawitRange: { start: 61, end: 80, labelEn: 'Psalms 61–80', labelAm: 'መዝ ፷፩–፹' }
  },
  {
    dayIndex: 4,
    en: 'Thursday',
    am: 'ሐሙስ',
    gez: 'ዘሐሙስ',
    wudaseKey: 'thursday',
    dawitRange: { start: 81, end: 105, labelEn: 'Psalms 81–105', labelAm: 'መዝ ፹፩–፻፭' }
  },
  {
    dayIndex: 5,
    en: 'Friday',
    am: 'ዓርብ',
    gez: 'ዘዓርብ',
    wudaseKey: 'friday',
    dawitRange: { start: 106, end: 120, labelEn: 'Psalms 106–120', labelAm: 'መዝ ፻፮–፻፳' }
  },
  {
    dayIndex: 6,
    en: 'Saturday',
    am: 'ቅዳሜ',
    gez: 'ዘቀዳሚት',
    wudaseKey: 'saturday',
    dawitRange: { start: 121, end: 135, labelEn: 'Psalms 121–135', labelAm: 'መዝ ፻፳፩–፻፴፭' }
  }
] as const;

// Julian Day Number for Meskerem 1, Year 0 EC (1724221 - 365).
const ETHIOPIC_JDN_OFFSET = 1723856;

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

/**
 * Ethiopian leap year occurs when year % 4 === 3 (preceding a Gregorian leap year, giving Pagumen 6).
 */
export function isEthiopianLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

export function getEthiopianMonthDays(ethYear: number, ethMonth: number): number {
  if (ethMonth < 1 || ethMonth > 13) {
    throw new RangeError(`Invalid Ethiopian month: ${ethMonth}`);
  }
  if (ethMonth <= 12) return 30;
  return isEthiopianLeapYear(ethYear) ? 6 : 5;
}

export function ethiopianToJdn(ethYear: number, ethMonth: number, ethDay: number): number {
  const maxDays = getEthiopianMonthDays(ethYear, ethMonth);
  if (ethDay < 1 || ethDay > maxDays) {
    throw new RangeError(`Invalid Ethiopian day ${ethDay} for month ${ethMonth} in year ${ethYear}`);
  }
  return (
    ETHIOPIC_JDN_OFFSET +
    365 +
    365 * (ethYear - 1) +
    Math.floor(ethYear / 4) +
    30 * ethMonth +
    ethDay -
    31
  );
}

export function ethiopianToGregorian(
  ethYear: number,
  ethMonth: number,
  ethDay: number
): { year: number; month: number; day: number } {
  return jdnToGregorian(ethiopianToJdn(ethYear, ethMonth, ethDay));
}

export function gregorianToEthiopian(date: Date): EthiopianDate;
export function gregorianToEthiopian(year: number, month: number, day: number): EthiopianDate;
export function gregorianToEthiopian(
  dateOrYear: Date | number,
  month?: number,
  day?: number
): EthiopianDate {
  let gYear: number;
  let gMonth: number;
  let gDay: number;

  if (dateOrYear instanceof Date) {
    gYear = dateOrYear.getFullYear();
    gMonth = dateOrYear.getMonth() + 1;
    gDay = dateOrYear.getDate();
  } else {
    gYear = dateOrYear;
    gMonth = month!;
    gDay = day!;
  }

  const jdn = gregorianToJdn(gYear, gMonth, gDay);
  const diff = jdn - ETHIOPIC_JDN_OFFSET;
  const r = ((diff % 1461) + 1461) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);

  const ethYear =
    4 * Math.floor(diff / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const ethMonth = Math.floor(n / 30) + 1;
  const ethDay = (n % 30) + 1;

  const monthInfo = ETHIOPIAN_MONTHS[ethMonth - 1]!;
  // JDN 0 was Monday; (jdn + 1) % 7 yields 0 = Sunday .. 6 = Saturday.
  const weekdayIdx = (((jdn + 1) % 7) + 7) % 7;
  const weekday = EOTC_WEEKDAYS[weekdayIdx]!;
  const leap = isEthiopianLeapYear(ethYear);

  return {
    year: ethYear,
    month: ethMonth,
    day: ethDay,
    monthInfo,
    weekday,
    isLeapYear: leap,
    formattedEn: `${weekday.en}, ${monthInfo.en} ${ethDay}, ${ethYear} EC`,
    formattedAm: `${weekday.am}፣ ${monthInfo.am} ${ethDay} ቀን ${ethYear} ዓ.ም`,
    formattedGeez: `${weekday.gez}፣ ${monthInfo.gez} ${toGeezNumeral(ethDay)}፣ ${toGeezNumeral(ethYear)}`
  };
}

export function getTodayWorshipSummary(date: Date = new Date()): TodayWorshipSummary {
  const ethiopianDate = gregorianToEthiopian(date);
  return {
    ethiopianDate,
    wudaseKey: ethiopianDate.weekday.wudaseKey,
    dawitRange: ethiopianDate.weekday.dawitRange,
    liturgyMonth: ethiopianDate.month,
    liturgyDay: ethiopianDate.day
  };
}
