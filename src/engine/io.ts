import {
  Baseline,
  CalendarEvent,
  ConstraintType,
  CustomColumnDef,
  CustomPropertyType,
  DependencyHardness,
  HumanResource,
  ProjectData,
  ResourceAllocation,
  Role,
  TaskColumnConfig,
  TaskDependency,
  TaskItem,
  TaskPriority,
} from '../types/gantt';
import { recalculateProject } from './scheduler';
import { formatJalaliNumeric, formatJalaliShort, toPersianDigits } from './jalali';
export { exportGanttToExcelXlsx as exportToExcelXlsx } from './excelExport';

export const DEFAULT_ROLES: Role[] = [
  { id: 'Default:0', name: 'تعریف‌نشده' },
  { id: 'Default:1', name: 'مدیر پروژه' },
];

export const DEFAULT_TASK_COLUMNS: TaskColumnConfig[] = [
  { id: 'outline', name: '#', visible: true, width: 52 },
  { id: 'name', name: 'نام فعالیت', visible: true, width: 230 },
  { id: 'startDate', name: 'تاریخ شروع', visible: true, width: 108 },
  { id: 'displayEndDate', name: 'تاریخ پایان', visible: true, width: 108 },
  { id: 'duration', name: 'مدت', visible: true, width: 74 },
  { id: 'completion', name: 'پیشرفت', visible: true, width: 78 },
  { id: 'cost', name: 'هزینه', visible: false, width: 90 },
  { id: 'resources', name: 'منابع', visible: false, width: 150 },
  { id: 'predecessors', name: 'پیشنیازها', visible: false, width: 112 },
  { id: 'priority', name: 'اولویت', visible: false, width: 86 },
  { id: 'id', name: 'شناسه', visible: false, width: 52 },
  { id: 'isCritical', name: 'بحرانی', visible: false, width: 76 },
];

function constraintFromXml(val: string | null): ConstraintType {
  switch (val) {
    case '1':
      return 'SS';
    case '3':
      return 'FF';
    case '4':
      return 'SF';
    case '2':
    default:
      return 'FS';
  }
}

function constraintToXml(type: ConstraintType): string {
  switch (type) {
    case 'SS':
      return '1';
    case 'FF':
      return '3';
    case 'SF':
      return '4';
    case 'FS':
    default:
      return '2';
  }
}

function priorityFromXml(val: string | null): TaskPriority {
  switch (val) {
    case '3':
      return 'LOWEST';
    case '0':
      return 'LOW';
    case '2':
      return 'HIGH';
    case '4':
      return 'HIGHEST';
    case '1':
    default:
      return 'NORMAL';
  }
}

