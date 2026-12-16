import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  addCalendarDays,
  diffCalendarDays,
  getCalendarEvent,
  isWeekendDay,
  parseDateUTC,
  todayISO,
  ZOOM_LEVELS,
} from '../../engine/calendar';
import {
  formatJalaliShort,
  formatPersianNumber,
  getJalaliMonthName,
  getJalaliWeekNumber,
  isoToJalali,
  PERSIAN_WEEKDAY_INITIALS,
  toPersianDigits,
} from '../../engine/jalali';
import { getResourceDailyLoad, getResourceSummaryStats } from '../../engine/scheduler';
import { HumanResource, ProjectData, ResourceAllocation, TaskItem } from '../../types/gantt';
import { GANTT_HEADER_HEIGHT, GANTT_ROW_HEIGHT } from '../gantt/TaskTable';

interface ResourceWorkspaceProps {
  project: ProjectData;
  onAddResource: () => void;
  onDeleteResource: (id: number) => void;
  onMoveResource: (id: number, direction: -1 | 1) => void;
  onToggleResourceExpanded: (id: number) => void;
  onOpenResourceModal: (id: number) => void;
  onOpenTaskModal: (taskId: number) => void;
  onZoomChange: (level: number) => void;
}

type ResourceRow =
  | { kind: 'resource'; resource: HumanResource; stats: { totalLoadDays: number; totalCost: number; taskCount: number } }
  | { kind: 'assignment'; resource: HumanResource; allocation: ResourceAllocation; task: TaskItem };

