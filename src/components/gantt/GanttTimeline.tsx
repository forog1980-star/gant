import React, { useMemo, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  addCalendarDays,
  addWorkingDays,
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
  ResourceAllocation,
  TaskDependency,
  TaskItem,
} from '../../types/gantt';
import { GANTT_HEADER_HEIGHT, GANTT_ROW_HEIGHT } from './TaskTable';

interface GanttTimelineProps {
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
  kind: 'move' | 'resize' | 'connect';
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
  const headerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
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
          dayWidth >= 34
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

  // Drag handlers
  const handleStartDrag = (
    e: React.MouseEvent,
    kind: DragState['kind'],
    task: TaskItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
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
      } else if (kind === 'resize' && deltaDays !== 0 && !task.isMilestone) {
        const nextDur = Math.max(1, task.duration + deltaDays);
        if (nextDur !== task.duration) {
          onUpdateTask(task.id, { duration: nextDur });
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
        className="overflow-hidden border-b border-slate-200 bg-slate-50 shrink-0"
        style={{ height: GANTT_HEADER_HEIGHT }}
      >
        <div className="relative h-full" style={{ width: totalWidth }}>
          {/* Top Tier (26px) */}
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

          {/* Bottom Tier (26px) */}
          <div className="relative h-[26px]">
            {bottomSpans.map((span) => (
              <div
                key={span.key}
                dir="rtl"
                style={{ left: span.left, width: span.width }}
                className={`absolute top-0 bottom-0 border-r border-slate-200/70 flex items-center justify-center text-[11px] font-mono-num overflow-hidden whitespace-nowrap ${
                  span.isHoliday
                    ? 'bg-red-50 text-red-700 font-medium'
                    : span.isWeekend
                      ? 'bg-slate-100 text-slate-400'
                      : 'text-slate-600'
                }`}
              >
                <span className="truncate px-1">{span.label}</span>
              </div>
            ))}
          </div>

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
              className="absolute top-0 bottom-0 w-px bg-slate-100 pointer-events-none"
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
                className={`absolute left-0 right-0 border-b border-slate-100 transition-colors ${
                  isDropTarget
                    ? 'bg-amber-100/80 ring-1 ring-inset ring-amber-500'
                    : isSelected
                      ? 'bg-amber-50/60'
                      : task.isSummary
                        ? 'bg-slate-50/40'
                        : ''
                }`}
              />
            );
          })}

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
            const isCrit = criticalPathEnabled && task.isCritical;
            const isDraggingThis = drag?.taskId === task.id;
            const previewShiftPx =
              isDraggingThis && drag.kind === 'move' ? drag.deltaDays * dayWidth : 0;
            const previewResizePx =
              isDraggingThis && drag.kind === 'resize' ? drag.deltaDays * dayWidth : 0;

            const baseX = xForDate(task.startDate);
            const rawWidth = task.isMilestone
              ? 0
              : Math.max(10, xForDate(task.endDate) - baseX);
            const barLeft = baseX + previewShiftPx;
            const barWidth = Math.max(8, rawWidth + previewResizePx);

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
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenTaskModal(task.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      const mode = e.shiftKey ? 'range' : e.metaKey || e.ctrlKey ? 'toggle' : 'single';
                      onSelectTask(task.id, mode);
                    }}
                    className="absolute top-[10px] h-[14px] pointer-events-auto cursor-pointer group"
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
                        isCrit
                          ? 'bg-red-600 border-red-900 ring-2 ring-red-400'
                          : 'border-slate-900'
                      }`}
                      style={!isCrit ? { backgroundColor: task.color } : undefined}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => handleStartDrag(e, 'connect', task)}
                      title="بکشید تا به فعالیت بعدی پیوند داده شود"
                      className="absolute -right-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white opacity-0 group-hover:opacity-100 cursor-crosshair transition-opacity"
                    />
                  </div>
                ) : (
                  /* Regular Task Bar */
                  <div
                    style={{
                      left: barLeft,
                      width: barWidth,
                      backgroundColor: task.color,
                    }}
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
                    className={`group absolute top-[9px] h-[20px] rounded-xs pointer-events-auto cursor-grab active:cursor-grabbing flex items-center overflow-visible shadow-xs ${
                      isCrit ? 'ring-2 ring-red-600 ring-offset-1' : 'border border-black/15'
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
                    {/* Right resize handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, 'resize', task)}
                      title="برای تغییر مدت فعالیت بکشید"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 rounded-r-xs"
                    />
                    {/* Dependency connector handle */}
                    <button
                      type="button"
                      onMouseDown={(e) => handleStartDrag(e, 'connect', task)}
                      title="بکشید تا به فعالیت دیگری پیوند داده شود"
                      className="absolute -right-3 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-amber-500 border-2 border-white shadow-xs opacity-0 group-hover:opacity-100 cursor-crosshair transition-opacity z-30"
                    />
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

                {/* Live Drag Feedback */}
                {isDraggingThis && drag.kind !== 'connect' && drag.deltaDays !== 0 && (
                  <div
                    dir="rtl"
                    style={{ left: barLeft, top: -18 }}
                    className="absolute px-2 py-0.5 text-[10px] font-mono-num font-semibold bg-slate-900 text-white rounded shadow-sm z-40 whitespace-nowrap"
                  >
                    {drag.kind === 'move'
                      ? `${drag.deltaDays > 0 ? '+' : ''}${toPersianDigits(drag.deltaDays)} روز ← ${formatShortDate(
                          findClosestWorkingDay(
                            addCalendarDays(task.startDate, drag.deltaDays),
                            calendar,
                            drag.deltaDays >= 0 ? 1 : -1
                          )
                        )}`
                      : `مدت: ${toPersianDigits(Math.max(1, task.duration + drag.deltaDays))} روز`}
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