function priorityToXml(p: TaskPriority): string {
  switch (p) {
    case 'LOWEST':
      return '3';
    case 'LOW':
      return '0';
    case 'HIGH':
      return '2';
    case 'HIGHEST':
      return '4';
    case 'NORMAL':
    default:
      return '1';
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function randomUid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Parses a GanttProject (.gan) XML string into ProjectData.
 */
export function parseGanXml(xmlText: string): ProjectData {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('فایل XML گانت‌پروژه (.gan) معتبر نیست.');
  }

  const projectEl = doc.querySelector('project');
  if (!projectEl) {
    throw new Error('عنصر اصلی <project> در فایل یافت نشد.');
  }

  const name = projectEl.getAttribute('name') || 'پروژه بدون عنوان';
  const company = projectEl.getAttribute('company') || '';
  const webLink = projectEl.getAttribute('webLink') || '';
  const viewDate = projectEl.getAttribute('view-date') || '2026-11-15';
  const description = projectEl.querySelector(':scope > description')?.textContent?.trim() || '';

  // Zoom state
  const ganttViewEl = Array.from(projectEl.querySelectorAll(':scope > view')).find(
    (v) => v.getAttribute('id') === 'gantt-chart'
  );
  let zoomLevel = 2;
  const zoomStr = ganttViewEl?.getAttribute('zooming-state') || '';
  const zoomMatch = zoomStr.match(/:(\d+)/);
  if (zoomMatch) {
    zoomLevel = Math.min(7, Math.max(0, parseInt(zoomMatch[1], 10)));
  }

  // Calendar
  const defaultWeekEl = projectEl.querySelector('calendars default-week');
  const weekends = [
    defaultWeekEl?.getAttribute('sun') === '1',
    defaultWeekEl?.getAttribute('mon') === '1',
    defaultWeekEl?.getAttribute('tue') === '1',
    defaultWeekEl?.getAttribute('wed') === '1',
    defaultWeekEl?.getAttribute('thu') === '1',
    defaultWeekEl?.getAttribute('fri') === '1',
    defaultWeekEl?.getAttribute('sat') === '1',
  ];
  if (!defaultWeekEl) {
    weekends[0] = true;
    weekends[6] = true;
  }
  const onlyShowWeekends =
    projectEl.querySelector('calendars only-show-weekends')?.getAttribute('value') === 'true';

  const events: CalendarEvent[] = [];
  projectEl.querySelectorAll('calendars > date').forEach((dateEl, idx) => {
    const y = dateEl.getAttribute('year');
    const m = (dateEl.getAttribute('month') || '1').padStart(2, '0');
    const d = (dateEl.getAttribute('date') || '1').padStart(2, '0');
    const typeAttr = dateEl.getAttribute('type') === 'WORKING_DAY' ? 'WORKING_DAY' : 'HOLIDAY';
    const title = dateEl.textContent?.trim() || (typeAttr === 'HOLIDAY' ? 'تعطیل رسمی' : 'روز کاری');
    const recurring = !y;
    const yearStr = y || '2000';
    events.push({
      id: `cal-evt-${idx}`,
      date: `${yearStr}-${m}-${d}`,
      type: typeAttr,
      title,
      recurring,
    });
  });

  // Custom task properties
  const customColumns: CustomColumnDef[] = [];
  projectEl.querySelectorAll('tasks > taskproperties > taskproperty[type="custom"]').forEach((propEl) => {
    const id = propEl.getAttribute('id') || '';
    const propName = propEl.getAttribute('name') || id;
    const vt = (propEl.getAttribute('valuetype') || 'text') as CustomPropertyType;
    const defaultValue = propEl.getAttribute('defaultvalue') || undefined;
    if (id) {
      customColumns.push({ id, name: propName, type: vt, defaultValue });
    }
  });

  // Tasks & Dependencies
  const tasks: TaskItem[] = [];
  const dependencies: TaskDependency[] = [];
  let orderCounter = 0;

  const walkTaskNodes = (parentEl: Element, parentId: number | null, depth: number) => {
    const childTaskEls = Array.from(parentEl.children).filter((el) => el.tagName === 'task');
    childTaskEls.forEach((tEl, idx) => {
      const id = parseInt(tEl.getAttribute('id') || String(orderCounter + 1), 10);
      const uid = tEl.getAttribute('uid') || randomUid();
      const tName = tEl.getAttribute('name') || `فعالیت ${id}`;
      const startDate = tEl.getAttribute('start') || viewDate;
      const isMilestone = tEl.getAttribute('meeting') === 'true';
      const rawDur = parseInt(tEl.getAttribute('duration') || '1', 10);
      const duration = isMilestone ? 0 : Math.max(1, isNaN(rawDur) ? 1 : rawDur);
      const completion = Math.min(100, Math.max(0, parseInt(tEl.getAttribute('complete') || '0', 10) || 0));
      const color = tEl.getAttribute('color') || '#3b82f6';
      const expanded = tEl.getAttribute('expand') !== 'false';
      const priority = priorityFromXml(tEl.getAttribute('priority'));
      const thirdDate = tEl.getAttribute('thirdDate');
      const thirdDateConstraint = tEl.getAttribute('thirdDate-constraint') === '1';
      const costManualValue = parseFloat(tEl.getAttribute('cost-manual-value') || '0') || 0;
      const costCalculated = tEl.getAttribute('cost-calculated') !== 'false';
      const webLinkTask = tEl.getAttribute('webLink') || '';
      const notes =
        Array.from(tEl.children)
          .find((c) => c.tagName === 'notes')
          ?.textContent?.trim() || '';

      const customValues: Record<string, string | number | boolean> = {};
      Array.from(tEl.children)
        .filter((c) => c.tagName === 'customproperty')
        .forEach((cpEl) => {
          const propId = cpEl.getAttribute('taskproperty-id');
          const val = cpEl.getAttribute('value');
          if (propId && val !== null) {
            const def = customColumns.find((c) => c.id === propId);
            if (def?.type === 'boolean') customValues[propId] = val === 'true';
            else if (def?.type === 'int') customValues[propId] = parseInt(val, 10) || 0;
            else if (def?.type === 'double') customValues[propId] = parseFloat(val) || 0;
            else customValues[propId] = val;
          }
        });

      Array.from(tEl.children)
        .filter((c) => c.tagName === 'depend')
        .forEach((depEl, dIdx) => {
          const succId = parseInt(depEl.getAttribute('id') || '-1', 10);
          if (succId >= 0) {
            const type = constraintFromXml(depEl.getAttribute('type'));
            const lag = parseInt(depEl.getAttribute('difference') || '0', 10) || 0;
            const hardness: DependencyHardness =
              depEl.getAttribute('hardness') === 'Rubber' ? 'Rubber' : 'Strong';
            dependencies.push({
              id: `dep-${id}-${succId}-${dIdx}`,
              predecessorId: id,
              successorId: succId,
              type,
              lag,
              hardness,
            });
          }
        });

      orderCounter++;
      tasks.push({
        id,
        uid,
        name: tName,
        parentId,
        order: idx,
        expanded,
        startDate,
        endDate: startDate,
        displayEndDate: startDate,
        duration,
        isMilestone,
        completion,
        priority,
        color,
        notes,
        webLink: webLinkTask,
        earliestStart: thirdDate,
        earliestStartEnabled: thirdDateConstraint,
        costManualValue,
        costCalculated,
        calculatedCost: costManualValue,
        isCritical: false,
        slack: 0,
        isSummary: false,
        outlineNumber: '',
        depth,
        customValues,
      });

      walkTaskNodes(tEl, id, depth + 1);
    });
  };

  const tasksRoot = projectEl.querySelector(':scope > tasks');
  if (tasksRoot) {
    walkTaskNodes(tasksRoot, null, 0);
  }

  // Roles
  const roleMap = new Map<string, Role>();
  DEFAULT_ROLES.forEach((r) => roleMap.set(r.id, r));
  projectEl.querySelectorAll('roles > role').forEach((roleEl) => {
    const id = roleEl.getAttribute('id');
    const rName = roleEl.getAttribute('name');
    if (id !== null && rName) {
      roleMap.set(id, { id, name: rName });
    }
  });
  const roles = Array.from(roleMap.values());

  // Resources
  const resources: HumanResource[] = [];
  projectEl.querySelectorAll('resources > resource').forEach((resEl) => {
    const id = parseInt(resEl.getAttribute('id') || '0', 10);
    const rName = resEl.getAttribute('name') || `منبع ${id}`;
    const roleId = resEl.getAttribute('function') || 'Default:0';
    const email = resEl.getAttribute('contacts') || '';
    const phone = resEl.getAttribute('phone') || '';
    const rateEl = resEl.querySelector('rate[name="standard"]');
    const standardRate = parseFloat(rateEl?.getAttribute('value') || '0') || 0;
    resources.push({
      id,
      name: rName,
      roleId,
      email,
      phone,
      standardRate,
      daysOff: [],
      expanded: false,
    });
  });

  // Vacations -> Resource DaysOff
  projectEl.querySelectorAll('vacations > vacation').forEach((vacEl, idx) => {
    const start = vacEl.getAttribute('start');
    const end = vacEl.getAttribute('end');
    const resId = parseInt(vacEl.getAttribute('resourceid') || '-1', 10);
    const res = resources.find((r) => r.id === resId);
    if (res && start && end) {
      res.daysOff.push({ id: `vac-${idx}`, start, end });
    }
  });

  // Allocations
  const allocations: ResourceAllocation[] = [];
  projectEl.querySelectorAll('allocations > allocation').forEach((alEl, idx) => {
    const taskId = parseInt(alEl.getAttribute('task-id') || '-1', 10);
    const resourceId = parseInt(alEl.getAttribute('resource-id') || '-1', 10);
    const load = parseFloat(alEl.getAttribute('load') || '100') || 100;
    const responsible = alEl.getAttribute('responsible') === 'true';
    const roleId = alEl.getAttribute('function') || 'Default:0';
    if (taskId >= 0 && resourceId >= 0) {
      allocations.push({
        id: `alloc-${idx}`,
        taskId,
        resourceId,
        load,
        responsible,
        roleId,
      });
    }
  });

  // Baselines (<previous>)
  const baselines: Baseline[] = [];
  projectEl.querySelectorAll('previous > previous-tasks').forEach((prevEl, idx) => {
    const bName = prevEl.getAttribute('name') || `مبنای ${idx + 1}`;
    const snapTasks: Baseline['tasks'] = {};
    prevEl.querySelectorAll('previous-task').forEach((ptEl) => {
      const tid = parseInt(ptEl.getAttribute('id') || '-1', 10);
      const start = ptEl.getAttribute('start') || viewDate;
      const dur = parseInt(ptEl.getAttribute('duration') || '1', 10) || 0;
      const meeting = ptEl.getAttribute('meeting') === 'true';
      if (tid >= 0) {
        snapTasks[tid] = {
          taskId: tid,
          startDate: start,
          duration: meeting ? 0 : dur,
          endDate: start,
          isMilestone: meeting,
        };
      }
    });
    baselines.push({
      id: `baseline-${idx}`,
      name: bName,
      createdAt: new Date().toISOString().slice(0, 10),
      tasks: snapTasks,
    });
  });

  // Task columns
  const taskColumns: TaskColumnConfig[] = DEFAULT_TASK_COLUMNS.map((c) => ({ ...c }));
  customColumns.forEach((cc) => {
    taskColumns.push({
      id: cc.id,
      name: cc.name,
      visible: cc.id === 'tpc0',
      width: 96,
      isCustom: true,
    });
  });

  const projectData: ProjectData = {
    name,
    company,
    webLink,
    description,
    viewDate,
    calendar: {
      weekends,
      onlyShowWeekends,
      events,
    },
    tasks,
    dependencies,
    roles,
    resources,
    allocations,
    baselines,
    activeBaselineId: null,
    customColumns,
    taskColumns,
    criticalPathEnabled: false,
    zoomLevel,
    activeFilter: 'all',
  };

  return recalculateProject(projectData);
}

/**
 * Serializes ProjectData into valid GanttProject (.gan) XML.
 */
export function exportToGanXml(project: ProjectData): string {
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<project name="${escapeXml(project.name)}" company="${escapeXml(project.company)}" webLink="${escapeXml(
      project.webLink
    )}" view-date="${project.viewDate}" view-index="0" version="3.4.3401" locale="en">`
  );
  lines.push(`    <description><![CDATA[${project.description}]]></description>`);
  lines.push(`    <view zooming-state="default:${project.zoomLevel}" id="gantt-chart">`);
  project.taskColumns
    .filter((c) => c.visible)
    .forEach((col, order) => {
      lines.push(
        `        <field id="${escapeXml(col.id)}" name="${escapeXml(col.name)}" width="${col.width}" order="${order}"/>`
      );
    });
  lines.push('    </view>');

  // Calendars
  const w = project.calendar.weekends;
  lines.push('    <calendars>');
  lines.push('        <day-types>');
  lines.push('            <day-type id="0"/>');
  lines.push('            <day-type id="1"/>');
  lines.push(
    `            <default-week id="1" name="default" sun="${w[0] ? 1 : 0}" mon="${w[1] ? 1 : 0}" tue="${
      w[2] ? 1 : 0
    }" wed="${w[3] ? 1 : 0}" thu="${w[4] ? 1 : 0}" fri="${w[5] ? 1 : 0}" sat="${w[6] ? 1 : 0}"/>`
  );
  lines.push(`            <only-show-weekends value="${project.calendar.onlyShowWeekends}"/>`);
  lines.push('        </day-types>');
  project.calendar.events.forEach((evt) => {
    const [y, m, d] = evt.date.split('-').map((n) => parseInt(n, 10));
    const yearAttr = evt.recurring ? '' : ` year="${y}"`;
    lines.push(
      `        <date${yearAttr} month="${m}" date="${d}" type="${evt.type}"><![CDATA[${evt.title}]]></date>`
    );
  });
  lines.push('    </calendars>');

  // Tasks
  lines.push('    <tasks empty-milestones="true">');
  if (project.customColumns.length > 0) {
    lines.push('        <taskproperties>');
    project.customColumns.forEach((cc) => {
      lines.push(
        `            <taskproperty id="${escapeXml(cc.id)}" name="${escapeXml(cc.name)}" type="custom" valuetype="${cc.type}"${
          cc.defaultValue ? ` defaultvalue="${escapeXml(cc.defaultValue)}"` : ''
        }/>`
      );
    });
    lines.push('        </taskproperties>');
  }

  const childrenByParent = new Map<number | null, TaskItem[]>();
  project.tasks.forEach((t) => {
    const list = childrenByParent.get(t.parentId) ?? [];
    list.push(t);
    childrenByParent.set(t.parentId, list);
  });

  const renderTask = (task: TaskItem, indent: string) => {
    const kids = childrenByParent.get(task.id) ?? [];
    const deps = project.dependencies.filter((d) => d.predecessorId === task.id);
    const attrs = [
      `id="${task.id}"`,
      `uid="${escapeXml(task.uid)}"`,
      `name="${escapeXml(task.name)}"`,
      `color="${escapeXml(task.color)}"`,
      `meeting="${task.isMilestone}"`,
      `start="${task.startDate}"`,
      `duration="${task.duration}"`,
      `complete="${task.completion}"`,
      `priority="${priorityToXml(task.priority)}"`,
      `expand="${task.expanded}"`,
      `cost-manual-value="${task.costManualValue}"`,
      `cost-calculated="${task.costCalculated}"`,
    ];
    if (task.earliestStart) {
      attrs.push(`thirdDate="${task.earliestStart}"`);
      attrs.push(`thirdDate-constraint="${task.earliestStartEnabled ? '1' : '0'}"`);
    }
    if (task.webLink) {
      attrs.push(`webLink="${escapeXml(task.webLink)}"`);
    }

    const hasChildren =
      kids.length > 0 ||
      deps.length > 0 ||
      Boolean(task.notes) ||
      Object.keys(task.customValues).length > 0;

    if (!hasChildren) {
      lines.push(`${indent}<task ${attrs.join(' ')}/>`);
      return;
    }

    lines.push(`${indent}<task ${attrs.join(' ')}>`);
    if (task.notes) {
      lines.push(`${indent}    <notes><![CDATA[${task.notes}]]></notes>`);
    }
    deps.forEach((dep) => {
      lines.push(
        `${indent}    <depend id="${dep.successorId}" type="${constraintToXml(dep.type)}" difference="${dep.lag}" hardness="${dep.hardness}"/>`
      );
    });
    Object.entries(task.customValues).forEach(([k, v]) => {
      lines.push(`${indent}    <customproperty taskproperty-id="${escapeXml(k)}" value="${escapeXml(String(v))}"/>`);
    });
    kids.forEach((kid) => renderTask(kid, indent + '    '));
    lines.push(`${indent}</task>`);
  };

  (childrenByParent.get(null) ?? []).forEach((t) => renderTask(t, '        '));
  lines.push('    </tasks>');

  // Resources
  lines.push('    <resources>');
  project.resources.forEach((r) => {
    lines.push(
      `        <resource id="${r.id}" name="${escapeXml(r.name)}" function="${escapeXml(
        r.roleId
      )}" contacts="${escapeXml(r.email)}" phone="${escapeXml(r.phone)}">`
    );
    lines.push(`            <rate name="standard" value="${r.standardRate}"/>`);
    lines.push('        </resource>');
  });
  lines.push('    </resources>');

  // Allocations
  lines.push('    <allocations>');
  project.allocations.forEach((a) => {
    lines.push(
      `        <allocation task-id="${a.taskId}" resource-id="${a.resourceId}" function="${escapeXml(
        a.roleId
      )}" responsible="${a.responsible}" load="${a.load.toFixed(1)}"/>`
    );
  });
  lines.push('    </allocations>');

  // Vacations
  lines.push('    <vacations>');
  project.resources.forEach((r) => {
    r.daysOff.forEach((d) => {
      lines.push(`        <vacation start="${d.start}" end="${d.end}" resourceid="${r.id}"/>`);
    });
  });
  lines.push('    </vacations>');

  // Baselines
  lines.push('    <previous>');
  project.baselines.forEach((b) => {
    lines.push(`        <previous-tasks name="${escapeXml(b.name)}">`);
    Object.values(b.tasks).forEach((bt) => {
      lines.push(
        `            <previous-task id="${bt.taskId}" start="${bt.startDate}" duration="${bt.duration}" meeting="${bt.isMilestone}" super="false"/>`
      );
    });
    lines.push('        </previous-tasks>');
  });
  lines.push('    </previous>');

  // Roles
  lines.push('    <roles roleset-name="Default"/>');
  const customRoles = project.roles.filter((r) => !r.id.startsWith('Default:'));
  if (customRoles.length > 0) {
    lines.push('    <roles>');
    customRoles.forEach((r) => {
      lines.push(`        <role id="${escapeXml(r.id)}" name="${escapeXml(r.name)}"/>`);
    });
    lines.push('    </roles>');
  }

  lines.push('</project>');
  return lines.join('\n');
}

