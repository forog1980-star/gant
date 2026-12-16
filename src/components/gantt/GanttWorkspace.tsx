import React, { useMemo, useRef, useState } from 'react';
import { addCalendarDays, diffCalendarDays, parseDateUTC, todayISO, ZOOM_LEVELS } from '../../engine/calendar';
import { BuiltInFilterId, ProjectData, TaskDependency, TaskItem } from '../../types/gantt';
import { GanttTimeline } from './GanttTimeline';
import { GanttToolbar } from './GanttToolbar';
import { TaskTable } from './TaskTable';

interface GanttWorkspaceProps {
  project: ProjectData;
  selectedIds: number[];
  onSelectIds: (ids: number[]) => void;
  onAddTask: (options?: { parentId?: number | null; isMilestone?: boolean; afterTaskId?: number | null }) => void;
  onUpdateTask: (taskId: number, patch: Partial<TaskItem>) => void;
  onDeleteTasks: (ids: number[]) => void;
  onIndentTasks: (ids: number[]) => void;
  onOutdentTasks: (ids: number[]) => void;
  onMoveTask: (taskId: number, direction: -1 | 1) => void;
  onToggleExpand: (taskId: number) => void;
  onLinkSelected: (orderedIds: number[]) => { ok: boolean; error?: string };
  onUnlinkTasks: (ids: number[]) => void;
  onAddDependency: (predId: number, succId: number) => { ok: boolean; error?: string };
  onUpdateDependency: (depId: string, patch: Partial<TaskDependency>) => void;
  onDeleteDependency: (depId: string) => void;
  onToggleCriticalPath: () => void;
  onZoomChange: (level: number) => void;
  onFilterChange: (filter: BuiltInFilterId) => void;
  onSelectBaseline: (id: string | null) => void;
  onOpenBaselines: () => void;
  onToggleColumn: (colId: string) => void;
  onResizeColumn: (colId: string, width: number) => void;
  onOpenTaskModal: (taskId: number) => void;
  onNotify: (message: string, kind?: 'info' | 'error') => void;
}

