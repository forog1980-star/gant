import ExcelJS from 'exceljs';
import {
  addCalendarDays,
  diffCalendarDays,
  getCalendarEvent,
  isWeekendDay,
  parseDateUTC,
  todayISO,
} from './calendar';
import {
  formatJalaliDayMonth,
  formatJalaliNumeric,
  getJalaliMonthName,
  isoToJalali,
  PERSIAN_WEEKDAY_INITIALS,
  toPersianDigits,
} from './jalali';
import { ProjectData } from '../types/gantt';

function hexToArgb(hex: string, fallback = 'FF2563EB'): string {
  const clean = (hex || '').trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `FF${clean.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const expanded = clean
      .split('')
      .map((c) => c + c)
      .join('');
    return `FF${expanded.toUpperCase()}`;
  }
  return fallback;
}

function darkenHexToArgb(hex: string, factor = 0.72): string {
  const argb = hexToArgb(hex);
  const r = Math.max(0, Math.round(parseInt(argb.slice(2, 4), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(argb.slice(4, 6), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(argb.slice(6, 8), 16) * factor));
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `FF${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF7DD3FC' } },
  bottom: { style: 'medium', color: { argb: 'FF38BDF8' } },
  left: { style: 'thin', color: { argb: 'FF7DD3FC' } },
  right: { style: 'thin', color: { argb: 'FF7DD3FC' } },
};

interface TimelineBucket {
  startDate: string;
  endDate: string; // inclusive
  monthKey: string;
  monthLabel: string;
  bottomLabel: string;
  isWeekend: boolean;
  isHoliday: boolean;
}

/**
 * Exports the full project to a styled RTL Excel (.xlsx) workbook with a visual Gantt chart grid
 * (colored task bars, progress shading, milestones, summary brackets, and Jalali month/day headers).
 */
export async function exportGanttToExcelXlsx(
  project: ProjectData,
  filename: string
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'گروه نرم‌افزاری آسان‌ساز — گانت‌پروژه';
  workbook.created = new Date();

  const isSimple = project.mode === 'simple';
  const resourceMap = new Map(project.resources.map((r) => [r.id, r]));
  const roleMap = new Map(project.roles.map((r) => [r.id, r.name]));

  // Determine timeline range
  const today = todayISO();
  let minDate = project.tasks[0]?.startDate ?? project.viewDate ?? today;
  let maxDate = project.tasks[0]?.displayEndDate ?? addCalendarDays(minDate, 20);
  project.tasks.forEach((t) => {
    if (t.startDate < minDate) minDate = t.startDate;
    if (t.displayEndDate > maxDate) maxDate = t.displayEndDate;
  });

  const paddedStart = addCalendarDays(minDate, -1);
  const paddedEnd = addCalendarDays(maxDate, 2);
  const totalCalendarDays = Math.max(14, diffCalendarDays(paddedStart, paddedEnd) + 1);
  const useWeeklyBuckets = totalCalendarDays > 180;

  // Build timeline buckets (daily up to 180 days, weekly beyond 180 days)
  const buckets: TimelineBucket[] = [];
  if (!useWeeklyBuckets) {
    for (let i = 0; i < totalCalendarDays; i++) {
      const d = addCalendarDays(paddedStart, i);
      const { jy, jm, jd } = isoToJalali(d);
      const dow = parseDateUTC(d).getUTCDay();
      const evt = getCalendarEvent(d, project.calendar);
      buckets.push({
        startDate: d,
        endDate: d,
        monthKey: `${jy}-${jm}`,
        monthLabel: `${getJalaliMonthName(jm)} ${toPersianDigits(jy)}`,
        bottomLabel: `${toPersianDigits(jd)}\n${PERSIAN_WEEKDAY_INITIALS[dow]}`,
        isWeekend: isWeekendDay(d, project.calendar),
        isHoliday: evt?.type === 'HOLIDAY',
      });
    }
  } else {
    // Snap to Saturday
    const startDow = parseDateUTC(paddedStart).getUTCDay();
    let cursor = addCalendarDays(paddedStart, -((startDow + 1) % 7));
    while (cursor <= paddedEnd) {
      const endOfWeek = addCalendarDays(cursor, 6);
      const { jy, jm } = isoToJalali(cursor);
      buckets.push({
        startDate: cursor,
        endDate: endOfWeek,
        monthKey: `${jy}-${jm}`,
        monthLabel: `${getJalaliMonthName(jm)} ${toPersianDigits(jy)}`,
        bottomLabel: formatJalaliDayMonth(cursor),
        isWeekend: false,
        isHoliday: false,
      });
      cursor = addCalendarDays(cursor, 7);
    }
  }

  // Fixed table columns
  const showResourcesCol = !isSimple && project.resources.length > 0;
  const customCols = isSimple ? [] : project.customColumns;

  interface FixedColSpec {
    header: string;
    width: number;
    key: string;
  }

  const fixedCols: FixedColSpec[] = [
    { key: 'outline', header: '#', width: 7 },
    { key: 'name', header: 'نام فعالیت', width: 32 },
    { key: 'start', header: 'تاریخ شروع', width: 13 },
    { key: 'end', header: 'تاریخ پایان', width: 13 },
    { key: 'duration', header: 'مدت (روز)', width: 10 },
    { key: 'completion', header: 'پیشرفت', width: 10 },
  ];
  if (showResourcesCol) {
    fixedCols.push({ key: 'resources', header: 'منابع', width: 22 });
  }
  customCols.forEach((cc) => {
    fixedCols.push({ key: `custom_${cc.id}`, header: cc.name, width: 16 });
  });

  const fixedCount = fixedCols.length;
  const totalCols = fixedCount + buckets.length;

  const sheet = workbook.addWorksheet('نمودار گانت', {
    views: [
      {
        state: 'frozen',
        xSplit: fixedCount,
        ySplit: 3,
        rightToLeft: true,
      },
    ],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9, // A4
    },
  });

  // Set column widths
  fixedCols.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width;
  });
  buckets.forEach((_b, i) => {
    sheet.getColumn(fixedCount + i + 1).width = useWeeklyBuckets ? 8 : 4.2;
  });

  // Row 1: Executive Project Title Banner
  const titleRow = sheet.getRow(1);
  titleRow.height = 28;
  const titleText = `برنامه زمان‌بندی گانت‌پروژه: ${project.name}${
    project.company ? `  |  سازمان: ${project.company}` : ''
  }  |  تعداد فعالیت‌ها: ${toPersianDigits(project.tasks.length)}`;
  sheet.mergeCells(1, 1, 1, Math.min(totalCols, fixedCount + 12));
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = titleText;
  titleCell.font = { name: 'Tahoma', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
  for (let c = 1; c <= totalCols; c++) {
    sheet.getCell(1, c).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F766E' },
    };
  }

  // Row 2 & Row 3: Table Headers (merged vertically across rows 2-3) + 2-tier Jalali Timeline Header
  const row2 = sheet.getRow(2);
  const row3 = sheet.getRow(3);
  row2.height = 22;
  row3.height = useWeeklyBuckets ? 22 : 28;

  fixedCols.forEach((col, i) => {
    const colIdx = i + 1;
    sheet.mergeCells(2, colIdx, 3, colIdx);
    const cell = sheet.getCell(2, colIdx);
    cell.value = col.header;
    cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBAE6FD' } };
    cell.border = HEADER_BORDER;
    sheet.getCell(3, colIdx).border = HEADER_BORDER;
  });

  // Top timeline tier (merged Jalali months)
  let spanStart = 0;
  for (let i = 0; i <= buckets.length; i++) {
    const isEnd = i === buckets.length || buckets[i].monthKey !== buckets[spanStart].monthKey;
    if (isEnd && spanStart < buckets.length) {
      const startCol = fixedCount + spanStart + 1;
      const endCol = fixedCount + i;
      if (endCol > startCol) {
        sheet.mergeCells(2, startCol, 2, endCol);
      }
      const mCell = sheet.getCell(2, startCol);
      mCell.value = buckets[spanStart].monthLabel;
      mCell.font = { name: 'Tahoma', size: 9.5, bold: true, color: { argb: 'FF0C4A6E' } };
      mCell.alignment = { vertical: 'middle', horizontal: 'center' };
      for (let c = startCol; c <= endCol; c++) {
        const mc = sheet.getCell(2, c);
        mc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBAE6FD' } };
        mc.border = {
          top: { style: 'thin', color: { argb: 'FF7DD3FC' } },
          bottom: { style: 'thin', color: { argb: 'FF7DD3FC' } },
          left: { style: 'thin', color: { argb: 'FF38BDF8' } },
          right: { style: 'thin', color: { argb: 'FF38BDF8' } },
        };
      }
      spanStart = i;
    }
  }

  // Bottom timeline tier (Jalali days / weeks)
  buckets.forEach((b, i) => {
    const cIdx = fixedCount + i + 1;
    const cell = sheet.getCell(3, cIdx);
    cell.value = b.bottomLabel;
    cell.font = {
      name: 'Tahoma',
      size: 8,
      bold: b.isHoliday,
      color: {
        argb: b.isHoliday ? 'FFB91C1C' : b.isWeekend ? 'FF64748B' : 'FF1E293B',
      },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: b.isHoliday ? 'FFFEE2E2' : b.isWeekend ? 'FFE2E8F0' : 'FFE0F2FE',
      },
    };
    cell.border = HEADER_BORDER;
  });

  // Task Rows + Painted Visual Gantt Chart Bars
  project.tasks.forEach((task, rowOffset) => {
    const rIdx = 4 + rowOffset;
    const row = sheet.getRow(rIdx);
    row.height = task.isSummary ? 22 : 21;

    const allocText = project.allocations
      .filter((a) => a.taskId === task.id)
      .map((a) => `${resourceMap.get(a.resourceId)?.name ?? a.resourceId}`)
      .join('، ');

    const rowBaseFill = task.isSummary
      ? 'FFF1F5F9'
      : rowOffset % 2 === 1
        ? 'FFFAFAFA'
        : 'FFFFFFFF';

    const fixedValues: Array<string | number> = [
      toPersianDigits(task.outlineNumber),
      `${'  '.repeat(task.depth)}${task.isSummary ? '▸ ' : task.isMilestone ? '◆ ' : ''}${task.name}`,
      formatJalaliNumeric(task.startDate),
      formatJalaliNumeric(task.displayEndDate),
      task.isMilestone ? 'نقطه عطف' : `${toPersianDigits(task.duration)} روز`,
      `${toPersianDigits(task.completion)}٪`,
    ];
    if (showResourcesCol) {
      fixedValues.push(allocText);
    }
    customCols.forEach((cc) => {
      const val = task.customValues[cc.id];
      if (cc.type === 'boolean') fixedValues.push(val ? 'بله' : 'خیر');
      else if (cc.type === 'date' && val) fixedValues.push(formatJalaliNumeric(String(val)));
      else fixedValues.push(val !== undefined && val !== null ? String(val) : '');
    });

    fixedValues.forEach((val, i) => {
      const cell = sheet.getCell(rIdx, i + 1);
      cell.value = val;
      cell.font = {
        name: 'Tahoma',
        size: 9.5,
        bold: task.isSummary || i === 0,
        color: {
          argb:
            project.criticalPathEnabled && task.isCritical && i === 1
              ? 'FFB91C1C'
              : 'FF0F172A',
        },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: i === 1 || i === 6 ? 'right' : 'center',
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rowBaseFill },
      };
      cell.border = THIN_BORDER;
    });

    // Identify which timeline buckets belong to this task bar
    const matchedBucketIndices: number[] = [];
    buckets.forEach((b, bIdx) => {
      const overlaps = task.isMilestone
        ? task.startDate >= b.startDate && task.startDate <= b.endDate
        : task.startDate <= b.endDate && task.displayEndDate >= b.startDate;
      if (overlaps) matchedBucketIndices.push(bIdx);
    });

    const isCrit = project.criticalPathEnabled && task.isCritical;
    const barColorArgb = task.isSummary
      ? isCrit
        ? 'FFB91C1C'
        : 'FF334155'
      : isCrit
        ? 'FFDC2626'
        : hexToArgb(task.color);
    const completedColorArgb = task.isSummary
      ? 'FF0F172A'
      : darkenHexToArgb(isCrit ? '#DC2626' : task.color, 0.7);
    const completedBucketCount = Math.round(
      (matchedBucketIndices.length * Math.min(100, Math.max(0, task.completion))) / 100
    );
    const completedSet = new Set(matchedBucketIndices.slice(0, completedBucketCount));
    const matchedSet = new Set(matchedBucketIndices);
    const midBarBucket =
      matchedBucketIndices.length >= 3
        ? matchedBucketIndices[Math.floor(matchedBucketIndices.length / 2)]
        : -1;

    buckets.forEach((b, bIdx) => {
      const cIdx = fixedCount + bIdx + 1;
      const cell = sheet.getCell(rIdx, cIdx);
      cell.border = THIN_BORDER;

      if (matchedSet.has(bIdx)) {
        if (task.isMilestone) {
          cell.value = '◆';
          cell.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: isCrit ? 'FFDC2626' : 'FF0F172A' },
          };
        } else {
          const isCompletedCell = completedSet.has(bIdx);
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: isCompletedCell ? completedColorArgb : barColorArgb },
          };
          if (bIdx === midBarBucket && !task.isSummary) {
            cell.value = `${toPersianDigits(task.completion)}٪`;
            cell.font = { name: 'Tahoma', size: 7.5, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
          }
        }
      } else {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: b.isHoliday ? 'FFFFF1F2' : b.isWeekend ? 'FFF1F5F9' : rowBaseFill,
          },
        };
      }
    });
  });

  // Compact Legend Row at Bottom
  const legendRowIdx = 4 + project.tasks.length + 1;
  const legendRow = sheet.getRow(legendRowIdx);
  legendRow.height = 20;
  sheet.mergeCells(legendRowIdx, 1, legendRowIdx, Math.min(totalCols, fixedCount + 6));
  const legendCell = sheet.getCell(legendRowIdx, 1);
  legendCell.value =
    'راهنما:  نوار رنگی = بازه اجرای فعالیت   |   بخش تیره‌تر نوار = درصد پیشرفت انجام‌شده   |   ◆ = نقطه عطف   |   ستون خاکستری/صورتی = پایان هفته و تعطیل رسمی';
  legendCell.font = { name: 'Tahoma', size: 8.5, italic: true, color: { argb: 'FF475569' } };
  legendCell.alignment = { vertical: 'middle', horizontal: 'right' };

  // Sheet 2: Resources (in Pro mode when resources exist)
  if (!isSimple && project.resources.length > 0) {
    const resSheet = workbook.addWorksheet('منابع پروژه', {
      views: [{ state: 'frozen', ySplit: 2, rightToLeft: true }],
    });
    resSheet.columns = [
      { width: 10 },
      { width: 26 },
      { width: 22 },
      { width: 26 },
      { width: 16 },
      { width: 15 },
      { width: 16 },
    ];
    resSheet.mergeCells('A1:G1');
    const rTitle = resSheet.getCell('A1');
    rTitle.value = `فهرست منابع انسانی — ${project.name}`;
    rTitle.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    rTitle.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
    rTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    resSheet.getRow(1).height = 26;

    const rHeaders = ['شناسه', 'نام منبع', 'نقش', 'ایمیل', 'تلفن', 'نرخ روزانه', 'تعداد فعالیت‌ها'];
    const rHdrRow = resSheet.getRow(2);
    rHdrRow.height = 22;
    rHeaders.forEach((h, i) => {
      const c = rHdrRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Tahoma', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBAE6FD' } };
      c.border = HEADER_BORDER;
    });

    project.resources.forEach((r, idx) => {
      const taskCount = project.allocations.filter((a) => a.resourceId === r.id).length;
      const row = resSheet.getRow(3 + idx);
      row.height = 20;
      const vals = [
        toPersianDigits(r.id),
        r.name,
        roleMap.get(r.roleId) ?? r.roleId,
        r.email || '—',
        r.phone || '—',
        r.standardRate,
        toPersianDigits(taskCount),
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Tahoma', size: 9.5, color: { argb: 'FF0F172A' } };
        c.alignment = { vertical: 'middle', horizontal: i === 1 || i === 2 ? 'right' : 'center' };
        c.border = THIN_BORDER;
      });
    });
  }

  // Trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