function csvCell(val: string | number | boolean): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports tasks and resources to CSV format matching GanttProject's CSV structure.
 */
export function exportToCsv(project: ProjectData): string {
  const resourceMap = new Map(project.resources.map((r) => [r.id, r]));
  const roleMap = new Map(project.roles.map((r) => [r.id, r.name]));

  const rows: string[] = [];
  rows.push(
    [
      'شناسه',
      'کد ساختاری',
      'نام فعالیت',
      'تاریخ شروع (شمسی)',
      'تاریخ پایان (شمسی)',
      'مدت (روز)',
      'درصد پیشرفت',
      'هزینه',
      'منابع',
      'پیشنیازها',
      'مسیر بحرانی',
      'یادداشت‌ها',
    ]
      .map(csvCell)
      .join(',')
  );

  project.tasks.forEach((t) => {
    const allocs = project.allocations
      .filter((a) => a.taskId === t.id)
      .map((a) => `${resourceMap.get(a.resourceId)?.name ?? a.resourceId} (${a.load}%)`)
      .join('؛ ');
    const preds = project.dependencies
      .filter((d) => d.successorId === t.id)
      .map((d) => `${d.predecessorId}:${d.type}${d.lag ? (d.lag > 0 ? `+${d.lag}` : d.lag) : ''}`)
      .join('؛ ');
    rows.push(
      [
        t.id,
        t.outlineNumber,
        t.name,
        formatJalaliNumeric(t.startDate),
        formatJalaliNumeric(t.displayEndDate),
        t.duration,
        t.completion,
        t.calculatedCost,
        allocs,
        preds,
        t.isCritical ? 'بله' : 'خیر',
        t.notes,
      ]
        .map(csvCell)
        .join(',')
    );
  });

  rows.push('');
  rows.push(['شناسه منبع', 'نام', 'نقش پیش‌فرض', 'ایمیل', 'تلفن', 'نرخ روزانه'].map(csvCell).join(','));
  project.resources.forEach((r) => {
    rows.push(
      [r.id, r.name, roleMap.get(r.roleId) ?? r.roleId, r.email, r.phone, r.standardRate].map(csvCell).join(',')
    );
  });

  return '\uFEFF' + rows.join('\n');
}

