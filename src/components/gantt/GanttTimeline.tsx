import React, { useMemo, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  addCalendarDays,
  addWorkingDays,
  countWorkingDays,
  diffCalendarDays,
  findClosestWorkingDay,
  formatShortDate,
  getCalendarEvent,
  isWeekendDay,
  parseDateUTC,
  todayISO,
  ZOOM_LEVELS,
} from '../../engine/calendar';
import {
  formatJalaliDayMonth,
  getJalaliMonthName,
  getJalaliQuarterIndex,
  getJalaliSeasonName,
  getJalaliWeekNumber,
  isoToJalali,
  PERSIAN_WEEKDAY_INITIALS,
  toPersianDigits,
} from '../../engine/jalali';
import {
  Baseline,
  ConstraintType,
  HumanResource,
  ProjectCalendar,
  ProjectMode,
  ResourceAllocation,
  TaskDependency,
  TaskItem,
} from '../../types/gantt';
import { GANTT_HEADER_HEIGHT, GANTT_ROW_HEIGHT } from './TaskTable';

interface GanttTimelineProps {
  projectMode: ProjectMode;
  tasks: TaskItem[];
  allTasks: TaskItem[];
  dependencies: TaskDependency[];
  allocations: ResourceAllocation[];
  resources: HumanResource[];
  calendar: ProjectCalendar;
  zoomLevel: number;
  criticalPathEnabled: boolean;
  baselines: Baseline[];
  activeBaselineId: string | null;
  selectedIds: number[];
  viewDate: string;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  onBodyScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  onSelectTask: (taskId: number, mode: 'single' | 'toggle' | 'range') => void;
  onUpdateTask: (taskId: number, patch: Partial<TaskItem>) => void;
  onOpenTaskModal: (taskId: number) => void;
  onAddDependency: (predId: number, succId: number) => void;
  onUpdateDependency: (depId: string, patch: Partial<TaskDependency>) => void;
  onDeleteDependency: (depId: string) => void;
}

interface DragState {
  kind: 'move' | 'resize-start' | 'resize-end' | 'connect';
  taskId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  deltaDays: number;
  hoverTargetId: number | null;
}

interface HeaderSpan {
  key: string;
  label: string;
  left: number;
  width: number;
  isWeekend?: boolean;
  isHoliday?: boolean;
}