export const GanttWorkspace: React.FC<GanttWorkspaceProps> = ({
  project,
  selectedIds,
  onSelectIds,
  onAddTask,
  onUpdateTask,
  onDeleteTasks,
  onIndentTasks,
  onOutdentTasks,
  onMoveTask,
  onToggleExpand,
  onLinkSelected,
  onUnlinkTasks,
  onAddDependency,
  onUpdateDependency,
  onDeleteDependency,
  onToggleCriticalPath,
  onZoomChange,
  onFilterChange,
  onSelectBaseline,
  onOpenBaselines,
  onToggleColumn,
  onResizeColumn,
  onOpenTaskModal,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [splitPercent, setSplitPercent] = useState(40);
  const containerRef = useRef<HTMLDivElement>(null);
  const tableBodyRef = useRef<HTMLDivElement>(null);
  const timelineBodyRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);
  const lastSelectedRef = useRef<number | null>(null);

  const today = todayISO();

  // Compute visible tasks honoring collapse + filter + search
  const visibleTasks = useMemo(() => {
    const taskMap = new Map(project.tasks.map((t) => [t.id, t]));
    const collapsedAncestors = (t: TaskItem): boolean => {
      let curPid = t.parentId;
      while (curPid !== null) {
        const parent = taskMap.get(curPid);
        if (!parent) break;
        if (!parent.expanded) return true;
        curPid = parent.parentId;
      }
      return false;
    };

    const q = searchQuery.trim().toLowerCase();
    const filterActive = project.activeFilter !== 'all' || q.length > 0;

    const matchesFilter = (t: TaskItem): boolean => {
      if (q && !t.name.toLowerCase().includes(q) && !t.outlineNumber.toLowerCase().includes(q)) {
        return false;
      }
      switch (project.activeFilter) {
        case 'incomplete':
          return t.completion < 100;
        case 'critical':
          return t.isCritical;
        case 'dueToday':
          return t.displayEndDate === today;
        case 'inProgressToday':
          return t.startDate <= today && t.displayEndDate >= today && t.completion < 100;
        case 'overdue':
          return t.displayEndDate < today && t.completion < 100;
        case 'all':
        default:
          return true;
      }
    };

    if (!filterActive) {
      return project.tasks.filter((t) => !collapsedAncestors(t));
    }

    const keepIds = new Set<number>();
    project.tasks.forEach((t) => {
      if (matchesFilter(t)) {
        keepIds.add(t.id);
        let pid = t.parentId;
        while (pid !== null) {
          keepIds.add(pid);
          pid = taskMap.get(pid)?.parentId ?? null;
        }
      }
    });

    return project.tasks.filter((t) => keepIds.has(t.id) && !collapsedAncestors(t));
  }, [project.tasks, project.activeFilter, searchQuery, today]);

  const handleSelectTask = (taskId: number, mode: 'single' | 'toggle' | 'range') => {
    if (mode === 'single') {
      lastSelectedRef.current = taskId;
      onSelectIds([taskId]);
      return;
    }
    if (mode === 'toggle') {
      lastSelectedRef.current = taskId;
      if (selectedIds.includes(taskId)) {
        onSelectIds(selectedIds.filter((id) => id !== taskId));
      } else {
        onSelectIds([...selectedIds, taskId]);
      }
      return;
    }
    // Range selection
    const anchorId = lastSelectedRef.current ?? selectedIds[0] ?? taskId;
    const idxA = visibleTasks.findIndex((t) => t.id === anchorId);
    const idxB = visibleTasks.findIndex((t) => t.id === taskId);
    if (idxA < 0 || idxB < 0) {
      onSelectIds([taskId]);
      return;
    }
    const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
    onSelectIds(visibleTasks.slice(lo, hi + 1).map((t) => t.id));
  };

  // Sync vertical scroll between left table and right timeline
  const handleTableScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (syncingScrollRef.current) return;
    if (timelineBodyRef.current) {
      syncingScrollRef.current = true;
      timelineBodyRef.current.scrollTop = e.currentTarget.scrollTop;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
  };

  const handleTimelineScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (syncingScrollRef.current) return;
    if (tableBodyRef.current) {
      syncingScrollRef.current = true;
      tableBodyRef.current.scrollTop = e.currentTarget.scrollTop;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
  };

  const handleScrollToToday = () => {
    const el = timelineBodyRef.current;
    if (!el) return;
    let minD = project.viewDate || today;
    project.tasks.forEach((t) => {
      if (t.startDate < minD) minD = t.startDate;
    });
    let start = addCalendarDays(minD, -14);
    const dt = parseDateUTC(start);
    const dow = dt.getUTCDay();
    start = addCalendarDays(start, -((dow + 1) % 7));
    const dayWidth = ZOOM_LEVELS[project.zoomLevel]?.dayWidthPx ?? 22;
    const xToday = diffCalendarDays(start, today) * dayWidth;
    el.scrollTo({ left: Math.max(0, xToday - el.clientWidth / 3), behavior: 'smooth' });
  };

  // Resizable split pane divider (RTL: TaskTable is on the right side)
  const startSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((rect.right - ev.clientX) / rect.width) * 100;
      setSplitPercent(Math.max(22, Math.min(68, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Compute hierarchy action availability
  const { canIndent, canOutdent, canMoveUp, canMoveDown } = useMemo(() => {
    if (selectedIds.length === 0) {
      return { canIndent: false, canOutdent: false, canMoveUp: false, canMoveDown: false };
    }
    const selSet = new Set(selectedIds);
    const canIndentFlag = selectedIds.some((id) => {
      const idx = project.tasks.findIndex((t) => t.id === id);
      if (idx <= 0) return false;
      const t = project.tasks[idx];
      for (let j = idx - 1; j >= 0; j--) {
        if (project.tasks[j].parentId === t.parentId && !selSet.has(project.tasks[j].id)) {
          return true;
        }
      }
      return false;
    });
    const canOutdentFlag = selectedIds.some((id) => {
      const t = project.tasks.find((x) => x.id === id);
      return Boolean(t && t.parentId !== null);
    });
    let upFlag = false;
    let downFlag = false;
    if (selectedIds.length === 1) {
      const target = project.tasks.find((t) => t.id === selectedIds[0]);
      if (target) {
        const siblings = project.tasks.filter((t) => t.parentId === target.parentId);
        const sIdx = siblings.findIndex((s) => s.id === target.id);
        upFlag = sIdx > 0;
        downFlag = sIdx >= 0 && sIdx < siblings.length - 1;
      }
    }
    return {
      canIndent: canIndentFlag,
      canOutdent: canOutdentFlag,
      canMoveUp: upFlag,
      canMoveDown: downFlag,
    };
  }, [selectedIds, project.tasks]);

  const handleLinkSelected = () => {
    // Link in hierarchical display order
    const ordered = visibleTasks
      .filter((t) => selectedIds.includes(t.id))
      .map((t) => t.id);
    const res = onLinkSelected(ordered);
    if (!res.ok && res.error) onNotify(res.error, 'error');
  };

  const handleAddDep = (predId: number, succId: number) => {
    const res = onAddDependency(predId, succId);
    if (!res.ok && res.error) onNotify(res.error, 'error');
  };

  const selectedTask = selectedIds.length === 1 ? project.tasks.find((t) => t.id === selectedIds[0]) : null;
  const projectMode = project.mode ?? 'pro';

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white">
      <GanttToolbar
        projectMode={projectMode}
        selectedIds={selectedIds}
        canIndent={canIndent}
        canOutdent={canOutdent}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        criticalPathEnabled={project.criticalPathEnabled}
        zoomLevel={project.zoomLevel}
        activeFilter={project.activeFilter}
        searchQuery={searchQuery}
        baselines={project.baselines}
        activeBaselineId={project.activeBaselineId}
        taskColumns={project.taskColumns}
        onAddTask={() =>
          onAddTask({
            parentId: selectedTask?.isSummary ? selectedTask.id : selectedTask?.parentId ?? null,
            afterTaskId: selectedTask?.id ?? null,
          })
        }
        onAddMilestone={() =>
          onAddTask({
            isMilestone: true,
            parentId: selectedTask?.isSummary ? selectedTask.id : selectedTask?.parentId ?? null,
            afterTaskId: selectedTask?.id ?? null,
          })
        }
        onDeleteSelected={() => {
          onDeleteTasks(selectedIds);
          onSelectIds([]);
        }}
        onIndent={() => onIndentTasks(selectedIds)}
        onOutdent={() => onOutdentTasks(selectedIds)}
        onMoveUp={() => selectedIds.length === 1 && onMoveTask(selectedIds[0], -1)}
        onMoveDown={() => selectedIds.length === 1 && onMoveTask(selectedIds[0], 1)}
        onLinkSelected={handleLinkSelected}
        onUnlinkSelected={() => onUnlinkTasks(selectedIds)}
        onEditSelected={() => selectedIds.length === 1 && onOpenTaskModal(selectedIds[0])}
        onToggleCriticalPath={onToggleCriticalPath}
        onZoomChange={onZoomChange}
        onScrollToToday={handleScrollToToday}
        onFilterChange={onFilterChange}
        onSearchChange={setSearchQuery}
        onOpenBaselines={onOpenBaselines}
        onSelectBaseline={onSelectBaseline}
        onToggleColumn={onToggleColumn}
      />

      {/* Split-Pane Main Canvas */}
      <div ref={containerRef} className="flex-1 flex min-h-0 overflow-hidden relative">
        <div style={{ width: `${splitPercent}%` }} className="h-full min-w-[240px] flex flex-col">
          <TaskTable
            projectMode={projectMode}
            tasks={visibleTasks}
            allTasks={project.tasks}
            columns={project.taskColumns}
            customColumns={project.customColumns}
            dependencies={project.dependencies}
            allocations={project.allocations}
            resources={project.resources}
            selectedIds={selectedIds}
            criticalPathEnabled={project.criticalPathEnabled}
            onSelectTask={handleSelectTask}
            onToggleExpand={onToggleExpand}
            onUpdateTask={onUpdateTask}
            onOpenTaskModal={onOpenTaskModal}
            onResizeColumn={onResizeColumn}
            bodyRef={tableBodyRef}
            onBodyScroll={handleTableScroll}
          />
        </div>

        {/* Draggable Split Handle */}
        <div
          onMouseDown={startSplitDrag}
          title="برای تغییر اندازه جدول و محور زمان بکشید"
          className="w-1.5 bg-slate-200 hover:bg-amber-400 cursor-col-resize shrink-0 transition-colors z-30"
        />

        <div className="flex-1 h-full min-w-[300px] flex flex-col">
          <GanttTimeline
            projectMode={projectMode}
            tasks={visibleTasks}
            allTasks={project.tasks}
            dependencies={project.dependencies}
            allocations={project.allocations}
            resources={project.resources}
            calendar={project.calendar}
            zoomLevel={project.zoomLevel}
            criticalPathEnabled={project.criticalPathEnabled}
            baselines={project.baselines}
            activeBaselineId={project.activeBaselineId}
            selectedIds={selectedIds}
            viewDate={project.viewDate}
            bodyRef={timelineBodyRef}
            onBodyScroll={handleTimelineScroll}
            onSelectTask={handleSelectTask}
            onUpdateTask={onUpdateTask}
            onOpenTaskModal={onOpenTaskModal}
            onAddDependency={handleAddDep}
            onUpdateDependency={onUpdateDependency}
            onDeleteDependency={onDeleteDependency}
          />
        </div>
      </div>
    </div>
  );
};