export const ResourceWorkspace: React.FC<ResourceWorkspaceProps> = ({
  project,
  onAddResource,
  onDeleteResource,
  onMoveResource,
  onToggleResourceExpanded,
  onOpenResourceModal,
  onOpenTaskModal,
  onZoomChange,
}) => {
  const [selectedResourceId, setSelectedResourceId] = useState<number | null>(
    project.resources[0]?.id ?? null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [splitPercent, setSplitPercent] = useState(40);

  const containerRef = useRef<HTMLDivElement>(null);
  const leftHeaderRef = useRef<HTMLDivElement>(null);
  const rightHeaderRef = useRef<HTMLDivElement>(null);
  const leftBodyRef = useRef<HTMLDivElement>(null);
  const rightBodyRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);

  const zoomSpec = ZOOM_LEVELS[Math.min(5, project.zoomLevel)] ?? ZOOM_LEVELS[2];
  const dayWidth = Math.max(10, zoomSpec.dayWidthPx);
  const today = todayISO();

  const taskMap = useMemo(() => new Map(project.tasks.map((t) => [t.id, t])), [project.tasks]);
  const roleMap = useMemo(() => new Map(project.roles.map((r) => [r.id, r.name])), [project.roles]);

  const rows: ResourceRow[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: ResourceRow[] = [];
    project.resources.forEach((res) => {
      const roleName = roleMap.get(res.roleId) ?? '';
      if (q && !res.name.toLowerCase().includes(q) && !roleName.toLowerCase().includes(q)) {
        return;
      }
      const stats = getResourceSummaryStats(res, project.allocations, taskMap);
      list.push({ kind: 'resource', resource: res, stats });
      if (res.expanded) {
        const allocs = project.allocations.filter((a) => a.resourceId === res.id);
        allocs.forEach((alloc) => {
          const t = taskMap.get(alloc.taskId);
          if (t) {
            list.push({ kind: 'assignment', resource: res, allocation: alloc, task: t });
          }
        });
      }
    });
    return list;
  }, [project.resources, project.allocations, searchQuery, roleMap, taskMap]);

  const { timelineStart, totalDays, totalWidth } = useMemo(() => {
    let minD = project.viewDate || today;
    let maxD = addCalendarDays(minD, 60);
    project.tasks.forEach((t) => {
      if (t.startDate < minD) minD = t.startDate;
      if (t.endDate > maxD) maxD = t.endDate;
    });
    let start = addCalendarDays(minD, -7);
    const dt = parseDateUTC(start);
    const dow = dt.getUTCDay();
    // Snap to Saturday (Iranian week start)
    const backToSat = (dow + 1) % 7;
    start = addCalendarDays(start, -backToSat);
    const end = addCalendarDays(maxD, 28);
    const span = Math.max(60, diffCalendarDays(start, end));
    return { timelineStart: start, totalDays: span, totalWidth: Math.round(span * dayWidth) };
  }, [project.tasks, project.viewDate, today, dayWidth]);

  const dayList = useMemo(() => {
    const arr: string[] = [];
    for (let i = 0; i < totalDays; i++) {
      arr.push(addCalendarDays(timelineStart, i));
    }
    return arr;
  }, [timelineStart, totalDays]);

  const { topSpans, bottomSpans } = useMemo(() => {
    const top: Array<{ key: string; label: string; left: number; width: number }> = [];
    const bottom: Array<{
      key: string;
      label: string;
      left: number;
      width: number;
      isWeekend: boolean;
      isHoliday: boolean;
    }> = [];

    dayList.forEach((dStr, i) => {
      const dt = parseDateUTC(dStr);
      const dow = dt.getUTCDay();
      const j = isoToJalali(dStr);
      const left = i * dayWidth;

      const tKey = `${j.jy}-${j.jm}`;
      const tLabel = `${getJalaliMonthName(j.jm)} ${toPersianDigits(j.jy)}`;
      const lastTop = top[top.length - 1];
      if (lastTop && lastTop.key === tKey) lastTop.width += dayWidth;
      else top.push({ key: tKey, label: tLabel, left, width: dayWidth });

      if (dayWidth >= 18) {
        const evt = getCalendarEvent(dStr, project.calendar);
        bottom.push({
          key: dStr,
          label:
            dayWidth >= 32
              ? `${PERSIAN_WEEKDAY_INITIALS[dow]} ${toPersianDigits(j.jd)}`
              : toPersianDigits(j.jd),
          left,
          width: dayWidth,
          isWeekend: isWeekendDay(dStr, project.calendar),
          isHoliday: evt?.type === 'HOLIDAY',
        });
      } else {
        const backToSat = (dow + 1) % 7;
        const sat = addCalendarDays(dStr, -backToSat);
        const wk = getJalaliWeekNumber(dStr);
        const bKey = `wk-${sat}`;
        const lastBot = bottom[bottom.length - 1];
        if (lastBot && lastBot.key === bKey) lastBot.width += dayWidth;
        else {
          bottom.push({
            key: bKey,
            label: `هـ${toPersianDigits(wk)}`,
            left,
            width: dayWidth,
            isWeekend: false,
            isHoliday: false,
          });
        }
      }
    });

    return { topSpans: top, bottomSpans: bottom };
  }, [dayList, dayWidth, project.calendar]);

  const syncLeft = (e: React.UIEvent<HTMLDivElement>) => {
    if (leftHeaderRef.current) leftHeaderRef.current.scrollLeft = e.currentTarget.scrollLeft;
    if (syncingRef.current) return;
    if (rightBodyRef.current) {
      syncingRef.current = true;
      rightBodyRef.current.scrollTop = e.currentTarget.scrollTop;
      requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
  };

  const syncRight = (e: React.UIEvent<HTMLDivElement>) => {
    if (rightHeaderRef.current) rightHeaderRef.current.scrollLeft = e.currentTarget.scrollLeft;
    if (syncingRef.current) return;
    if (leftBodyRef.current) {
      syncingRef.current = true;
      leftBodyRef.current.scrollTop = e.currentTarget.scrollTop;
      requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
  };

  const startSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      // In RTL flex layout, the resource table sits on the right side
      const pct = ((rect.right - ev.clientX) / rect.width) * 100;
      setSplitPercent(Math.max(25, Math.min(65, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const selectedIndex = project.resources.findIndex((r) => r.id === selectedResourceId);
  const contentHeight = Math.max(rows.length * GANTT_ROW_HEIGHT, 280);
  const todayX =
    today >= timelineStart && today <= addCalendarDays(timelineStart, totalDays)
      ? diffCalendarDays(timelineStart, today) * dayWidth
      : null;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white">
      {/* Resource Toolbar */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onAddResource}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-slate-600" />
            افزودن منبع
          </button>

          <button
            type="button"
            onClick={() => selectedResourceId !== null && onMoveResource(selectedResourceId, -1)}
            disabled={selectedIndex <= 0}
            title="انتقال منبع به بالا"
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => selectedResourceId !== null && onMoveResource(selectedResourceId, 1)}
            disabled={selectedIndex < 0 || selectedIndex >= project.resources.length - 1}
            title="انتقال منبع به پایین"
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowDown className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => selectedResourceId !== null && onOpenResourceModal(selectedResourceId)}
            disabled={selectedResourceId === null}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-35 disabled:pointer-events-none rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            مشخصات
          </button>

          <button
            type="button"
            onClick={() => {
              if (selectedResourceId !== null) {
                onDeleteResource(selectedResourceId);
                setSelectedResourceId(null);
              }
            }}
            disabled={selectedResourceId === null}
            title="حذف منبع انتخاب‌شده"
            className="p-1.5 rounded-md text-slate-600 hover:text-red-700 hover:bg-red-50 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Clean Unboxed Load Legend */}
          <div className="hidden lg:flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-200 border border-sky-400" />
              تخصیص عادی (≤۱۰۰٪)
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-200 border border-red-500" />
              بار اضافی (&gt;۱۰۰٪)
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400" />
              مرخصی / غیرکاری
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی منابع..."
              className="w-44 pr-8 pl-7 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center bg-white border border-slate-200 rounded-md overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(5, project.zoomLevel + 1))}
              disabled={project.zoomLevel >= 5}
              title="کوچک‌نمایی"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-medium text-slate-700 border-x border-slate-200 whitespace-nowrap">
              {zoomSpec.label}
            </span>
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(0, project.zoomLevel - 1))}
              disabled={project.zoomLevel <= 0}
              title="بزرگ‌نمایی"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Split-pane Resource Table + Load Heatmap */}
      <div ref={containerRef} className="flex-1 flex min-h-0 overflow-hidden">
        {/* Right in RTL: Resource Table */}
        <div style={{ width: `${splitPercent}%` }} className="h-full min-w-[260px] flex flex-col bg-white">
          <div
            ref={leftHeaderRef}
            className="overflow-hidden border-b border-slate-200 bg-slate-50 shrink-0"
            style={{ height: GANTT_HEADER_HEIGHT }}
          >
            <div className="flex items-stretch h-full min-w-[540px]">
              <div className="w-48 px-3 flex items-center border-l border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                منبع / فعالیت
              </div>
              <div className="w-32 px-2.5 flex items-center border-l border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                نقش پیش‌فرض
              </div>
              <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                نرخ روزانه
              </div>
              <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                نفر-روز
              </div>
              <div className="w-24 px-2.5 flex items-center justify-end border-l border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                هزینه کل
              </div>
              <div className="w-8 shrink-0" />
            </div>
          </div>

          <div ref={leftBodyRef} onScroll={syncLeft} className="flex-1 overflow-auto min-h-0">
            <div className="min-w-[540px]">
              {rows.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-xs text-slate-500 mb-3">
                    هیچ منبعی در این پروژه تعریف نشده است.
                  </p>
                  <button
                    type="button"
                    onClick={onAddResource}
                    className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
                  >
                    افزودن اولین منبع
                  </button>
                </div>
              ) : (
                rows.map((row) => {
                  if (row.kind === 'resource') {
                    const isSel = selectedResourceId === row.resource.id;
                    return (
                      <div
                        key={`res-${row.resource.id}`}
                        style={{ height: GANTT_ROW_HEIGHT }}
                        onClick={() => setSelectedResourceId(row.resource.id)}
                        onDoubleClick={() => onOpenResourceModal(row.resource.id)}
                        className={`group flex items-stretch border-b cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-amber-100 border-b-amber-300 ring-1 ring-inset ring-amber-400/80 shadow-[inset_-4px_0_0_0_#d97706]'
                            : 'border-slate-100 hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-48 px-2.5 flex items-center gap-1.5 border-l border-slate-100 shrink-0 overflow-hidden">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleResourceExpanded(row.resource.id);
                            }}
                            aria-label={row.resource.expanded ? 'بستن جزئیات' : 'نمایش تخصیص‌ها'}
                            className="w-4 h-4 flex items-center justify-center rounded hover:bg-slate-200 text-slate-500 shrink-0 cursor-pointer"
                          >
                            {row.resource.expanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronLeft className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {row.resource.name}
                          </span>
                        </div>
                        <div className="w-32 px-2.5 flex items-center border-l border-slate-100 text-xs text-slate-600 shrink-0 truncate">
                          {roleMap.get(row.resource.roleId) ?? 'نامشخص'}
                        </div>
                        <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-100 text-xs font-mono-num text-slate-700 shrink-0">
                          {formatPersianNumber(row.resource.standardRate)}
                        </div>
                        <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-100 text-xs font-mono-num text-slate-700 shrink-0 whitespace-nowrap">
                          {formatPersianNumber(row.stats.totalLoadDays, 1)} روز
                        </div>
                        <div className="w-24 px-2.5 flex items-center justify-end border-l border-slate-100 text-xs font-mono-num text-slate-800 font-medium shrink-0">
                          {formatPersianNumber(row.stats.totalCost)}
                        </div>
                        <div className="w-8 flex items-center justify-center shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenResourceModal(row.resource.id);
                            }}
                            title="مشخصات منبع"
                            className="p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-900 cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // Assignment sub-row
                  return (
                    <div
                      key={`alloc-${row.allocation.id}`}
                      style={{ height: GANTT_ROW_HEIGHT }}
                      onDoubleClick={() => onOpenTaskModal(row.task.id)}
                      className="flex items-stretch border-b border-slate-100 bg-slate-50/50 hover:bg-slate-100/70 cursor-pointer"
                    >
                      <div className="w-48 pr-8 pl-2.5 flex items-center border-l border-slate-100 shrink-0 overflow-hidden">
                        <span className="text-xs text-slate-700 truncate" title={row.task.name}>
                          {toPersianDigits(row.task.outlineNumber)} {row.task.name}
                        </span>
                      </div>
                      <div className="w-32 px-2.5 flex items-center border-l border-slate-100 text-[11px] text-slate-500 shrink-0 truncate">
                        {row.allocation.responsible ? 'هماهنگ‌کننده' : 'تخصیص‌یافته'}
                      </div>
                      <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-100 text-xs font-mono-num text-slate-600 shrink-0">
                        {toPersianDigits(row.allocation.load)}٪
                      </div>
                      <div className="w-20 px-2.5 flex items-center justify-end border-l border-slate-100 text-xs font-mono-num text-slate-600 shrink-0 whitespace-nowrap">
                        {toPersianDigits(row.task.duration)} روز
                      </div>
                      <div className="w-24 px-2.5 flex items-center justify-end border-l border-slate-100 text-[11px] font-mono-num text-slate-500 shrink-0 truncate">
                        {formatJalaliShort(row.task.startDate)}
                      </div>
                      <div className="w-8 shrink-0" />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Splitter */}
        <div
          onMouseDown={startSplitDrag}
          title="برای تغییر عرض جدول بکشید"
          className="w-1.5 bg-slate-200 hover:bg-amber-400 cursor-col-resize shrink-0 transition-colors"
        />

        {/* Left in RTL: Resource Load Heatmap Grid (LTR coordinate container) */}
        <div dir="ltr" className="flex-1 h-full min-w-[300px] flex flex-col bg-white">
          <div
            ref={rightHeaderRef}
            className="overflow-hidden border-b border-slate-200 bg-slate-50 shrink-0"
            style={{ height: GANTT_HEADER_HEIGHT }}
          >
            <div className="relative h-full" style={{ width: totalWidth }}>
              <div className="relative h-[26px] border-b border-slate-200/80">
                {topSpans.map((span) => (
                  <div
                    key={span.key}
                    dir="rtl"
                    style={{ left: span.left, width: span.width }}
                    className="absolute top-0 bottom-0 border-r border-slate-200 px-2 flex items-center text-[11px] font-semibold text-slate-700 overflow-hidden whitespace-nowrap"
                  >
                    <span className="truncate">{span.label}</span>
                  </div>
                ))}
              </div>
              <div className="relative h-[26px]">
                {bottomSpans.map((span) => (
                  <div
                    key={span.key}
                    dir="rtl"
                    style={{ left: span.left, width: span.width }}
                    className={`absolute top-0 bottom-0 border-r border-slate-200/70 flex items-center justify-center text-[11px] font-mono-num ${
                      span.isHoliday
                        ? 'bg-red-50 text-red-700'
                        : span.isWeekend
                          ? 'bg-slate-100 text-slate-400'
                          : 'text-slate-600'
                    }`}
                  >
                    {span.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div ref={rightBodyRef} onScroll={syncRight} className="flex-1 overflow-auto min-h-0 relative">
            <div className="relative" style={{ width: totalWidth, height: contentHeight }}>
              {/* Background weekend/holiday columns */}
              {dayList.map((dStr, i) => {
                const evt = getCalendarEvent(dStr, project.calendar);
                const wknd = isWeekendDay(dStr, project.calendar);
                if (!wknd && evt?.type !== 'HOLIDAY') return null;
                return (
                  <div
                    key={`bg-${dStr}`}
                    style={{ left: i * dayWidth, width: dayWidth }}
                    className={`absolute top-0 bottom-0 pointer-events-none ${
                      evt?.type === 'HOLIDAY' ? 'bg-red-50/70' : 'bg-slate-100/75'
                    }`}
                  />
                );
              })}

              {/* Today vertical line */}
              {todayX !== null && (
                <div
                  style={{ left: todayX }}
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-500/80 z-10 pointer-events-none"
                />
              )}

              {/* Resource Load & Assignment Rows */}
              {rows.map((row, rowIdx) => {
                const top = rowIdx * GANTT_ROW_HEIGHT;
                if (row.kind === 'assignment') {
                  const startX = diffCalendarDays(timelineStart, row.task.startDate) * dayWidth;
                  const endX = diffCalendarDays(timelineStart, row.task.endDate) * dayWidth;
                  const barW = Math.max(8, endX - startX);
                  return (
                    <div
                      key={`r-alloc-${row.allocation.id}`}
                      style={{ top, height: GANTT_ROW_HEIGHT }}
                      className="absolute left-0 right-0 border-b border-slate-100 bg-slate-50/30"
                    >
                      <div
                        dir="rtl"
                        style={{ left: startX, width: barW }}
                        onDoubleClick={() => onOpenTaskModal(row.task.id)}
                        title={`${row.task.name}: ${toPersianDigits(row.allocation.load)}٪ بار کاری`}
                        className="absolute top-[10px] h-[18px] bg-slate-700 text-white rounded-xs px-1.5 flex items-center text-[10px] font-mono-num truncate cursor-pointer"
                      >
                        {toPersianDigits(row.allocation.load)}٪ · {row.task.name}
                      </div>
                    </div>
                  );
                }

                // Resource row: compute load bars per day
                const res = row.resource;
                return (
                  <div
                    key={`r-heat-${res.id}`}
                    style={{ top, height: GANTT_ROW_HEIGHT }}
                    className={`absolute left-0 right-0 border-b ${
                      selectedResourceId === res.id
                        ? 'bg-amber-100/80 border-amber-300'
                        : 'border-slate-100'
                    }`}
                  >
                    {dayList.map((dStr, i) => {
                      const isDayOff = res.daysOff.some((off) => dStr >= off.start && dStr <= off.end);
                      if (isDayOff) {
                        return (
                          <div
                            key={`${res.id}-${dStr}`}
                            style={{ left: i * dayWidth, width: dayWidth }}
                            title={`${res.name}: مرخصی / روز غیرکاری`}
                            className="absolute top-[6px] bottom-[6px] bg-amber-100/80 border-x border-amber-300/60"
                          />
                        );
                      }

                      const { totalLoad, items } = getResourceDailyLoad(
                        res,
                        dStr,
                        project.allocations,
                        taskMap,
                        project.calendar
                      );
                      if (totalLoad === 0) return null;

                      const overloaded = totalLoad > 100;
                      const tip = `${res.name} · ${formatJalaliShort(dStr)}\nبار کل: ${toPersianDigits(totalLoad)}٪\n${items
                        .map((it) => `• ${it.task.name} (${toPersianDigits(it.load)}٪)`)
                        .join('\n')}`;

                      return (
                        <div
                          key={`${res.id}-${dStr}`}
                          style={{ left: i * dayWidth + 1, width: Math.max(4, dayWidth - 2) }}
                          title={tip}
                          className={`absolute top-[6px] bottom-[6px] rounded-xs border flex items-center justify-center text-[10px] font-mono-num select-none ${
                            overloaded
                              ? 'bg-red-100 border-red-400 text-red-800 font-semibold'
                              : 'bg-sky-100 border-sky-300 text-sky-900'
                          }`}
                        >
                          {dayWidth >= 24 ? `${toPersianDigits(Math.round(totalLoad))}٪` : overloaded ? '!' : ''}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
