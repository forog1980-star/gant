/**
 * Pure TypeScript Jalali (Solar Hijri / Shamsi) calendar conversion & Persian formatting utilities.
 * Uses the exact Borkowski / Jalaali calendar arithmetic algorithm (valid for years 1..3177).
 */

export interface JalaliDate {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const JALALI_SEASON_NAMES = [
  'بهار',
  'تابستان',
  'پاییز',
  'زمستان',
] as const;

/** Indexed by JS Date.getUTCDay(): 0 = Sunday .. 6 = Saturday */
export const PERSIAN_WEEKDAY_NAMES = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
] as const;

export const PERSIAN_WEEKDAY_SHORT = [
  'یکش',
  'دوش',
  'سه‌ش',
  'چهار',
  'پنج',
  'جمعه',
  'شنبه',
] as const;

export const PERSIAN_WEEKDAY_INITIALS = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'] as const;

/** Day-of-week indices ordered Saturday-first for Iranian calendar display */
export const SATURDAY_FIRST_DAY_INDICES = [6, 0, 1, 2, 3, 4, 5] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192,
  2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function isoToJalali(isoDate: string): JalaliDate {
  const parts = isoDate.split('-').map(Number);
  const gy = parts[0] || 2026;
  const gm = parts[1] || 1;
  const gd = parts[2] || 1;
  return gregorianToJalali(gy, gm, gd);
}

export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function getJalaliMonthName(jm: number): string {
  return JALALI_MONTH_NAMES[(jm - 1 + 12) % 12] ?? '';
}

export function getJalaliQuarterIndex(jm: number): number {
  return Math.floor((jm - 1) / 3); // 0..3
}

export function getJalaliSeasonName(jm: number): string {
  return JALALI_SEASON_NAMES[getJalaliQuarterIndex(jm)] ?? '';
}

/** e.g. ۱۴۰۵/۰۹/۰۹ */
export function formatJalaliNumeric(isoDate: string): string {
  const { jy, jm, jd } = isoToJalali(isoDate);
  return toPersianDigits(
    `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`
  );
}

/** e.g. ۹ آذر ۱۴۰۵ */
export function formatJalaliShort(isoDate: string): string {
  const { jy, jm, jd } = isoToJalali(isoDate);
  return `${toPersianDigits(jd)} ${getJalaliMonthName(jm)} ${toPersianDigits(jy)}`;
}

/** e.g. ۹ آذر */
export function formatJalaliDayMonth(isoDate: string): string {
  const { jm, jd } = isoToJalali(isoDate);
  return `${toPersianDigits(jd)} ${getJalaliMonthName(jm)}`;
}

/** Week number within the Jalali year (week starts on Saturday) */
export function getJalaliWeekNumber(isoDate: string): number {
  const { jy, jm, jd } = isoToJalali(isoDate);
  const dayOfYear = (jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30) + jd;
  const farvardin1Iso = jalaliToIso(jy, 1, 1);
  const f1Parts = farvardin1Iso.split('-').map(Number);
  const f1Dow = new Date(Date.UTC(f1Parts[0], f1Parts[1] - 1, f1Parts[2])).getUTCDay();
  // Offset from Saturday (Saturday = 0, Sunday = 1 .. Friday = 6)
  const satOffset = (f1Dow + 1) % 7;
  return Math.floor((dayOfYear - 1 + satOffset) / 7) + 1;
}

/** Parses user input like ۱۴۰۵/۰۹/۰۹ or 1405-9-9 into Gregorian ISO YYYY-MM-DD */
export function parseJalaliStringToIso(input: string): string | null {
  const clean = toEnglishDigits(input.trim());
  const match = clean.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  if (!match) return null;
  const jy = parseInt(match[1], 10);
  const jm = parseInt(match[2], 10);
  const jd = parseInt(match[3], 10);
  if (jy < 1200 || jy > 1600 || jm < 1 || jm > 12) return null;
  const maxD = jalaliMonthLength(jy, jm);
  if (jd < 1 || jd > maxD) return null;
  return jalaliToIso(jy, jm, jd);
}

export function formatPersianNumber(n: number, maxFractionDigits = 0): string {
  return toPersianDigits(
    n.toLocaleString('en-US', { maximumFractionDigits: maxFractionDigits })
  );
}