export const GanttTimeline: React.FC<GanttTimelineProps> = ({
  projectMode,
  tasks,
  allTasks,
  dependencies,
  allocations,
  resources,
  calendar,
  zoomLevel,
  criticalPathEnabled,
  baselines,
  activeBaselineId,
  selectedIds,
  viewDate,
  bodyRef,
  onBodyScroll,
  onSelectTask,
  onUpdateTask,
  onOpenTaskModal,
  onAddDependency,
  onUpdateDependency,
  onDeleteDependency,
}) => {
  const isSimple = projectMode === 'simple';
  const headerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoveredTaskId, setHoveredTaskId] = useState<number | null>(null);
  const [selectedDepId, setSelectedDepId] = useState<string | null>(null);

  const zoomSpec = ZOOM_LEVELS[zoomLevel] ?? ZOOM_LEVELS[2];
  const dayWidth = zoomSpec.dayWidthPx;
  const today = todayISO();
  const activeBaseline = baselines.find((b) => b.id === activeBaselineId) ?? null;

  const { timelineStart, totalDays, totalWidth } = useMemo(() => {
    let minD = viewDate || today;
    let maxD = addCalendarDays(minD, 60);

    allTasks.forEach((t) => {
      if (t.startDate < minD) minD = t.startDate;
      if (t.endDate > maxD) maxD = t.endDate;
    });
    if (activeBaseline) {
      Object.values(activeBaseline.tasks).forEach((bt) => {
        if (bt.startDate < minD) minD = bt.startDate;
        if (bt.endDate > maxD) maxD = bt.endDate;
      });
    }

    // Pad start & end and snap start to Saturday (start of Iranian week)
    let start = addCalendarDays(minD, -14);
    const dt = parseDateUTC(start);
    const dow = dt.getUTCDay(); // 0=Sun .. 6=Sat
    const backToSat = (dow + 1) % 7;
    start = addCalendarDays(start, -backToSat);

    const end = addCalendarDays(maxD, 35);
    const span = Math.max(90, diffCalendarDays(start, end));
    return {
      timelineStart: start,
      totalDays: span,
      totalWidth: Math.round(span * dayWidth),
    };
  }, [allTasks, activeBaseline, viewDate, today, dayWidth]);

  const xForDate = (dateStr: string) => diffCalendarDays(timelineStart, dateStr) * dayWidth;

  // Build 2-tier Jalali (Shamsi) header spans + day grid markers
  const { topSpans, bottomSpans, shadedDays } = useMemo(() => {
    const top: HeaderSpan[] = [];
    const bottom: HeaderSpan[] = [];
    const shaded: Array<{ left: number; width: number; kind: 'weekend' | 'holiday' | 'workingOverride' }> = [];

    const getTopKeyAndLabel = (dStr: string) => {
      const { jy, jm } = isoToJalali(dStr);
      if (zoomSpec.topUnit === 'year') {
        return { key: `${jy}`, label: `سال ${toPersianDigits(jy)}` };
      }
      if (zoomSpec.topUnit === 'quarter') {
        const qIdx = getJalaliQuarterIndex(jm);
        return {
          key: `${jy}-Q${qIdx}`,
          label: `${getJalaliSeasonName(jm)} ${toPersianDigits(jy)}`,
        };
      }
      if (zoomSpec.topUnit === 'week') {
        const wk = getJalaliWeekNumber(dStr);
        const dt = parseDateUTC(dStr);
        const satStart = addCalendarDays(dStr, -((dt.getUTCDay() + 1) % 7));
        return {
          key: `top-wk-${satStart}`,
          label: `هفته ${toPersianDigits(wk)} · ${getJalaliMonthName(jm)} ${toPersianDigits(jy)}`,
        };
      }
      return {
        key: `${jy}-${jm}`,
        label: `${getJalaliMonthName(jm)} ${toPersianDigits(jy)}`,
      };
    };

    const getBottomKeyAndLabel = (dStr: string) => {
      const { jy, jm, jd } = isoToJalali(dStr);
      const dt = parseDateUTC(dStr);
      const dow = dt.getUTCDay();
      if (zoomSpec.bottomUnit === 'month') {
        return { key: `${jy}-${jm}`, label: getJalaliMonthName(jm) };
      }
      if (zoomSpec.bottomUnit === 'week') {
        const satOffset = -((dow + 1) % 7);
        const sat = addCalendarDays(dStr, satOffset);
        const wk = getJalaliWeekNumber(dStr);
        return {
          key: `wk-${sat}`,
          label:
            dayWidth >= 11
              ? `هفته ${toPersianDigits(wk)} (${formatJalaliDayMonth(sat)})`
              : `هـ ${toPersianDigits(wk)}`,
        };
      }
      return {
        key: dStr,
        label:
          dayWidth >= 42
            ? `${PERSIAN_WEEKDAY_INITIALS[dow]} ${toPersianDigits(jd)}`
            : toPersianDigits(jd),
      };
    };

    for (let i = 0; i < totalDays; i++) {
      const dStr = addCalendarDays(timelineStart, i);
      const left = i * dayWidth;

      const tInfo = getTopKeyAndLabel(dStr);
      const lastTop = top[top.length - 1];
      if (lastTop && lastTop.key === tInfo.key) {
        lastTop.width += dayWidth;
      } else {
        top.push({ key: tInfo.key, label: tInfo.label, left, width: dayWidth });
      }

      const bInfo = getBottomKeyAndLabel(dStr);
      const lastBot = bottom[bottom.length - 1];
      if (lastBot && lastBot.key === bInfo.key) {
        lastBot.width += dayWidth;
      } else {
        const weekend = zoomSpec.bottomUnit === 'day' && isWeekendDay(dStr, calendar);
        const evt = zoomSpec.bottomUnit === 'day' ? getCalendarEvent(dStr, calendar) : null;
        bottom.push({
          key: bInfo.key,
          label: bInfo.label,
          left,
          width: dayWidth,
          isWeekend: weekend,
          isHoliday: evt?.type === 'HOLIDAY',
        });
      }

      if (dayWidth >= 5) {
        const evt = getCalendarEvent(dStr, calendar);
        if (evt?.type === 'HOLIDAY') {
          shaded.push({ left, width: dayWidth, kind: 'holiday' });
        } else if (evt?.type === 'WORKING_DAY') {
          shaded.push({ left, width: dayWidth, kind: 'workingOverride' });
        } else if (isWeekendDay(dStr, calendar)) {
          shaded.push({ left, width: dayWidth, kind: 'weekend' });
        }
      }
    }

    return { topSpans: top, bottomSpans: bottom, shadedDays: shaded };
  }, [timelineStart, totalDays, dayWidth, zoomSpec, calendar]);

  const syncHeaderScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (headerRef.current) {
      headerRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
    onBodyScroll(e);
  };

  const resourceMap = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleIndexById = useMemo(() => {
    const map = new Map<number, number>();
    tasks.forEach((t, idx) => map.set(t.id, idx));
    return map;
  }, [tasks]);
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  // Active hover / move / resize vertical guide & temporary overlap computation
  const activeGuide = useMemo(() => {
    const targetId =
      drag && (drag.kind === 'move' || drag.kind === 'resize-start' || drag.kind === 'resize-end')
        ? drag.taskId
        : !drag
          ? hoveredTaskId
          : null;
    if (targetId === null) return null;
    const rowIdx = visibleIndexById.get(targetId);
    if (rowIdx === undefined) return null;
    const task = tasks[rowIdx];
    if (!task) return null;

    let startDate = task.startDate;
    let endDate = task.endDate;
    let displayEndDate = task.displayEndDate;
    let duration = task.duration;
    let deltaDays = 0;
    let mode: 'hover' | 'move' | 'resize' = 'hover';

    if (drag && drag.taskId === task.id && drag.kind === 'move') {
      mode = 'move';
      if (drag.deltaDays !== 0) {
        startDate = findClosestWorkingDay(
          addCalendarDays(task.startDate, drag.deltaDays),
          calendar,
          drag.deltaDays >= 0 ? 1 : -1
        );
      }
      endDate = task.isMilestone
        ? startDate
        : addWorkingDays(startDate, Math.max(1, task.duration), calendar);
      displayEndDate = task.isMilestone ? startDate : addCalendarDays(endDate, -1);
      deltaDays = diffCalendarDays(task.startDate, startDate);
    } else if (drag && drag.taskId === task.id && drag.kind === 'resize-end' && !task.isMilestone) {
      mode = 'resize';
      duration = Math.max(1, task.duration + drag.deltaDays);
      endDate = addWorkingDays(startDate, duration, calendar);
      displayEndDate = addCalendarDays(endDate, -1);
      deltaDays = duration - task.duration;
    } else if (drag && drag.taskId === task.id && drag.kind === 'resize-start' && !task.isMilestone) {
      mode = 'resize';
      let candidateStart = task.startDate;
      if (drag.deltaDays !== 0) {
        candidateStart = findClosestWorkingDay(
          addCalendarDays(task.startDate, drag.deltaDays),
          calendar,
          drag.deltaDays >= 0 ? 1 : -1
        );
      }
      if (candidateStart > task.displayEndDate) {
        candidateStart = task.displayEndDate;
      }
      startDate = candidateStart;
      duration = Math.max(1, countWorkingDays(startDate, task.endDate, calendar));
      endDate = task.endDate;
      displayEndDate = task.displayEndDate;
      deltaDays = duration - task.duration;
    }

    const startX = xForDate(startDate);
    const endX = task.isMilestone ? startX : Math.max(startX + 10, xForDate(endDate));

    const overlaps: Array<{
      taskId: number;
      taskName: string;
      rowIdx: number;
      ovStartDate: string;
      ovEndDate: string;
      ovDisplayEndDate: string;
      ovStartX: number;
      ovEndX: number;
      ovDays: number;
    }> = [];

    if (!task.isSummary && !task.isMilestone) {
      tasks.forEach((other, otherIdx) => {
        if (other.id === task.id || other.isSummary || other.isMilestone) return;
        if (startDate < other.endDate && other.startDate < endDate) {
          const ovStartDate = startDate > other.startDate ? startDate : other.startDate;
          const ovEndDate = endDate < other.endDate ? endDate : other.endDate;
          const ovDays = diffCalendarDays(ovStartDate, ovEndDate);
          if (ovDays > 0) {
            overlaps.push({
              taskId: other.id,
              taskName: other.name,
              rowIdx: otherIdx,
              ovStartDate,
              ovEndDate,
              ovDisplayEndDate: addCalendarDays(ovEndDate, -1),
              ovStartX: xForDate(ovStartDate),
              ovEndX: xForDate(ovEndDate),
              ovDays,
            });
          }
        }
      });
    }

    return {
      task,
      rowIdx,
      mode,
      startDate,
      endDate,
      displayEndDate,
      duration,
      deltaDays,
      startX,
      endX,
      overlaps,
    };
  }, [drag, hoveredTaskId, tasks, visibleIndexById, calendar, timelineStart, dayWidth]);

  // Drag handlers
  const handleStartDrag = (
    e: React.MouseEvent,
    kind: DragState['kind'],
    task: TaskItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedDepId(null);
    const mode = e.shiftKey ? 'range' : e.metaKey || e.ctrlKey ? 'toggle' : 'single';
    onSelectTask(task.id, mode);
    const initial: DragState = {
      kind,
      taskId: task.id,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      deltaDays: 0,
      hoverTargetId: null,
    };
    setDrag(initial);

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - initial.startX;
      const deltaDays = Math.round(dx / dayWidth);

      let hoverTargetId: number | null = null;
      if (kind === 'connect' && bodyRef.current) {
        const rect = bodyRef.current.getBoundingClientRect();
        const relY = ev.clientY - rect.top + bodyRef.current.scrollTop;
        const rowIdx = Math.floor(relY / GANTT_ROW_HEIGHT);
        if (rowIdx >= 0 && rowIdx < tasks.length && tasks[rowIdx].id !== task.id) {
          hoverTargetId = tasks[rowIdx].id;
        }
      }

      setDrag({
        ...initial,
        currentX: ev.clientX,
        currentY: ev.clientY,
        deltaDays,
        hoverTargetId,
      });
    };

    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);

      const dx = ev.clientX - initial.startX;
      const deltaDays = Math.round(dx / dayWidth);

      if (kind === 'move' && deltaDays !== 0) {
        const targetDate = findClosestWorkingDay(
          addCalendarDays(task.startDate, deltaDays),
          calendar,
          deltaDays >= 0 ? 1 : -1
        );
        if (targetDate !== task.startDate) {
          onUpdateTask(task.id, { startDate: targetDate });
        }
      } else if (kind === 'resize-end' && deltaDays !== 0 && !task.isMilestone) {
        const nextDur = Math.max(1, task.duration + deltaDays);
        if (nextDur !== task.duration) {
          onUpdateTask(task.id, { duration: nextDur });
        }
      } else if (kind === 'resize-start' && deltaDays !== 0 && !task.isMilestone) {
        let candidateStart = findClosestWorkingDay(
          addCalendarDays(task.startDate, deltaDays),
          calendar,
          deltaDays >= 0 ? 1 : -1
        );
        if (candidateStart > task.displayEndDate) {
          candidateStart = task.displayEndDate;
        }
        const nextDur = Math.max(1, countWorkingDays(candidateStart, task.endDate, calendar));
        if (candidateStart !== task.startDate || nextDur !== task.duration) {
          onUpdateTask(task.id, { startDate: candidateStart, duration: nextDur });
        }
      } else if (kind === 'connect' && bodyRef.current) {
        const rect = bodyRef.current.getBoundingClientRect();
        const relY = ev.clientY - rect.top + bodyRef.current.scrollTop;
        const rowIdx = Math.floor(relY / GANTT_ROW_HEIGHT);
        if (rowIdx >= 0 && rowIdx < tasks.length) {
          const targetTask = tasks[rowIdx];
          if (targetTask.id !== task.id) {
            onAddDependency(task.id, targetTask.id);
          }
        }
      }
      setDrag(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const todayX =
    today >= timelineStart && today <= addCalendarDays(timelineStart, totalDays)
      ? xForDate(today)
      : null;

  const contentHeight = Math.max(tasks.length * GANTT_ROW_HEIGHT, 320);

  // Dependency paths
  const depPaths = useMemo(() => {
    return dependencies
      .map((dep) => {
        const predIdx = visibleIndexById.get(dep.predecessorId);
        const succIdx = visibleIndexById.get(dep.successorId);
        if (predIdx === undefined || succIdx === undefined) return null;
        const pred = taskMap.get(dep.predecessorId)!;
        const succ = taskMap.get(dep.successorId)!;

        const pStart = xForDate(pred.startDate);
        const pEnd = pred.isMilestone ? pStart + 6 : Math.max(pStart + 8, xForDate(pred.endDate));
        const sStart = xForDate(succ.startDate) - (succ.isMilestone ? 6 : 0);
        const sEnd = succ.isMilestone ? xForDate(succ.startDate) + 6 : Math.max(sStart + 8, xForDate(succ.endDate));

        const x1 = dep.type === 'SS' || dep.type === 'SF' ? pStart : pEnd;
        const x2 = dep.type === 'FF' || dep.type === 'SF' ? sEnd : sStart;
        const y1 = predIdx * GANTT_ROW_HEIGHT + GANTT_ROW_HEIGHT / 2;
        const y2 = succIdx * GANTT_ROW_HEIGHT + GANTT_ROW_HEIGHT / 2;

        const dir = y2 >= y1 ? 1 : -1;
        const pad = 10;
        let pathD = '';

        if (dep.type === 'FS' || dep.type === 'SS') {
          if (x2 >= x1 + pad) {
            const midX = x1 + pad;
            pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
          } else {
            const detourY = y1 + dir * (GANTT_ROW_HEIGHT / 2);
            pathD = `M ${x1} ${y1} L ${x1 + pad} ${y1} L ${x1 + pad} ${detourY} L ${x2 - pad} ${detourY} L ${x2 - pad} ${y2} L ${x2} ${y2}`;
          }
        } else {
          const rightTurn = Math.max(x1, x2) + pad;
          pathD = `M ${x1} ${y1} L ${rightTurn} ${y1} L ${rightTurn} ${y2} L ${x2} ${y2}`;
        }

        const isCritEdge = criticalPathEnabled && pred.isCritical && succ.isCritical;
        return {
          dep,
          pred,
          succ,
          pathD,
          midX: (x1 + x2) / 2,
          midY: (y1 + y2) / 2,
          isCritEdge,
        };
      })
      .filter(Boolean) as Array<{
      dep: TaskDependency;
      pred: TaskItem;
      succ: TaskItem;
      pathD: string;
      midX: number;
      midY: number;
      isCritEdge: boolean;
    }>;
  }, [dependencies, visibleIndexById, taskMap, criticalPathEnabled, timelineStart, dayWidth]);

  const selectedDep = depPaths.find((d) => d.dep.id === selectedDepId) ?? null;

  return (
    <div dir="ltr" className="flex flex-col h-full bg-white select-none min-w-0 relative">
      {/* Timeline 2-Tier Header */}
      <div
        ref={headerRef}
        className="overflow-hidden border-b-2 border-sky-300 bg-sky-200/70 shrink-0"
        style={{ height: GANTT_HEADER_HEIGHT }}
      >
        <div className="relative h-full" style={{ width: totalWidth }}>
          {/* Top Tier (26px) */}
          <div className="relative h-[26px] border-b border-sky-300/90">
            {topSpans.map((span) => (
              <div
                key={span.key}
                dir="rtl"
                style={{ left: span.left, width: span.width }}
                className="absolute top-0 bottom-0 border-r border-sky-300 px-2 flex items-center text-[11px] font-semibold text-slate-800 overflow-hidden whitespace-nowrap"
              >
                <span className="truncate">{span.label}</span>
              </div>
            ))}
          </div>

          {/* Bottom Tier (26px) */}
          <div className="relative h-[26px]">
            {bottomSpans.map((span) => {
              const isDayCell = zoomSpec.bottomUnit === 'day';
              const isGuideStart = isDayCell && activeGuide?.startDate === span.key;
              const isGuideEnd =
                isDayCell &&
                activeGuide &&
                !activeGuide.task.isMilestone &&
                activeGuide.displayEndDate === span.key;
              const isInOverlap =
                isDayCell &&
                activeGuide?.overlaps.some(
                  (ov) => span.key >= ov.ovStartDate && span.key < ov.ovEndDate
                );

              return (
                <div
                  key={span.key}
                  dir="rtl"
                  style={{ left: span.left, width: span.width }}
                  className={`absolute top-0 bottom-0 border-r border-sky-300/80 flex items-center justify-center font-mono-num whitespace-nowrap transition-colors ${
                    isGuideStart || isGuideEnd
                      ? activeGuide?.mode === 'hover'
                        ? 'bg-sky-600 text-white font-bold z-10'
                        : 'bg-amber-600 text-white font-bold z-10'
                      : isInOverlap
                        ? 'bg-rose-200/85 text-rose-900 font-semibold'
                        : span.isHoliday
                          ? 'bg-red-50 text-red-700 font-medium'
                          : span.isWeekend
                            ? 'bg-slate-200/60 text-slate-500'
                            : 'text-slate-700'
                  }`}
                >
                  <span
                    className={
                      isDayCell
                        ? dayWidth < 26
                          ? 'text-[10px] leading-none'
                          : 'text-[11px] leading-none'
                        : 'truncate px-1 text-[11px]'
                    }
                  >
                    {span.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Temporary Header Vertical Guide Lines & Date Badges on Hover / Drag / Overlap */}
          {activeGuide && (
            <>
              {activeGuide.overlaps.map((ov) => (
                <div
                  key={`hdr-ov-${ov.taskId}`}
                  style={{
                    left: ov.ovStartX,
                    width: Math.max(2, ov.ovEndX - ov.ovStartX),
                  }}
                  className="absolute top-0 bottom-0 border-x-[1.5px] border-dotted border-rose-500/85 bg-rose-400/15 pointer-events-none z-20"
                />
              ))}

              <div
                style={{ left: activeGuide.startX }}
                className={`absolute top-0 bottom-0 border-l-2 border-dashed pointer-events-none z-30 ${
                  activeGuide.mode === 'hover' ? 'border-sky-600' : 'border-amber-600'
                }`}
              >
                <span
                  dir="rtl"
                  className={`absolute top-0.5 right-1 px-1.5 py-0.5 text-[9px] font-semibold text-white rounded-xs shadow-xs whitespace-nowrap ${
                    activeGuide.mode === 'hover' ? 'bg-sky-700' : 'bg-amber-600'
                  }`}
                >
                  شروع: {formatJalaliDayMonth(activeGuide.startDate)}
                </span>
              </div>

              {!activeGuide.task.isMilestone && (
                <div
                  style={{ left: activeGuide.endX }}
                  className={`absolute top-0 bottom-0 border-l-2 border-dashed pointer-events-none z-30 ${
                    activeGuide.mode === 'hover' ? 'border-sky-600' : 'border-amber-600'
                  }`}
                >
                  <span
                    dir="rtl"
                    className={`absolute top-0.5 left-1 px-1.5 py-0.5 text-[9px] font-semibold text-white rounded-xs shadow-xs whitespace-nowrap ${
                      activeGuide.mode === 'hover' ? 'bg-sky-700' : 'bg-amber-600'
                    }`}
                  >
                    پایان: {formatJalaliDayMonth(activeGuide.displayEndDate)}
                  </span>
                </div>
              )}
            </>
          )}

          {todayX !== null && (
            <div
              style={{ left: todayX }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-600 z-10 pointer-events-none"
            />
          )}
        </div>
      </div>

      {/* Timeline Body */}
      <div
        ref={bodyRef}
        onScroll={syncHeaderScroll}
        onClick={() => setSelectedDepId(null)}
        className="flex-1 overflow-auto min-h-0 relative"
      >
        <div className="relative" style={{ width: totalWidth, height: contentHeight }}>
          {/* Non-working days / weekends / holidays background */}
          {shadedDays.map((s, idx) => (
            <div
              key={idx}
              style={{ left: s.left, width: s.width }}
              className={`absolute top-0 bottom-0 pointer-events-none ${
                s.kind === 'holiday'
                  ? 'bg-red-50/70'
                  : s.kind === 'workingOverride'
                    ? 'bg-emerald-50/50'
                    : 'bg-slate-100/75'
              }`}
            />
          ))}

          {/* Vertical gridlines */}
          {bottomSpans.map((span) => (
            <div
              key={`grid-${span.key}`}
              style={{ left: span.left + span.width }}
              className="absolute top-0 bottom-0 w-px bg-slate-300/65 pointer-events-none"
            />
          ))}

          {/* Horizontal row stripes */}
          {tasks.map((task, idx) => {
            const isSelected = selectedSet.has(task.id);
            const isDropTarget = drag?.kind === 'connect' && drag.hoverTargetId === task.id;
            return (
              <div
                key={`row-bg-${task.id}`}
                style={{ top: idx * GANTT_ROW_HEIGHT, height: GANTT_ROW_HEIGHT }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDepId(null);
                  const mode = e.shiftKey ? 'range' : e.metaKey || e.ctrlKey ? 'toggle' : 'single';
                  onSelectTask(task.id, mode);
                }}
                className={`absolute left-0 right-0 border-b transition-colors ${
                  isDropTarget
                    ? 'bg-amber-200/80 border-amber-400 ring-1 ring-inset ring-amber-500'
                    : isSelected
                      ? 'bg-amber-100/85 border-amber-400 ring-1 ring-inset ring-amber-300/80'
                      : task.isSummary
                        ? 'bg-slate-50/70 border-slate-300'
                        : 'border-slate-300/85'
                }`}
              />
            );
          })}

          {/* Temporary Vertical Dashed Guides (Hover / Move / Resize) & Overlap Dotted Guides */}
          {activeGuide && (
            <div className="absolute inset-0 pointer-events-none z-[15]">
              {/* Overlap dotted vertical spans reaching up to the top date header */}
              {activeGuide.overlaps.map((ov) => {
                const maxRow = Math.max(activeGuide.rowIdx, ov.rowIdx);
                const ovHeight = (maxRow + 1) * GANTT_ROW_HEIGHT;
                const ovWidth = Math.max(2, ov.ovEndX - ov.ovStartX);
                return (
                  <div
                    key={`body-ov-${ov.taskId}`}
                    style={{
                      left: ov.ovStartX,
                      top: 0,
                      width: ovWidth,
                      height: ovHeight,
                    }}
                    className="absolute border-x-[1.5px] border-dotted border-rose-500/80 bg-rose-400/12"
                  >
                    {ovWidth >= 40 && (
                      <span
                        dir="rtl"
                        className="sticky top-1 mx-auto block w-fit px-1.5 py-0.5 text-[9px] font-semibold bg-rose-600/90 text-white rounded-xs shadow-xs whitespace-nowrap"
                      >
                        همپوشانی {toPersianDigits(ov.ovDays)} روز
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Active Task Start Dashed Line up to top header */}
              <div
                style={{
                  left: activeGuide.startX,
                  top: 0,
                  height: (activeGuide.rowIdx + 1) * GANTT_ROW_HEIGHT,
                }}
                className={`absolute border-l-[1.5px] border-dashed ${
                  activeGuide.mode === 'hover' ? 'border-sky-600/85' : 'border-amber-600'
                }`}
              />

              {/* Active Task End Dashed Line up to top header */}
              {!activeGuide.task.isMilestone && (
                <div
                  style={{
                    left: activeGuide.endX,
                    top: 0,
                    height: (activeGuide.rowIdx + 1) * GANTT_ROW_HEIGHT,
                  }}
                  className={`absolute border-l-[1.5px] border-dashed ${
                    activeGuide.mode === 'hover' ? 'border-sky-600/85' : 'border-amber-600'
                  }`}
                />
              )}
            </div>
          )}

          {/* Today marker line */}
          {todayX !== null && (
            <div
              style={{ left: todayX }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-500/80 z-10 pointer-events-none"
            >
              <span
                dir="rtl"
                className="sticky top-1 ml-1 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-600 text-white rounded-xs shadow-xs"
              >
                امروز
              </span>
            </div>
          )}

          {/* SVG Dependency Arrows Layer */}
          <svg
            width={totalWidth}
            height={contentHeight}
            className="absolute inset-0 pointer-events-none z-10"
          >
            <defs>
              <marker
                id="gp-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
              </marker>
              <marker
                id="gp-arrow-crit"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#dc2626" />
              </marker>
              <marker
                id="gp-arrow-sel"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#d97706" />
              </marker>
            </defs>

            {depPaths.map(({ dep, pathD, isCritEdge }) => {
              const isDepSelected = selectedDepId === dep.id;
              const strokeColor = isDepSelected
                ? '#d97706'
                : isCritEdge
                  ? '#dc2626'
                  : '#64748b';
              const marker = isDepSelected
                ? 'url(#gp-arrow-sel)'
                : isCritEdge
                  ? 'url(#gp-arrow-crit)'
                  : 'url(#gp-arrow)';

              return (
                <g key={dep.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isDepSelected ? 2.2 : isCritEdge ? 1.8 : 1.3}
                    strokeDasharray={dep.hardness === 'Rubber' ? '4 3' : undefined}
                    markerEnd={marker}
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDepId(dep.id);
                    }}
                  />
                </g>
              );
            })}

            {/* Live Rubber-Band Dependency Line while connecting */}
            {drag?.kind === 'connect' &&
              bodyRef.current &&
              (() => {
                const sourceIdx = visibleIndexById.get(drag.taskId);
                const sourceTask = taskMap.get(drag.taskId);
                if (sourceIdx === undefined || !sourceTask) return null;
                const rect = bodyRef.current.getBoundingClientRect();
                const sx = sourceTask.isMilestone
                  ? xForDate(sourceTask.startDate) + 6
                  : Math.max(xForDate(sourceTask.startDate) + 8, xForDate(sourceTask.endDate));
                const sy = sourceIdx * GANTT_ROW_HEIGHT + GANTT_ROW_HEIGHT / 2;
                const tx = drag.currentX - rect.left + bodyRef.current.scrollLeft;
                const ty = drag.currentY - rect.top + bodyRef.current.scrollTop;
                return (
                  <line
                    x1={sx}
                    y1={sy}
                    x2={tx}
                    y2={ty}
                    stroke="#d97706"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                );
              })()}
          </svg>

          {/* Task Bars Layer */}
          {tasks.map((task, idx) => {
            const top = idx * GANTT_ROW_HEIGHT;
            const isSelected = selectedSet.has(task.id);
            const isCrit = criticalPathEnabled && task.isCritical;
            const isDraggingThis = drag?.taskId === task.id;

            const baseX = xForDate(task.startDate);
            const rawWidth = task.isMilestone
              ? 0
              : Math.max(10, xForDate(task.endDate) - baseX);
            const isLiveBarDrag =
              isDraggingThis &&
              activeGuide &&
              (drag.kind === 'move' || drag.kind === 'resize-start' || drag.kind === 'resize-end');
            const barLeft = isLiveBarDrag ? activeGuide.startX : baseX;
            const barWidth = isLiveBarDrag
              ? task.isMilestone
                ? 0
                : Math.max(8, activeGuide.endX - activeGuide.startX)
              : rawWidth;

            // Baseline snapshot bar if active
            const baselineSnap = activeBaseline?.tasks[task.id];
            const baselineLeft = baselineSnap ? xForDate(baselineSnap.startDate) : null;
            const baselineEndX = baselineSnap
              ? xForDate(
                  baselineSnap.isMilestone
                    ? baselineSnap.startDate
                    : addWorkingDays(baselineSnap.startDate, Math.max(1, baselineSnap.duration), calendar)
                )
              : null;

            const assignedNames = allocations
              .filter((a) => a.taskId === task.id)
              .map((a) => resourceMap.get(a.resourceId)?.name)
              .filter(Boolean)
              .join('، ');

            return (
              <div
                key={`bar-${task.id}`}
                style={{ top, height: GANTT_ROW_HEIGHT }}
                className="absolute left-0 right-0 pointer-events-none z-20"
              >
                {/* Baseline Ghost Bar */}
                {baselineSnap && baselineLeft !== null && baselineEndX !== null && (
                  <div
                    style={{
                      left: baselineLeft,
                      width: baselineSnap.isMilestone ? 8 : Math.max(8, baselineEndX - baselineLeft),
                    }}
                    title={`مبنا (${activeBaseline?.name}): ${formatShortDate(baselineSnap.startDate)}`}
                    className="absolute bottom-[3px] h-[4px] bg-slate-400/80 rounded-xs"
                  />
                )}

                {task.isSummary ? (
                  /* Summary Task Bracket */
                  <div
                    style={{ left: barLeft, width: barWidth }}
                    onMouseEnter={() => setHoveredTaskId(task.id)}
                    onMouseLeave={() => setHoveredTaskId((cur) => (cur === task.id ? null : cur))}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenTaskModal(task.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      const mode = e.shiftKey ? 'range' : e.metaKey || e.ctrlKey ? 'toggle' : 'single';
                      onSelectTask(task.id, mode);
                    }}
                    className={`absolute top-[10px] h-[14px] pointer-events-auto cursor-pointer group ${
                      isSelected ? 'ring-2 ring-amber-500 ring-offset-2 rounded-xs' : ''
                    }`}
                  >
                    <div
                      className={`h-[6px] w-full rounded-t-xs relative overflow-hidden ${
                        isCrit ? 'bg-red-700' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${task.completion}%` }}
                      />
                    </div>
                    <div
                      className={`absolute left-0 top-[6px] w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-r-transparent border-l-transparent ${
                        isCrit ? 'border-t-red-700' : 'border-t-slate-800'
                      }`}
                    />
                    <div
                      className={`absolute right-0 top-[6px] w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-r-transparent border-l-transparent ${
                        isCrit ? 'border-t-red-700' : 'border-t-slate-800'
                      }`}
                    />
                  </div>
                ) : task.isMilestone ? (
                  /* Milestone Diamond */
                  <div
                    style={{ left: barLeft - 7 }}
                    onMouseEnter={() => setHoveredTaskId(task.id)}
                    onMouseLeave={() => setHoveredTaskId((cur) => (cur === task.id ? null : cur))}
                    onMouseDown={(e) => handleStartDrag(e, 'move', task)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenTaskModal(task.id);
                    }}
                    title={`${task.name} · نقطه عطف (${formatShortDate(task.startDate)})`}
                    className="absolute top-[12px] w-[14px] h-[14px] pointer-events-auto cursor-grab active:cursor-grabbing group flex items-center justify-center"
                  >
                    <div
                      className={`w-[11px] h-[11px] rotate-45 border transition-transform ${
                        isSelected
                          ? 'ring-2 ring-amber-500 ring-offset-2 scale-110 border-amber-900'
                          : isCrit
                            ? 'bg-red-600 border-red-900 ring-2 ring-red-400'
                            : 'border-slate-900'
                      }`}
                      style={!isCrit ? { backgroundColor: task.color } : undefined}
                    />
                    {!isSimple && (
                      <button
                        type="button"
                        onMouseDown={(e) => handleStartDrag(e, 'connect', task)}
                        title="بکشید تا به فعالیت بعدی پیوند داده شود"
                        className="absolute -right-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white opacity-0 group-hover:opacity-100 cursor-crosshair transition-opacity"
                      />
                    )}
                  </div>
                ) : (
                  /* Regular Task Bar */
                  <div
                    style={{
                      left: barLeft,
                      width: barWidth,
                      backgroundColor: task.color,
                    }}
                    onMouseEnter={() => setHoveredTaskId(task.id)}
                    onMouseLeave={() => setHoveredTaskId((cur) => (cur === task.id ? null : cur))}
                    onMouseDown={(e) => handleStartDrag(e, 'move', task)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenTaskModal(task.id);
                    }}
                    title={`${task.name}\n${formatShortDate(task.startDate)} تا ${formatShortDate(
                      task.displayEndDate
                    )} (${toPersianDigits(task.duration)} روز) · پیشرفت ${toPersianDigits(task.completion)}٪${
                      isCrit ? ' · مسیر بحرانی' : ` · شناوری: ${toPersianDigits(task.slack)} روز`
                    }`}
                    className={`group absolute top-[9px] h-[20px] rounded-xs pointer-events-auto cursor-grab active:cursor-grabbing flex items-center overflow-visible ${
                      isSelected
                        ? 'ring-2 ring-amber-500 ring-offset-2 shadow-md'
                        : isCrit
                          ? 'ring-2 ring-red-600 ring-offset-1 shadow-xs'
                          : 'border border-black/15 shadow-xs'
                    }`}
                  >
                    {/* Progress fill */}
                    <div
                      className="h-full bg-slate-950/30 rounded-l-xs pointer-events-none transition-all"
                      style={{ width: `${task.completion}%` }}
                    />
                    {isCrit && (
                      <div
                        className="absolute inset-0 pointer-events-none opacity-25"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(45deg, transparent, transparent 4px, #ffffff 4px, #ffffff 6px)',
                        }}
                      />
                    )}
                    {/* Left (Start) resize handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, 'resize-start', task)}
                      title="برای تغییر تاریخ شروع و مدت فعالیت بکشید"
                      className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-white/45 rounded-l-xs flex items-center justify-center z-20"
                    >
                      <span className="w-[2px] h-2.5 bg-white/80 rounded-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    </div>
                    {/* Right (End) resize handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, 'resize-end', task)}
                      title="برای تغییر تاریخ پایان و مدت فعالیت بکشید"
                      className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-white/45 rounded-r-xs flex items-center justify-center z-20"
                    >
                      <span className="w-[2px] h-2.5 bg-white/80 rounded-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    </div>
                    {/* Dependency connector handle (Pro mode only) */}
                    {!isSimple && (
                      <button
                        type="button"
                        onMouseDown={(e) => handleStartDrag(e, 'connect', task)}
                        title="بکشید تا به فعالیت دیگری پیوند داده شود"
                        className="absolute -right-3 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-amber-500 border-2 border-white shadow-xs opacity-0 group-hover:opacity-100 cursor-crosshair transition-opacity z-30"
                      />
                    )}
                  </div>
                )}

                {/* Task Bar Right Label */}
                <div
                  dir="rtl"
                  style={{ left: task.isMilestone ? barLeft + 14 : barLeft + barWidth + 10 }}
                  className="absolute top-0 bottom-0 flex items-center gap-2 whitespace-nowrap pointer-events-none"
                >
                  <span className="text-[11px] font-medium text-slate-700">
                    {task.name}
                  </span>
                  {assignedNames && (
                    <span className="text-[11px] text-slate-400">
                      · {assignedNames}
                    </span>
                  )}
                </div>

                {/* Live Move / Resize Floating Readout */}
                {isDraggingThis && activeGuide && drag.kind !== 'connect' && (
                  <div
                    dir="rtl"
                    style={{ left: barLeft, top: -22 }}
                    className="absolute px-2 py-0.5 text-[10px] font-mono-num font-semibold bg-slate-900 text-white rounded shadow-md z-40 whitespace-nowrap"
                  >
                    {drag.kind === 'move' ? (
                      <>
                        {formatJalaliDayMonth(activeGuide.startDate)}
                        {!task.isMilestone && ` تا ${formatJalaliDayMonth(activeGuide.displayEndDate)}`}
                        {activeGuide.deltaDays !== 0 && (
                          <span className="text-amber-300 mr-1.5">
                            ({activeGuide.deltaDays > 0 ? '+' : ''}
                            {toPersianDigits(activeGuide.deltaDays)} روز)
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        {formatJalaliDayMonth(activeGuide.startDate)} تا{' '}
                        {formatJalaliDayMonth(activeGuide.displayEndDate)} ·{' '}
                        {toPersianDigits(activeGuide.duration)} روز
                        {activeGuide.deltaDays !== 0 && (
                          <span className="text-amber-300 mr-1.5">
                            (
                            {activeGuide.deltaDays > 0
                              ? `+${toPersianDigits(activeGuide.deltaDays)} روز افزایش`
                              : `${toPersianDigits(Math.abs(activeGuide.deltaDays))} روز کاهش`}
                            )
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Selected Dependency Quick Inspector Popover */}
          {selectedDep && (
            <div
              dir="rtl"
              style={{
                left: Math.max(16, Math.min(totalWidth - 270, selectedDep.midX - 125)),
                top: Math.max(12, selectedDep.midY - 24),
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-xs pointer-events-auto"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-900">پیوند وابستگی</span>
                <button
                  type="button"
                  onClick={() => setSelectedDepId(null)}
                  className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[11px] text-slate-600 mb-2.5 truncate">
                {selectedDep.pred.name} ← {selectedDep.succ.name}
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2.5">
                <label className="block">
                  <span className="text-[10px] font-medium text-slate-500">نوع وابستگی</span>
                  <select
                    value={selectedDep.dep.type}
                    onChange={(e) =>
                      onUpdateDependency(selectedDep.dep.id, {
                        type: e.target.value as ConstraintType,
                      })
                    }
                    className="mt-0.5 w-full px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                  >
                    <option value="FS">پایان به شروع (FS)</option>
                    <option value="SS">شروع به شروع (SS)</option>
                    <option value="FF">پایان به پایان (FF)</option>
                    <option value="SF">شروع به پایان (SF)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] font-medium text-slate-500">تأخیر (روز)</span>
                  <input
                    type="number"
                    value={selectedDep.dep.lag}
                    onChange={(e) =>
                      onUpdateDependency(selectedDep.dep.id, {
                        lag: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="mt-0.5 w-full px-1.5 py-1 border border-slate-200 rounded text-xs font-mono-num"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDependency(selectedDep.dep.id, {
                      hardness: selectedDep.dep.hardness === 'Strong' ? 'Rubber' : 'Strong',
                    })
                  }
                  className="text-[11px] font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                >
                  {selectedDep.dep.hardness === 'Strong' ? 'قید سخت' : 'قید انعطاف‌پذیر'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteDependency(selectedDep.dep.id);
                    setSelectedDepId(null);
                  }}
                  className="px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  حذف
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