export type CalendarProvider =
  | 'outlook-desktop'
  | 'outlook-web'
  | 'google'
  | 'apple'
  | 'standard';

export interface CalendarExportOptions {
  provider?: CalendarProvider;
  scope?: 'all' | 'milestones' | 'critical';
  includeAlarm?: boolean;
  includeJalaliInTitle?: boolean;
}

function escapeIcsText(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Exports project tasks to RFC 5545 iCalendar (.ics) tailored for Outlook, Google Calendar, Apple Calendar, or standard clients.
 */
export function exportToIcs(
  project: ProjectData,
  options: CalendarExportOptions = {}
): string {
  const {
    provider = 'standard',
    scope = 'all',
    includeAlarm = true,
    includeJalaliInTitle = true,
  } = options;

  const filteredTasks = project.tasks.filter((t) => {
    if (scope === 'milestones') return t.isMilestone;
    if (scope === 'critical') return t.isCritical;
    return !t.isSummary;
  });
  const tasksToExport = filteredTasks.length > 0 ? filteredTasks : project.tasks;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AsanSaz GanttProject//FA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(project.name)}`,
    'X-WR-TIMEZONE:Asia/Tehran',
  ];

  if (provider === 'outlook-desktop' || provider === 'outlook-web') {
    lines.push('X-MS-OLK-FORCEINSPECTOROPEN:TRUE');
    lines.push(`X-WR-CALDESC:${escapeIcsText(project.description || `برنامه زمان‌بندی ${project.name}`)}`);
  }

  // Standard Asia/Tehran VTIMEZONE block for Outlook / Apple / Google compatibility
  lines.push(
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tehran',
    'X-LIC-LOCATION:Asia/Tehran',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0330',
    'TZOFFSETTO:+0330',
    'TZNAME:+0330',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE'
  );

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  tasksToExport.forEach((t) => {
    const dtStart = t.startDate.replace(/-/g, '');
    // RFC 5545 all-day DTEND is exclusive (t.endDate is already exclusive for non-milestones)
    const dtEnd = t.isMilestone
      ? dtStart
      : (t.endDate || t.startDate).replace(/-/g, '');

    const jalaliRange = t.isMilestone
      ? formatJalaliShort(t.startDate)
      : `${formatJalaliShort(t.startDate)} تا ${formatJalaliShort(t.displayEndDate)}`;

    const prefix = t.isMilestone ? '[نقطه عطف] ' : '';
    const titleSuffix = includeJalaliInTitle ? ` (${formatJalaliNumeric(t.startDate)})` : '';
    const summary = `${prefix}${t.name}${titleSuffix}`;

    const descLines = [
      `پروژه: ${project.name}`,
      project.company ? `سازمان: ${project.company}` : '',
      `بازه شمسی: ${jalaliRange}`,
      `مدت: ${toPersianDigits(t.duration)} روز کاری | پیشرفت: ${toPersianDigits(t.completion)}٪`,
      t.isCritical ? 'وضعیت: مسیر بحرانی' : '',
      t.notes ? `یادداشت: ${t.notes}` : '',
    ].filter(Boolean);

    const categories = [
      project.name,
      t.isMilestone ? 'نقطه عطف' : 'فعالیت',
      t.isCritical ? 'مسیر بحرانی' : '',
    ]
      .filter(Boolean)
      .map(escapeIcsText)
      .join(',');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${t.uid}@asansaz-ganttproject`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    if (dtEnd && dtEnd > dtStart) {
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    }
    lines.push(`DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`);
    lines.push(`CATEGORIES:${categories}`);
    lines.push('TRANSP:TRANSPARENT');
    if (provider === 'outlook-desktop' || provider === 'outlook-web') {
      lines.push('X-MICROSOFT-CDO-BUSYSTATUS:BUSY');
      lines.push(t.isCritical ? 'PRIORITY:1' : 'PRIORITY:5');
    }
    if (includeAlarm) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`یادآوری شروع: ${t.name}`)}`,
        'TRIGGER:-P1D',
        'END:VALARM'
      );
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Builds a direct Google Calendar "Add Event" URL for a project task or milestone.
 */
export function buildGoogleCalendarUrl(task: TaskItem, project: ProjectData): string {
  const start = task.startDate.replace(/-/g, '');
  const end = (task.isMilestone ? task.startDate : task.endDate || task.startDate).replace(
    /-/g,
    ''
  );
  const title = `${task.isMilestone ? '[نقطه عطف] ' : ''}${task.name} — ${project.name}`;
  const details = `پروژه: ${project.name}\nشروع شمسی: ${formatJalaliShort(task.startDate)}\nپایان شمسی: ${formatJalaliShort(task.displayEndDate)}\nمدت: ${toPersianDigits(task.duration)} روز کاری${task.notes ? `\n${task.notes}` : ''}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Builds a direct Outlook Web (Microsoft 365 / Outlook.com) "Add Event" URL for a task or milestone.
 */
export function buildOutlookWebCalendarUrl(task: TaskItem, project: ProjectData): string {
  const title = `${task.isMilestone ? '[نقطه عطف] ' : ''}${task.name} — ${project.name}`;
  const body = `پروژه: ${project.name}\nشروع شمسی: ${formatJalaliShort(task.startDate)}\nپایان شمسی: ${formatJalaliShort(task.displayEndDate)}\nمدت: ${toPersianDigits(task.duration)} روز کاری${task.notes ? `\n${task.notes}` : ''}`;
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: title,
    startdt: `${task.startDate}T08:00:00`,
    enddt: `${task.displayEndDate || task.startDate}T17:00:00`,
    allday: 'true',
    body,
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
