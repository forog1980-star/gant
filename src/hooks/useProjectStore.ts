import { useCallback, useEffect, useState } from 'react';
import { createSampleProject } from '../data/houseBuildingSample';
import { addWorkingDays, findClosestWorkingDay } from '../engine/calendar';
import { buildHierarchicalTaskOrder, recalculateProject, wouldCreateCycle } from '../engine/scheduler';
import {
  Baseline,
  BuiltInFilterId,
  ConstraintType,
  CustomColumnDef,
  DependencyHardness,
  HumanResource,
  ProjectCalendar,
  ProjectData,
  ProjectMode,
  ResourceAllocation,
  Role,
  TaskColumnConfig,
  TaskDependency,
  TaskItem,
} from '../types/gantt';

import { DEFAULT_ROLES, DEFAULT_TASK_COLUMNS } from '../engine/io';

const STORAGE_KEY = 'ganttproject_web_state_v1';

function localizeLoadedProject(parsed: ProjectData): ProjectData {
  // If user still has the unmodified English sample stored from earlier, upgrade it cleanly to Persian
  if (parsed.name === 'House Building Project' && parsed.company === 'GanttProject Sample') {
    return createSampleProject();
  }
  // Otherwise preserve all user data and translate built-in column headers and default role labels
  const defaultColNames = new Map(DEFAULT_TASK_COLUMNS.map((c) => [c.id, c.name]));
  const defaultRoleNames = new Map(DEFAULT_ROLES.map((r) => [r.id, r.name]));
  return recalculateProject({
    ...parsed,
    taskColumns: (parsed.taskColumns ?? DEFAULT_TASK_COLUMNS).map((col) =>
      !col.isCustom && defaultColNames.has(col.id)
        ? { ...col, name: defaultColNames.get(col.id)! }
        : col
    ),
    roles: (parsed.roles ?? DEFAULT_ROLES).map((r) =>
      r.id.startsWith('Default:') && defaultRoleNames.has(r.id)
        ? { ...r, name: defaultRoleNames.get(r.id)! }
        : r
    ),
  });
}

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectData;
      if (parsed && Array.isArray(parsed.tasks) && parsed.calendar) {
        return localizeLoadedProject(parsed);
      }
    }
  } catch {
    // Fallback to sample project
  }
  return createSampleProject();
}

