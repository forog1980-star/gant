import {
  HumanResource,
  ProjectCalendar,
  ProjectData,
  ResourceAllocation,
  TaskDependency,
  TaskItem,
} from '../types/gantt';
import {
  addWorkingDays,
  computeTaskEndDates,
  countWorkingDays,
  findClosestWorkingDay,
  isWorkingDay,
  workingDayDiff,
} from './calendar';

export interface ScheduleResult {
  tasks: TaskItem[];
  hasCycle: boolean;
}

/**
 * Orders tasks in hierarchical tree order (parent followed immediately by its subtree)
 * and assigns outlineNumber (e.g. 1, 1.1, 1.2, 2) and depth.
 */
export function buildHierarchicalTaskOrder(rawTasks: TaskItem[]): TaskItem[] {
  const byParent = new Map<number | null, TaskItem[]>();
  const taskIds = new Set(rawTasks.map((t) => t.id));

  for (const t of rawTasks) {
    const pid = t.parentId !== null && taskIds.has(t.parentId) ? t.parentId : null;
    const list = byParent.get(pid) ?? [];
    list.push({ ...t, parentId: pid });
    byParent.set(pid, list);
  }

  for (const list of byParent.values()) {
    list.sort((a, b) => a.order - b.order || a.id - b.id);
  }

  const ordered: TaskItem[] = [];
  const visit = (parentId: number | null, prefix: string, depth: number) => {
    const children = byParent.get(parentId) ?? [];
    children.forEach((child, idx) => {
      const outline = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
      const subChildren = byParent.get(child.id) ?? [];
      ordered.push({
        ...child,
        order: idx,
        outlineNumber: outline,
        depth,
        isSummary: subChildren.length > 0,
      });
      visit(child.id, outline, depth + 1);
    });
  };

  visit(null, '', 0);
  return ordered;
}

/**
 * Checks whether adding dependency (predecessorId -> successorId) would create a cycle.
 */
export function wouldCreateCycle(
  dependencies: TaskDependency[],
  predecessorId: number,
  successorId: number
): boolean {
  if (predecessorId === successorId) return true;
  const adj = new Map<number, number[]>();
  for (const dep of dependencies) {
    const arr = adj.get(dep.predecessorId) ?? [];
    arr.push(dep.successorId);
    adj.set(dep.predecessorId, arr);
  }
  const visited = new Set<number>();
  const stack = [successorId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === predecessorId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const nxt of adj.get(cur) ?? []) {
      stack.push(nxt);
    }
  }
  return false;
}

function getConstraintStartDate(
  pred: TaskItem,
  succDuration: number,
  succIsMilestone: boolean,
  dep: TaskDependency,
  calendar: ProjectCalendar
): string {
  const effectiveDuration = succIsMilestone ? 0 : Math.max(1, succDuration);
  switch (dep.type) {
    case 'FS': {
      const base = dep.lag === 0 ? pred.endDate : addWorkingDays(pred.endDate, dep.lag, calendar);
      return findClosestWorkingDay(base, calendar, 1);
    }
    case 'SS': {
      const base = dep.lag === 0 ? pred.startDate : addWorkingDays(pred.startDate, dep.lag, calendar);
      return findClosestWorkingDay(base, calendar, 1);
    }
    case 'FF': {
      const targetEnd = dep.lag === 0 ? pred.endDate : addWorkingDays(pred.endDate, dep.lag, calendar);
      const start = effectiveDuration === 0 ? targetEnd : addWorkingDays(targetEnd, -effectiveDuration, calendar);
      return findClosestWorkingDay(start, calendar, 1);
    }
    case 'SF': {
      const targetEnd = dep.lag === 0 ? pred.startDate : addWorkingDays(pred.startDate, dep.lag, calendar);
      const start = effectiveDuration === 0 ? targetEnd : addWorkingDays(targetEnd, -effectiveDuration, calendar);
      return findClosestWorkingDay(start, calendar, 1);
    }
  }
}

/**
 * Full schedule recalculation:
 * 1. Normalizes hierarchy and summary flags.
 * 2. Topological pass over dependencies to schedule tasks according to FS/SS/FF/SF + lag + hardness + earliestStart.
 * 3. Bottom-up summary task rollup (startDate, endDate, duration, completion, cost).
 * 4. Critical Path Method (forward/backward pass) to compute slack and isCritical.
 */
