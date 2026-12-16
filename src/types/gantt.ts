export type ViewType = 'gantt' | 'resources' | 'pert';

export type ProjectMode = 'simple' | 'pro';

export type TaskPriority = 'LOWEST' | 'LOW' | 'NORMAL' | 'HIGH' | 'HIGHEST';

export type ConstraintType = 'FS' | 'SS' | 'FF' | 'SF';

export type DependencyHardness = 'Strong' | 'Rubber';

export type CalendarEventType = 'HOLIDAY' | 'WORKING_DAY';

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  type: CalendarEventType;
  title: string;
  recurring?: boolean;
}

export interface ProjectCalendar {
  /** 0 = Sunday .. 6 = Saturday; true means weekend (non-working) */
  weekends: boolean[];
  onlyShowWeekends: boolean;
  events: CalendarEvent[];
}

export type CustomPropertyType = 'text' | 'int' | 'double' | 'boolean' | 'date';

export interface CustomColumnDef {
  id: string;
  name: string;
  type: CustomPropertyType;
  defaultValue?: string;
}

export interface TaskColumnConfig {
  id: string;
  name: string;
  visible: boolean;
  width: number;
  isCustom?: boolean;
}

export interface TaskItem {
  id: number;
  uid: string;
  name: string;
  parentId: number | null;
  order: number;
  expanded: boolean;
  startDate: string; // YYYY-MM-DD
  /** Calculated exclusive end date (YYYY-MM-DD) */
  endDate: string;
  /** Calculated inclusive last working day (YYYY-MM-DD) */
  displayEndDate: string;
  duration: number; // working days (0 for milestone)
  isMilestone: boolean;
  completion: number; // 0..100
  priority: TaskPriority;
  color: string;
  notes: string;
  webLink: string;
  earliestStart: string | null;
  earliestStartEnabled: boolean;
  costManualValue: number;
  costCalculated: boolean;
  calculatedCost: number;
  isCritical: boolean;
  slack: number;
  isSummary: boolean;
  outlineNumber: string;
  depth: number;
  customValues: Record<string, string | number | boolean>;
}

export interface TaskDependency {
  id: string;
  predecessorId: number;
  successorId: number;
  type: ConstraintType;
  lag: number; // working days
  hardness: DependencyHardness;
}

export interface Role {
  id: string;
  name: string;
}

export interface DaysOffRange {
  id: string;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD (inclusive)
}

export interface HumanResource {
  id: number;
  name: string;
  roleId: string;
  email: string;
  phone: string;
  standardRate: number;
  daysOff: DaysOffRange[];
  expanded: boolean;
}

export interface ResourceAllocation {
  id: string;
  taskId: number;
  resourceId: number;
  load: number; // percentage e.g. 100
  responsible: boolean;
  roleId: string;
}

export interface BaselineTaskSnapshot {
  taskId: number;
  startDate: string;
  duration: number;
  endDate: string;
  isMilestone: boolean;
}

export interface Baseline {
  id: string;
  name: string;
  createdAt: string;
  tasks: Record<number, BaselineTaskSnapshot>;
}

export type BuiltInFilterId =
  | 'all'
  | 'incomplete'
  | 'dueToday'
  | 'overdue'
  | 'inProgressToday'
  | 'critical';

export interface ProjectData {
  name: string;
  company: string;
  webLink: string;
  description: string;
  viewDate: string;
  calendar: ProjectCalendar;
  tasks: TaskItem[];
  dependencies: TaskDependency[];
  roles: Role[];
  resources: HumanResource[];
  allocations: ResourceAllocation[];
  baselines: Baseline[];
  activeBaselineId: string | null;
  customColumns: CustomColumnDef[];
  taskColumns: TaskColumnConfig[];
  criticalPathEnabled: boolean;
  zoomLevel: number; // 0..7
  activeFilter: BuiltInFilterId;
  mode?: ProjectMode;
}

export interface ZoomLevelSpec {
  level: number;
  label: string;
  topUnit: 'week' | 'month' | 'quarter' | 'year';
  bottomUnit: 'day' | 'week' | 'month';
  dayWidthPx: number;
}