export function useProjectStore() {
  const [project, setProject] = useState<ProjectData>(loadInitialProject);
  const [undoStack, setUndoStack] = useState<ProjectData[]>([]);
  const [redoStack, setRedoStack] = useState<ProjectData[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota issues
    }
  }, [project]);

  const commit = useCallback((updater: (prev: ProjectData) => ProjectData, skipHistory = false) => {
    setProject((prev) => {
      const next = recalculateProject(updater(prev));
      if (!skipHistory) {
        setUndoStack((stack) => [...stack.slice(-39), prev]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const commitViewOnly = useCallback((updater: (prev: ProjectData) => ProjectData) => {
    setProject((prev) => updater(prev));
  }, []);

  const undo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setProject((cur) => {
        setRedoStack((r) => [...r, cur]);
        return previous;
      });
      return stack.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setProject((cur) => {
        setUndoStack((u) => [...u, cur]);
        return next;
      });
      return stack.slice(0, -1);
    });
  }, []);

  const addTask = useCallback(
    (options?: { parentId?: number | null; isMilestone?: boolean; name?: string; afterTaskId?: number | null }) => {
      let createdId = 0;
      commit((prev) => {
        const maxId = prev.tasks.reduce((m, t) => Math.max(m, t.id), 0);
        createdId = maxId + 1;
        const parentTask = options?.parentId ? prev.tasks.find((t) => t.id === options.parentId) : null;
        const afterTask = options?.afterTaskId ? prev.tasks.find((t) => t.id === options.afterTaskId) : null;
        const startDate = findClosestWorkingDay(
          parentTask?.startDate ?? afterTask?.startDate ?? prev.viewDate,
          prev.calendar,
          1
        );
        const isMilestone = Boolean(options?.isMilestone);
        const siblings = prev.tasks.filter((t) => t.parentId === (options?.parentId ?? null));
        const maxOrder = siblings.reduce((m, t) => Math.max(m, t.order), -1);

        const newTask: TaskItem = {
          id: createdId,
          uid: `task-${createdId}-${Date.now().toString(36)}`,
          name: options?.name ?? (isMilestone ? `نقطه عطف ${createdId}` : `فعالیت جدید ${createdId}`),
          parentId: options?.parentId ?? null,
          order: maxOrder + 1,
          expanded: true,
          startDate,
          endDate: startDate,
          displayEndDate: startDate,
          duration: isMilestone ? 0 : 5,
          isMilestone,
          completion: 0,
          priority: 'NORMAL',
          color: isMilestone ? '#0f172a' : '#2563eb',
          notes: '',
          webLink: '',
          earliestStart: null,
          earliestStartEnabled: false,
          costManualValue: 0,
          costCalculated: true,
          calculatedCost: 0,
          isCritical: false,
          slack: 0,
          isSummary: false,
          outlineNumber: '',
          depth: 0,
          customValues: {},
        };

        return {
          ...prev,
          tasks: [...prev.tasks.map((t) => (t.id === options?.parentId ? { ...t, expanded: true } : t)), newTask],
        };
      });
      return createdId;
    },
    [commit]
  );

  const updateTask = useCallback(
    (taskId: number, patch: Partial<TaskItem>) => {
      commit((prev) => {
        const target = prev.tasks.find((t) => t.id === taskId);
        if (!target) return prev;

        // If moving a summary task start date directly, shift all descendants
        if (target.isSummary && patch.startDate && patch.startDate !== target.startDate) {
          const snappedNewStart = findClosestWorkingDay(patch.startDate, prev.calendar, 1);
          const descendants = new Set<number>();
          const collect = (pid: number) => {
            prev.tasks.forEach((t) => {
              if (t.parentId === pid) {
                descendants.add(t.id);
                collect(t.id);
              }
            });
          };
          collect(taskId);
          // Calculate calendar/working day shift
          let cur = target.startDate;
          let workingDelta = 0;
          if (snappedNewStart > cur) {
            while (cur < snappedNewStart && workingDelta < 2000) {
              cur = addWorkingDays(cur, 1, prev.calendar);
              workingDelta++;
            }
          } else {
            while (cur > snappedNewStart && workingDelta > -2000) {
              cur = addWorkingDays(cur, -1, prev.calendar);
              workingDelta--;
            }
          }
          return {
            ...prev,
            tasks: prev.tasks.map((t) => {
              if (t.id === taskId) {
                return { ...t, ...patch, startDate: snappedNewStart };
              }
              if (descendants.has(t.id) && !t.isSummary) {
                const shifted = findClosestWorkingDay(
                  addWorkingDays(t.startDate, workingDelta, prev.calendar),
                  prev.calendar,
                  1
                );
                return { ...t, startDate: shifted };
              }
              return t;
            }),
          };
        }

        return {
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
        };
      });
    },
    [commit]
  );

  const deleteTasks = useCallback(
    (ids: number[]) => {
      if (ids.length === 0) return;
      commit((prev) => {
        const toDelete = new Set<number>(ids);
        let added = true;
        while (added) {
          added = false;
          for (const t of prev.tasks) {
            if (t.parentId !== null && toDelete.has(t.parentId) && !toDelete.has(t.id)) {
              toDelete.add(t.id);
              added = true;
            }
          }
        }
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => !toDelete.has(t.id)),
          dependencies: prev.dependencies.filter(
            (d) => !toDelete.has(d.predecessorId) && !toDelete.has(d.successorId)
          ),
          allocations: prev.allocations.filter((a) => !toDelete.has(a.taskId)),
        };
      });
    },
    [commit]
  );

  const indentTasks = useCallback(
    (ids: number[]) => {
      if (ids.length === 0) return;
      commit((prev) => {
        const ordered = buildHierarchicalTaskOrder(prev.tasks);
        const selectedSet = new Set(ids);
        const updated = [...ordered];

        for (let i = 0; i < updated.length; i++) {
          const t = updated[i];
          if (!selectedSet.has(t.id)) continue;
          // Find preceding sibling with the same parentId
          let prevSibling: TaskItem | null = null;
          for (let j = i - 1; j >= 0; j--) {
            if (updated[j].parentId === t.parentId && !selectedSet.has(updated[j].id)) {
              prevSibling = updated[j];
              break;
            }
          }
          if (prevSibling) {
            const newSiblings = updated.filter((x) => x.parentId === prevSibling!.id);
            updated[i] = {
              ...t,
              parentId: prevSibling.id,
              order: newSiblings.length,
            };
            const pIdx = updated.findIndex((x) => x.id === prevSibling!.id);
            if (pIdx >= 0) updated[pIdx] = { ...updated[pIdx], expanded: true };
          }
        }
        return { ...prev, tasks: updated };
      });
    },
    [commit]
  );

  const outdentTasks = useCallback(
    (ids: number[]) => {
      if (ids.length === 0) return;
      commit((prev) => {
        const taskMap = new Map(prev.tasks.map((t) => [t.id, t]));
        const selectedSet = new Set(ids);
        const updated = prev.tasks.map((t) => {
          if (!selectedSet.has(t.id) || t.parentId === null) return t;
          const parent = taskMap.get(t.parentId);
          if (!parent) return t;
          return {
            ...t,
            parentId: parent.parentId,
            order: parent.order + 0.5,
          };
        });
        // Re-normalize orders per parent
        const grouped = new Map<number | null, TaskItem[]>();
        updated.forEach((t) => {
          const arr = grouped.get(t.parentId) ?? [];
          arr.push(t);
          grouped.set(t.parentId, arr);
        });
        const normalized: TaskItem[] = [];
        grouped.forEach((arr) => {
          arr.sort((a, b) => a.order - b.order);
          arr.forEach((item, idx) => normalized.push({ ...item, order: idx }));
        });
        return { ...prev, tasks: normalized };
      });
    },
    [commit]
  );

  const moveTask = useCallback(
    (taskId: number, direction: -1 | 1) => {
      commit((prev) => {
        const target = prev.tasks.find((t) => t.id === taskId);
        if (!target) return prev;
        const siblings = prev.tasks
          .filter((t) => t.parentId === target.parentId)
          .sort((a, b) => a.order - b.order);
        const idx = siblings.findIndex((s) => s.id === taskId);
        const swapIdx = idx + direction;
        if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return prev;
        const other = siblings[swapIdx];
        return {
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (t.id === target.id) return { ...t, order: other.order };
            if (t.id === other.id) return { ...t, order: target.order };
            return t;
          }),
        };
      });
    },
    [commit]
  );

  const toggleTaskExpanded = useCallback(
    (taskId: number) => {
      commitViewOnly((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, expanded: !t.expanded } : t)),
      }));
    },
    [commitViewOnly]
  );

  const addDependency = useCallback(
    (
      predecessorId: number,
      successorId: number,
      type: ConstraintType = 'FS',
      lag = 0,
      hardness: DependencyHardness = 'Strong'
    ): { ok: boolean; error?: string } => {
      if (predecessorId === successorId) {
        return { ok: false, error: 'یک فعالیت نمی‌تواند به خودش وابسته باشد.' };
      }
      if (wouldCreateCycle(project.dependencies, predecessorId, successorId)) {
        return { ok: false, error: 'امکان ایجاد وابستگی نیست: این پیوند باعث ایجاد چرخه (حلقه) می‌شود.' };
      }
      const exists = project.dependencies.some(
        (d) => d.predecessorId === predecessorId && d.successorId === successorId
      );
      if (exists) {
        return { ok: false, error: 'وابستگی بین این دو فعالیت قبلاً ثبت شده است.' };
      }
      commit((prev) => ({
        ...prev,
        dependencies: [
          ...prev.dependencies,
          {
            id: `dep-${predecessorId}-${successorId}-${Date.now()}`,
            predecessorId,
            successorId,
            type,
            lag,
            hardness,
          },
        ],
      }));
      return { ok: true };
    },
    [commit, project.dependencies]
  );

  const linkSelectedTasks = useCallback(
    (orderedIds: number[]): { ok: boolean; error?: string } => {
      if (orderedIds.length < 2) {
        return { ok: false, error: 'برای ایجاد پیوند حداقل دو فعالیت را انتخاب کنید.' };
      }
      let tempDeps = [...project.dependencies];
      const newDeps: TaskDependency[] = [];
      for (let i = 0; i < orderedIds.length - 1; i++) {
        const pred = orderedIds[i];
        const succ = orderedIds[i + 1];
        if (wouldCreateCycle(tempDeps, pred, succ)) {
          return { ok: false, error: 'امکان ایجاد پیوند نیست: چرخه وابستگی تشخیص داده شد.' };
        }
        const exists = tempDeps.some((d) => d.predecessorId === pred && d.successorId === succ);
        if (!exists) {
          const dep: TaskDependency = {
            id: `dep-${pred}-${succ}-${Date.now()}-${i}`,
            predecessorId: pred,
            successorId: succ,
            type: 'FS',
            lag: 0,
            hardness: 'Strong',
          };
          tempDeps.push(dep);
          newDeps.push(dep);
        }
      }
      if (newDeps.length > 0) {
        commit((prev) => ({
          ...prev,
          dependencies: [...prev.dependencies, ...newDeps],
        }));
      }
      return { ok: true };
    },
    [commit, project.dependencies]
  );

  const unlinkTasks = useCallback(
    (ids: number[]) => {
      if (ids.length === 0) return;
      const set = new Set(ids);
      commit((prev) => ({
        ...prev,
        dependencies: prev.dependencies.filter((d) =>
          ids.length === 1
            ? d.predecessorId !== ids[0] && d.successorId !== ids[0]
            : !(set.has(d.predecessorId) && set.has(d.successorId))
        ),
      }));
    },
    [commit]
  );

  const updateDependency = useCallback(
    (depId: string, patch: Partial<TaskDependency>) => {
      commit((prev) => ({
        ...prev,
        dependencies: prev.dependencies.map((d) => (d.id === depId ? { ...d, ...patch } : d)),
      }));
    },
    [commit]
  );

  const deleteDependency = useCallback(
    (depId: string) => {
      commit((prev) => ({
        ...prev,
        dependencies: prev.dependencies.filter((d) => d.id !== depId),
      }));
    },
    [commit]
  );

  const addResource = useCallback(
    (input?: Partial<HumanResource>) => {
      let createdId = 0;
      commit((prev) => {
        const maxId = prev.resources.reduce((m, r) => Math.max(m, r.id), 0);
        createdId = maxId + 1;
        const newRes: HumanResource = {
          id: createdId,
          name: input?.name || `نیروی جدید ${createdId}`,
          roleId: input?.roleId || 'Default:0',
          email: input?.email || '',
          phone: input?.phone || '',
          standardRate: input?.standardRate ?? 50,
          daysOff: input?.daysOff ?? [],
          expanded: false,
        };
        return {
          ...prev,
          resources: [...prev.resources, newRes],
        };
      });
      return createdId;
    },
    [commit]
  );

  const updateResource = useCallback(
    (id: number, patch: Partial<HumanResource>) => {
      commit((prev) => ({
        ...prev,
        resources: prev.resources.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
    },
    [commit]
  );

  const deleteResource = useCallback(
    (id: number) => {
      commit((prev) => ({
        ...prev,
        resources: prev.resources.filter((r) => r.id !== id),
        allocations: prev.allocations.filter((a) => a.resourceId !== id),
      }));
    },
    [commit]
  );

  const moveResource = useCallback(
    (id: number, direction: -1 | 1) => {
      commit((prev) => {
        const idx = prev.resources.findIndex((r) => r.id === id);
        const swap = idx + direction;
        if (idx < 0 || swap < 0 || swap >= prev.resources.length) return prev;
        const next = [...prev.resources];
        [next[idx], next[swap]] = [next[swap], next[idx]];
        return { ...prev, resources: next };
      });
    },
    [commit]
  );

  const toggleResourceExpanded = useCallback(
    (id: number) => {
      commitViewOnly((prev) => ({
        ...prev,
        resources: prev.resources.map((r) => (r.id === id ? { ...r, expanded: !r.expanded } : r)),
      }));
    },
    [commitViewOnly]
  );

  const setTaskAllocations = useCallback(
    (
      taskId: number,
      allocs: Array<{ resourceId: number; load: number; responsible: boolean; roleId: string }>
    ) => {
      commit((prev) => {
        const others = prev.allocations.filter((a) => a.taskId !== taskId);
        const created: ResourceAllocation[] = allocs.map((a, idx) => ({
          id: `alloc-${taskId}-${a.resourceId}-${Date.now()}-${idx}`,
          taskId,
          resourceId: a.resourceId,
          load: a.load,
          responsible: a.responsible,
          roleId: a.roleId,
        }));
        return {
          ...prev,
          allocations: [...others, ...created],
        };
      });
    },
    [commit]
  );

  const toggleCriticalPath = useCallback(() => {
    commitViewOnly((prev) => ({
      ...prev,
      criticalPathEnabled: !prev.criticalPathEnabled,
    }));
  }, [commitViewOnly]);

  const createBaseline = useCallback(
    (name: string) => {
      commit((prev) => {
        const tasks: Baseline['tasks'] = {};
        prev.tasks.forEach((t) => {
          tasks[t.id] = {
            taskId: t.id,
            startDate: t.startDate,
            duration: t.duration,
            endDate: t.endDate,
            isMilestone: t.isMilestone,
          };
        });
        const newBaseline: Baseline = {
          id: `baseline-${Date.now()}`,
          name: name.trim() || `مبنای ${prev.baselines.length + 1}`,
          createdAt: new Date().toISOString().slice(0, 10),
          tasks,
        };
        return {
          ...prev,
          baselines: [...prev.baselines, newBaseline],
          activeBaselineId: newBaseline.id,
        };
      });
    },
    [commit]
  );

  const renameBaseline = useCallback(
    (id: string, name: string) => {
      commit((prev) => ({
        ...prev,
        baselines: prev.baselines.map((b) => (b.id === id ? { ...b, name } : b)),
      }));
    },
    [commit]
  );

  const deleteBaseline = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        baselines: prev.baselines.filter((b) => b.id !== id),
        activeBaselineId: prev.activeBaselineId === id ? null : prev.activeBaselineId,
      }));
    },
    [commit]
  );

  const setActiveBaseline = useCallback(
    (id: string | null) => {
      commitViewOnly((prev) => ({ ...prev, activeBaselineId: id }));
    },
    [commitViewOnly]
  );

  const updateProjectSettings = useCallback(
    (patch: Partial<Pick<ProjectData, 'name' | 'company' | 'webLink' | 'description'>> & { calendar?: ProjectCalendar; roles?: Role[] }) => {
      commit((prev) => ({ ...prev, ...patch }));
    },
    [commit]
  );

  const setZoomLevel = useCallback(
    (level: number) => {
      const clamped = Math.max(0, Math.min(7, level));
      commitViewOnly((prev) => ({ ...prev, zoomLevel: clamped }));
    },
    [commitViewOnly]
  );

  const setFilter = useCallback(
    (activeFilter: BuiltInFilterId) => {
      commitViewOnly((prev) => ({ ...prev, activeFilter }));
    },
    [commitViewOnly]
  );

  const setTaskColumns = useCallback(
    (taskColumns: TaskColumnConfig[]) => {
      commitViewOnly((prev) => ({ ...prev, taskColumns }));
    },
    [commitViewOnly]
  );

  const addCustomColumn = useCallback(
    (col: CustomColumnDef) => {
      commit((prev) => ({
        ...prev,
        customColumns: [...prev.customColumns, col],
        taskColumns: [
          ...prev.taskColumns,
          { id: col.id, name: col.name, visible: true, width: 110, isCustom: true },
        ],
      }));
    },
    [commit]
  );

  const deleteCustomColumn = useCallback(
    (colId: string) => {
      commit((prev) => ({
        ...prev,
        customColumns: prev.customColumns.filter((c) => c.id !== colId),
        taskColumns: prev.taskColumns.filter((c) => c.id !== colId),
      }));
    },
    [commit]
  );

  const setProjectMode = useCallback(
    (mode: ProjectMode) => {
      commitViewOnly((prev) => ({
        ...prev,
        mode,
        activeFilter: mode === 'simple' ? 'all' : prev.activeFilter,
        criticalPathEnabled: mode === 'simple' ? false : prev.criticalPathEnabled,
      }));
    },
    [commitViewOnly]
  );

  const loadProject = useCallback((nextProject: ProjectData) => {
    setUndoStack([]);
    setRedoStack([]);
    setProject(recalculateProject(nextProject));
  }, []);

  const resetSampleProject = useCallback(() => {
    loadProject(createSampleProject());
  }, [loadProject]);

  return {
    project,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    undo,
    redo,
    addTask,
    updateTask,
    deleteTasks,
    indentTasks,
    outdentTasks,
    moveTask,
    toggleTaskExpanded,
    addDependency,
    linkSelectedTasks,
    unlinkTasks,
    updateDependency,
    deleteDependency,
    addResource,
    updateResource,
    deleteResource,
    moveResource,
    toggleResourceExpanded,
    setTaskAllocations,
    toggleCriticalPath,
    createBaseline,
    renameBaseline,
    deleteBaseline,
    setActiveBaseline,
    updateProjectSettings,
    setZoomLevel,
    setFilter,
    setTaskColumns,
    addCustomColumn,
    deleteCustomColumn,
    setProjectMode,
    loadProject,
    resetSampleProject,
  };
}
