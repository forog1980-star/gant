import { ProjectCalendar, ZoomLevelSpec } from '../types/gantt';
import { formatJalaliShort, getJalaliWeekNumber } from './jalali';

const MS_PER_DAY = 86_400_000;

export const ZOOM_LEVELS: ZoomLevelSpec[] = [
  { level: 0, label: 'روزها (گسترده)', topUnit: 'week', bottomUnit: 'day', dayWidthPx: 44 },
  { level: 1, label: 'روزها', topUnit: 'month', bottomUnit: 'day', dayWidthPx: 30 },
  { level: 2, label: 'روزها (فشرده)', topUnit: 'month', bottomUnit: 'day', dayWidthPx: 22 },
  { level: 3, label: 'هفته‌ها (گسترده)', topUnit: 'month', bottomUnit: 'week', dayWidthPx: 14 },
  { level: 4, label: 'هفته‌ها', topUnit: 'month', bottomUnit: 'week', dayWidthPx: 10 },
  { level: 5, label: 'هفته‌ها (فشرده)', topUnit: 'quarter', bottomUnit: 'week', dayWidthPx: 7 },
  { level: 6, label: 'ماه‌ها', topUnit: 'quarter', bottomUnit: 'month', dayWidthPx: 4.5 },
  { level: 7, label: 'فصل‌ها', topUnit: 'year', bottomUnit: 'month', dayWidthPx: 2.8 },
];

export function parseDateUTC(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] || 2026;
  const m = (parts[1] || 1) - 1;
  const d = parts[2] || 1;
  return new Date(Date.UTC(y, m, d));
}

export function formatDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const dt = parseDateUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDateUTC(dt);
}

export function diffCalendarDays(startStr: string, endStr: string): number {
  const s = parseDateUTC(startStr).getTime();
  const e = parseDateUTC(endStr).getTime();
  return Math.round((e - s) / MS_PER_DAY);
}

export function getDayOfWeekUTC(dateStr: string): number {
  return parseDateUTC(dateStr).getUTCDay(); // 0 = Sun .. 6 = Sat
}

export function isWeekendDay(dateStr: string, calendar: ProjectCalendar): boolean {
  if (calendar.onlyShowWeekends) return false;
  return Boolean(calendar.weekends[getDayOfWeekUTC(dateStr)]);
}

export function getCalendarEvent(dateStr: string, calendar: ProjectCalendar) {
  const oneOff = calendar.events.find((e) => !e.recurring && e.date === dateStr);
  if (oneOff) return oneOff;
  const md = dateStr.slice(5);
  return calendar.events.find((e) => e.recurring && e.date.slice(5) === md) ?? null;
}

export function isWorkingDay(dateStr: string, calendar: ProjectCalendar): boolean {
  const evt = getCalendarEvent(dateStr, calendar);
  if (evt) {
    if (evt.type === 'HOLIDAY') return false;
    if (evt.type === 'WORKING_DAY') return true;
  }
  return !isWeekendDay(dateStr, calendar);
}

export function findClosestWorkingDay(
  dateStr: string,
  calendar: ProjectCalendar,
  direction: 1 | -1 = 1
): string {
  let cur = dateStr;
  for (let i = 0; i < 3650; i++) {
    if (isWorkingDay(cur, calendar)) return cur;
    cur = addCalendarDays(cur, direction);
  }
  return dateStr;
}

/**
 * Advances N working days from startDateStr.
 * Returns exclusive end date (the day right after the Nth working day).
 */
export function addWorkingDays(
  startDateStr: string,
  workingDays: number,
  calendar: ProjectCalendar
): string {
  if (workingDays === 0) return startDateStr;
  if (workingDays > 0) {
    let cur = startDateStr;
    let remaining = workingDays;
    for (let guard = 0; guard < 10000 && remaining > 0; guard++) {
      if (isWorkingDay(cur, calendar)) {
        remaining--;
      }
      cur = addCalendarDays(cur, 1);
    }
    return cur;
  } else {
    let cur = startDateStr;
    let remaining = -workingDays;
    for (let guard = 0; guard < 10000 && remaining > 0; guard++) {
      cur = addCalendarDays(cur, -1);
      if (isWorkingDay(cur, calendar)) {
        remaining--;
      }
    }
    return cur;
  }
}

/**
 * Calculates exclusive endDate and inclusive displayEndDate for a task.
 */
export function computeTaskEndDates(
  startDateStr: string,
  duration: number,
  isMilestone: boolean,
  calendar: ProjectCalendar
): { startDate: string; endDate: string; displayEndDate: string } {
  const effectiveDuration = isMilestone ? 0 : Math.max(1, Math.round(duration));
  const alignedStart = findClosestWorkingDay(startDateStr, calendar, 1);
  if (effectiveDuration === 0) {
    return {
      startDate: alignedStart,
      endDate: alignedStart,
      displayEndDate: alignedStart,
    };
  }
  const endDate = addWorkingDays(alignedStart, effectiveDuration, calendar);
  // Display end date is the last working day inside [alignedStart, endDate)
  let displayEnd = addCalendarDays(endDate, -1);
  displayEnd = findClosestWorkingDay(displayEnd, calendar, -1);
  if (displayEnd < alignedStart) displayEnd = alignedStart;
  return {
    startDate: alignedStart,
    endDate,
    displayEndDate: displayEnd,
  };
}

/**
 * Counts working days in [startStr, endStr) (exclusive endStr).
 */
export function countWorkingDays(
  startStr: string,
  endStr: string,
  calendar: ProjectCalendar
): number {
  if (endStr <= startStr) return 0;
  let count = 0;
  let cur = startStr;
  for (let guard = 0; guard < 10000 && cur < endStr; guard++) {
    if (isWorkingDay(cur, calendar)) count++;
    cur = addCalendarDays(cur, 1);
  }
  return count;
}

/**
 * Counts signed working days offset between dateA and dateB:
 * positive if dateB > dateA, negative if dateB < dateA.
 */
export function workingDayDiff(
  dateA: string,
  dateB: string,
  calendar: ProjectCalendar
): number {
  if (dateA === dateB) return 0;
  if (dateB > dateA) return countWorkingDays(dateA, dateB, calendar);
  return -countWorkingDays(dateB, dateA, calendar);
}

export function formatShortDate(dateStr: string): string {
  return formatJalaliShort(dateStr);
}

export function getISOWeekNumber(dateStr: string): number {
  return getJalaliWeekNumber(dateStr);
}