export function recalculateProject(data: ProjectData): ProjectData {
  const ordered = buildHierarchicalTaskOrder(data.tasks);
  const taskMap = new Map<number, TaskItem>();
  ordered.forEach((t) => taskMap.set(t.id, { ...t }));

  const childrenMap = new Map<number, TaskItem[]>();
  for (const t of taskMap.values()) {
    if (t.parentId !== null) {
      const arr = childrenMap.get(t.parentId) ?? [];
      arr.push(t);
      childrenMap.set(t.parentId, arr);
    }
  }

  // Initial pass: compute endDate for every task
  for (const t of taskMap.values()) {
    if (!t.isSummary) {
      let start = t.startDate;
      if (t.earliestStartEnabled && t.earliestStart && t.earliestStart > start) {
        start = t.earliestStart;
      }
      const computed = computeTaskEndDates(start, t.duration, t.isMilestone, data.calendar);
      t.startDate = computed.startDate;
      t.endDate = computed.endDate;
      t.displayEndDate = computed.displayEndDate;
      t.duration = t.isMilestone ? 0 : Math.max(1, t.duration);
    }
  }

  // Kahn's topological sort over dependencies
  const inDegree = new Map<number, number>();
  const outgoing = new Map<number, TaskDependency[]>();
  const incoming = new Map<number, TaskDependency[]>();
  for (const id of taskMap.keys()) {
    inDegree.set(id, 0);
    outgoing.set(id, []);
    incoming.set(id, []);
  }

  const validDeps = data.dependencies.filter(
    (d) => taskMap.has(d.predecessorId) && taskMap.has(d.successorId) && d.predecessorId !== d.successorId
  );

  for (const dep of validDeps) {
    outgoing.get(dep.predecessorId)!.push(dep);
    incoming.get(dep.successorId)!.push(dep);
    inDegree.set(dep.successorId, (inDegree.get(dep.successorId) ?? 0) + 1);
  }

  const queue: number[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder: number[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    for (const dep of outgoing.get(id) ?? []) {
      const nextDeg = (inDegree.get(dep.successorId) ?? 1) - 1;
      inDegree.set(dep.successorId, nextDeg);
      if (nextDeg === 0) queue.push(dep.successorId);
    }
  }

  // Append any remaining nodes if there was a cycle
  if (topoOrder.length < taskMap.size) {
    for (const id of taskMap.keys()) {
      if (!topoOrder.includes(id)) topoOrder.push(id);
    }
  }

  // Apply dependency constraints in topological order
  const shiftSubtree = (taskId: number, targetStart: string) => {
    const task = taskMap.get(taskId);
    if (!task) return;
    if (!task.isSummary) {
      const computed = computeTaskEndDates(targetStart, task.duration, task.isMilestone, data.calendar);
      task.startDate = computed.startDate;
      task.endDate = computed.endDate;
      task.displayEndDate = computed.displayEndDate;
    } else {
      const kids = childrenMap.get(taskId) ?? [];
      const delta = workingDayDiff(task.startDate, targetStart, data.calendar);
      if (delta !== 0) {
        for (const kid of kids) {
          const newKidStart = addWorkingDays(kid.startDate, delta, data.calendar);
          shiftSubtree(kid.id, findClosestWorkingDay(newKidStart, data.calendar, 1));
        }
      }
    }
  };

  for (const id of topoOrder) {
    const task = taskMap.get(id)!;
    const depsIn = incoming.get(id) ?? [];
    if (depsIn.length === 0) continue;

    let strongStart: string | null = null;
    let rubberStart: string | null = null;

    for (const dep of depsIn) {
      const pred = taskMap.get(dep.predecessorId);
      if (!pred) continue;
      // Ensure summary pred has up-to-date bounds if possible
      const candidateStart = getConstraintStartDate(
        pred,
        task.duration,
        task.isMilestone,
        dep,
        data.calendar
      );
      if (dep.hardness === 'Strong') {
        if (!strongStart || candidateStart > strongStart) {
          strongStart = candidateStart;
        }
      } else {
        if (!rubberStart || candidateStart > rubberStart) {
          rubberStart = candidateStart;
        }
      }
    }

    let nextStart = task.startDate;
    if (strongStart) {
      nextStart = strongStart;
    }
    if (rubberStart && rubberStart > nextStart) {
      nextStart = rubberStart;
    }
    if (task.earliestStartEnabled && task.earliestStart && task.earliestStart > nextStart) {
      nextStart = task.earliestStart;
    }

    if (nextStart !== task.startDate) {
      shiftSubtree(id, nextStart);
    }
  }

  // Compute task costs for leaf tasks
  const resourceMap = new Map<number, HumanResource>();
  data.resources.forEach((r) => resourceMap.set(r.id, r));
  const allocsByTask = new Map<number, ResourceAllocation[]>();
  for (const a of data.allocations) {
    const list = allocsByTask.get(a.taskId) ?? [];
    list.push(a);
    allocsByTask.set(a.taskId, list);
  }

  for (const t of taskMap.values()) {
    if (!t.isSummary) {
      if (t.costCalculated) {
        const allocs = allocsByTask.get(t.id) ?? [];
        let cost = 0;
        for (const a of allocs) {
          const res = resourceMap.get(a.resourceId);
          if (res) {
            cost += ((t.duration * a.load) / 100) * res.standardRate;
          }
        }
        t.calculatedCost = Math.round(cost * 100) / 100;
      } else {
        t.calculatedCost = t.costManualValue;
      }
    }
  }

  // Bottom-up rollup for summary tasks (reverse hierarchical order ensures deepest first)
  for (let i = ordered.length - 1; i >= 0; i--) {
    const t = taskMap.get(ordered[i].id)!;
    const kids = childrenMap.get(t.id);
    if (kids && kids.length > 0) {
      t.isSummary = true;
      let minStart = kids[0].startDate;
      let maxEnd = kids[0].endDate;
      let maxDisplayEnd = kids[0].displayEndDate;
      let totalDurWeight = 0;
      let weightedComplete = 0;
      let totalChildCost = 0;

      for (const kid of kids) {
        if (kid.startDate < minStart) minStart = kid.startDate;
        if (kid.endDate > maxEnd) maxEnd = kid.endDate;
        if (kid.displayEndDate > maxDisplayEnd) maxDisplayEnd = kid.displayEndDate;
        const w = Math.max(1, kid.duration);
        totalDurWeight += w;
        weightedComplete += kid.completion * w;
        totalChildCost += kid.calculatedCost;
      }

      t.startDate = minStart;
      t.endDate = maxEnd;
      t.displayEndDate = maxDisplayEnd;
      t.duration = countWorkingDays(minStart, maxEnd, data.calendar);
      t.completion = totalDurWeight > 0 ? Math.round(weightedComplete / totalDurWeight) : 0;
      t.calculatedCost = t.costCalculated ? Math.round(totalChildCost * 100) / 100 : t.costManualValue;
    } else {
      t.isSummary = false;
    }
  }

  // Critical Path Method (CPM)
  // Find project minStart and maxEnd
  const allTasks = Array.from(taskMap.values());
  if (allTasks.length > 0) {
    let projectStart = allTasks[0].startDate;
    let projectEnd = allTasks[0].endDate;
    for (const t of allTasks) {
      if (t.startDate < projectStart) projectStart = t.startDate;
      if (t.endDate > projectEnd) projectEnd = t.endDate;
    }

    const earlyStart = new Map<number, number>();
    const earlyFinish = new Map<number, number>();
    const lateStart = new Map<number, number>();
    const lateFinish = new Map<number, number>();

    for (const t of allTasks) {
      const es = workingDayDiff(projectStart, t.startDate, data.calendar);
      const ef = workingDayDiff(projectStart, t.endDate, data.calendar);
      earlyStart.set(t.id, es);
      earlyFinish.set(t.id, ef);
    }

    const projectFinishOffset = Math.max(...Array.from(earlyFinish.values()), 0);

    // Backward pass in reverse topological order
    for (let i = topoOrder.length - 1; i >= 0; i--) {
      const id = topoOrder[i];
      const t = taskMap.get(id)!;
      const dur = t.isMilestone ? 0 : Math.max(1, t.duration);
      const outDeps = outgoing.get(id) ?? [];

      let lf = projectFinishOffset;
      let ls = lf - dur;

      if (outDeps.length > 0) {
        let minLF = Infinity;
        let minLS = Infinity;
        for (const dep of outDeps) {
          const succLS = lateStart.get(dep.successorId) ?? projectFinishOffset;
          const succLF = lateFinish.get(dep.successorId) ?? projectFinishOffset;
          if (dep.type === 'FS') {
            minLF = Math.min(minLF, succLS - dep.lag);
          } else if (dep.type === 'SS') {
            minLS = Math.min(minLS, succLS - dep.lag);
          } else if (dep.type === 'FF') {
            minLF = Math.min(minLF, succLF - dep.lag);
          } else if (dep.type === 'SF') {
            minLS = Math.min(minLS, succLF - dep.lag);
          }
        }
        if (minLF !== Infinity && minLS !== Infinity) {
          lf = Math.min(minLF, minLS + dur);
          ls = lf - dur;
        } else if (minLF !== Infinity) {
          lf = minLF;
          ls = lf - dur;
        } else if (minLS !== Infinity) {
          ls = minLS;
          lf = ls + dur;
        }
      }

      lateFinish.set(id, lf);
      lateStart.set(id, ls);
    }

    for (const t of taskMap.values()) {
      const ef = earlyFinish.get(t.id) ?? 0;
      const lf = lateFinish.get(t.id) ?? projectFinishOffset;
      const slack = Math.max(0, lf - ef);
      t.slack = slack;
      t.isCritical = slack === 0;
    }

    // Ensure summary tasks reflect if any child is critical
    for (let i = ordered.length - 1; i >= 0; i--) {
      const t = taskMap.get(ordered[i].id)!;
      const kids = childrenMap.get(t.id);
      if (kids && kids.length > 0) {
        t.isCritical = kids.some((k) => k.isCritical);
      }
    }
  }

  const finalTasks = ordered.map((o) => taskMap.get(o.id)!);
  return {
    ...data,
    tasks: finalTasks,
    dependencies: validDeps,
  };
}

/**
 * Computes daily resource load for a resource on a given date.
 */
export function getResourceDailyLoad(
  resource: HumanResource,
  dateStr: string,
  allocations: ResourceAllocation[],
  taskMap: Map<number, TaskItem>,
  calendar: ProjectCalendar
): { totalLoad: number; items: Array<{ task: TaskItem; load: number }> } {
  if (!isWorkingDay(dateStr, calendar)) {
    return { totalLoad: 0, items: [] };
  }
  // Check resource daysOff
  for (const off of resource.daysOff) {
    if (dateStr >= off.start && dateStr <= off.end) {
      return { totalLoad: 0, items: [] };
    }
  }

  let totalLoad = 0;
  const items: Array<{ task: TaskItem; load: number }> = [];

  for (const alloc of allocations) {
    if (alloc.resourceId !== resource.id) continue;
    const task = taskMap.get(alloc.taskId);
    if (!task || task.isMilestone || task.isSummary) continue;
    if (dateStr >= task.startDate && dateStr < task.endDate) {
      totalLoad += alloc.load;
      items.push({ task, load: alloc.load });
    }
  }

  return { totalLoad, items };
}

export function getResourceSummaryStats(
  resource: HumanResource,
  allocations: ResourceAllocation[],
  taskMap: Map<number, TaskItem>
): { totalLoadDays: number; totalCost: number; taskCount: number } {
  let totalLoadDays = 0;
  let totalCost = 0;
  let taskCount = 0;

  for (const alloc of allocations) {
    if (alloc.resourceId !== resource.id) continue;
    const task = taskMap.get(alloc.taskId);
    if (!task) continue;
    taskCount++;
    const effortDays = (task.duration * alloc.load) / 100;
    totalLoadDays += effortDays;
    totalCost += effortDays * resource.standardRate;
  }

  return {
    totalLoadDays: Math.round(totalLoadDays * 10) / 10,
    totalCost: Math.round(totalCost * 100) / 100,
    taskCount,
  };
}
