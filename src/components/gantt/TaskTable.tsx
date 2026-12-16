import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, Diamond, Folder, Info } from 'lucide-react';
import { formatShortDate } from '../../engine/calendar';
import { formatPersianNumber, toEnglishDigits, toPersianDigits } from '../../engine/jalali';
import {
  CustomColumnDef,
  HumanResource,
  ProjectMode,
  ResourceAllocation,
  TaskColumnConfig,
  TaskDependency,
  TaskItem,
  TaskPriority,
} from '../../types/gantt';
import { JalaliDateInput } from '../common/JalaliDateInput';

export const GANTT_ROW_HEIGHT = 38;
export const GANTT_HEADER_HEIGHT = 52;

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOWEST: 'بسیار کم',
  LOW: 'کم',
  NORMAL: 'عادی',
  HIGH: 'زیاد',
  HIGHEST: 'بسیار زیاد',
};

interface TaskTableProps {
  projectMode: ProjectMode;
  tasks: TaskItem[];
  allTasks: TaskItem[];
  columns: TaskColumnConfig[];
  customColumns: CustomColumnDef[];
  dependencies: TaskDependency[];
  allocations: ResourceAllocation[];
  resources: HumanResource[];
  selectedIds: number[];
  criticalPathEnabled: boolean;
  onSelectTask: (taskId: number, mode: 'single' | 'toggle' | 'range') => void;
  onToggleExpand: (taskId: number) => void;
  onUpdateTask: (taskId: number, patch: Partial<TaskItem>) => void;
  onOpenTaskModal: (taskId: number) => void;
  onResizeColumn: (colId: string, width: number) => void;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  onBodyScroll: (e: React.UIEvent<HTMLDivElement>) => void;
}

export const TaskTable: React.FC<TaskTableProps> = ({
  projectMode,
  tasks,
  allTasks,
  columns,
  customColumns,
  dependencies,
  allocations,
  resources,
  selectedIds,
  criticalPathEnabled,
  onSelectTask,
  onToggleExpand,
  onUpdateTask,
  onOpenTaskModal,
  onResizeColumn,
  bodyRef,
  onBodyScroll,
}) => {
  const headerRef = useRef<HTMLDivElement>(null);
  const [editingCell, setEditingCell] = useState<{ taskId: number; colId: string } | null>(null);
  const [draftValue, setDraftValue] = useState<string>('');

  const SIMPLE_COLUMN_IDS = new Set([
    'outline',
    'name',
    'startDate',
    'displayEndDate',
    'duration',
    'completion',
  ]);
  const visibleCols =
    projectMode === 'simple'
      ? columns.filter((c) => SIMPLE_COLUMN_IDS.has(c.id))
      : columns.filter((c) => c.visible);
  const totalWidth = visibleCols.reduce((sum, c) => sum + c.width, 0);
  const selectedSet = new Set(selectedIds);
  const resourceMap = new Map(resources.map((r) => [r.id, r]));
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));

  const syncHeaderScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (headerRef.current) {
      headerRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
    onBodyScroll(e);
  };

  const startEdit = (task: TaskItem, colId: string) => {
    if (task.isSummary && ['startDate', 'duration', 'completion'].includes(colId)) {
      return;
    }
    let initial = '';
    if (colId === 'name') initial = task.name;
    else if (colId === 'startDate') initial = task.startDate;
    else if (colId === 'duration') initial = String(task.duration);
    else if (colId === 'completion') initial = String(task.completion);
    else if (colId === 'cost') initial = String(task.costCalculated ? task.calculatedCost : task.costManualValue);
    else if (colId === 'priority') initial = task.priority;
    else {
      const customDef = customColumns.find((cc) => cc.id === colId);
      if (!customDef) return;
      if (customDef.type === 'boolean') {
        const cur = Boolean(task.customValues[colId]);
        onUpdateTask(task.id, {
          customValues: { ...task.customValues, [colId]: !cur },
        });
        return;
      }
      initial = String(task.customValues[colId] ?? customDef.defaultValue ?? '');
    }
    setEditingCell({ taskId: task.id, colId });
    setDraftValue(initial);
  };

  const commitEdit = (task: TaskItem, colId: string) => {
    setEditingCell(null);
    const normalized = toEnglishDigits(draftValue);
    if (colId === 'name') {
      const trimmed = draftValue.trim();
      if (trimmed && trimmed !== task.name) {
        onUpdateTask(task.id, { name: trimmed });
      }
    } else if (colId === 'startDate') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(normalized) && normalized !== task.startDate) {
        onUpdateTask(task.id, { startDate: normalized });
      }
    } else if (colId === 'duration') {
      const parsed = parseInt(normalized, 10);
      if (!isNaN(parsed) && parsed >= 0) {
        if (parsed === 0) {
          onUpdateTask(task.id, { duration: 0, isMilestone: true });
        } else {
          onUpdateTask(task.id, { duration: parsed, isMilestone: false });
        }
      }
    } else if (colId === 'completion') {
      const parsed = parseInt(normalized, 10);
      if (!isNaN(parsed)) {
        onUpdateTask(task.id, { completion: Math.min(100, Math.max(0, parsed)) });
      }
    } else if (colId === 'cost') {
      const parsed = parseFloat(normalized);
      if (!isNaN(parsed) && parsed >= 0) {
        onUpdateTask(task.id, { costCalculated: false, costManualValue: parsed });
      }
    } else if (colId === 'priority') {
      onUpdateTask(task.id, { priority: draftValue as TaskPriority });
    } else {
      const customDef = customColumns.find((cc) => cc.id === colId);
      if (customDef) {
        let parsedVal: string | number | boolean = draftValue;
        if (customDef.type === 'int') parsedVal = parseInt(normalized, 10) || 0;
        else if (customDef.type === 'double') parsedVal = parseFloat(normalized) || 0;
        onUpdateTask(task.id, {
          customValues: { ...task.customValues, [colId]: parsedVal },
        });
      }
    }
  };

  const startResize = (e: React.MouseEvent, colId: string, startWidth: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: MouseEvent) => {
      // In RTL, dragging left (smaller clientX) expands column width
      const nextWidth = Math.max(44, Math.min(480, startWidth + (startX - ev.clientX)));
      onResizeColumn(colId, nextWidth);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderCell = (task: TaskItem, col: TaskColumnConfig) => {
    const isEditing = editingCell?.taskId === task.id && editingCell?.colId === col.id;

    if (isEditing) {
      if (col.id === 'startDate') {
        return (
          <JalaliDateInput
            compact
            autoFocus
            value={draftValue}
            onChange={(iso) => {
              setDraftValue(iso);
              if (iso !== task.startDate) {
                onUpdateTask(task.id, { startDate: iso });
              }
            }}
            onBlurCommit={() => setEditingCell(null)}
            className="w-full"
          />
        );
      }

      if (col.id === 'priority') {
        return (
          <select
            autoFocus
            value={draftValue}
            onChange={(e) => {
              setDraftValue(e.target.value);
              onUpdateTask(task.id, { priority: e.target.value as TaskPriority });
              setEditingCell(null);
            }}
            onBlur={() => setEditingCell(null)}
            className="w-full h-7 px-1.5 text-xs bg-white border border-amber-500 rounded focus:outline-none"
          >
            <option value="LOWEST">بسیار کم</option>
            <option value="LOW">کم</option>
            <option value="NORMAL">عادی</option>
            <option value="HIGH">زیاد</option>
            <option value="HIGHEST">بسیار زیاد</option>
          </select>
        );
      }

      const inputType =
        col.id === 'duration' || col.id === 'completion' || col.id === 'cost' ? 'number' : 'text';

      return (
        <input
          autoFocus
          type={inputType}
          value={draftValue}
          onChange={(e) => setDraftValue(e.target.value)}
          onBlur={() => commitEdit(task, col.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitEdit(task, col.id);
            if (e.key === 'Escape') setEditingCell(null);
          }}
          className="w-full h-7 px-1.5 text-xs bg-white border border-amber-500 rounded text-slate-900 focus:outline-none tabular-nums"
        />
      );
    }

    switch (col.id) {
      case 'outline':
        return (
          <span className="text-[11px] font-mono-num text-slate-400 select-none">
            {toPersianDigits(task.outlineNumber)}
          </span>
        );
      case 'id':
        return <span className="text-xs font-mono-num text-slate-500">{toPersianDigits(task.id)}</span>;
      case 'name':
        return (
          <div
            className="flex items-center gap-1.5 min-w-0 w-full"
            style={{ paddingInlineStart: `${task.depth * 14}px` }}
          >
            {task.isSummary ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(task.id);
                }}
                aria-label={task.expanded ? 'بستن گروه' : 'باز کردن گروه'}
                className="w-4 h-4 flex items-center justify-center rounded hover:bg-slate-200 text-slate-500 shrink-0 cursor-pointer"
              >
                {task.expanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0 inline-flex items-center justify-center">
                {task.isMilestone ? (
                  <Diamond className="w-3 h-3 text-slate-700 fill-slate-700" />
                ) : (
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: task.color }}
                  />
                )}
              </span>
            )}
            {task.isSummary && (
              <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span
              className={`truncate text-xs ${
                task.isSummary
                  ? 'font-semibold text-slate-900'
                  : task.isMilestone
                    ? 'font-medium text-slate-800'
                    : 'text-slate-800'
              }`}
              title={task.name}
            >
              {task.name}
            </span>
            {criticalPathEnabled && task.isCritical && (
              <span className="mr-auto text-[10px] font-semibold text-red-700 shrink-0">
                بحرانی
              </span>
            )}
          </div>
        );
      case 'startDate':
        return (
          <span className="text-xs font-mono-num text-slate-600 truncate">
            {formatShortDate(task.startDate)}
          </span>
        );
      case 'displayEndDate':
        return (
          <span className="text-xs font-mono-num text-slate-600 truncate">
            {formatShortDate(task.displayEndDate)}
          </span>
        );
      case 'duration':
        return (
          <span className="text-xs font-mono-num text-slate-700 mr-auto whitespace-nowrap">
            {task.isMilestone ? '۰ روز' : `${toPersianDigits(task.duration)} روز`}
          </span>
        );
      case 'completion':
        return (
          <div className="flex items-center gap-1.5 w-full justify-end">
            <div className="w-8 h-1.5 bg-slate-200 rounded-full overflow-hidden shrink-0 hidden sm:block">
              <div
                className="h-full bg-slate-700"
                style={{ width: `${task.completion}%` }}
              />
            </div>
            <span className="text-xs font-mono-num text-slate-700 w-9 text-left">
              {toPersianDigits(task.completion)}٪
            </span>
          </div>
        );
      case 'cost':
        return (
          <span className="text-xs font-mono-num text-slate-700 mr-auto whitespace-nowrap">
            {formatPersianNumber(task.calculatedCost, 0)}
          </span>
        );
      case 'resources': {
        const assigned = allocations
          .filter((a) => a.taskId === task.id)
          .map((a) => resourceMap.get(a.resourceId)?.name)
          .filter(Boolean)
          .join('، ');
        return (
          <span className="text-xs text-slate-600 truncate" title={assigned}>
            {assigned || '—'}
          </span>
        );
      }
      case 'predecessors': {
        const preds = dependencies
          .filter((d) => d.successorId === task.id)
          .map((d) => {
            const p = taskMap.get(d.predecessorId);
            return p ? `${toPersianDigits(p.outlineNumber || p.id)} (${d.type})` : toPersianDigits(d.predecessorId);
          })
          .join('، ');
        return (
          <span className="text-xs font-mono-num text-slate-600 truncate" title={preds}>
            {preds || '—'}
          </span>
        );
      }
      case 'priority':
        return (
          <span className="text-xs text-slate-600">
            {PRIORITY_LABELS[task.priority] ?? task.priority}
          </span>
        );
      case 'isCritical':
        return (
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              task.isCritical ? 'text-red-700' : 'text-slate-400'
            }`}
          >
            {task.isCritical ? 'بحرانی' : `${toPersianDigits(task.slack)} روز`}
          </span>
        );
      default: {
        const customDef = customColumns.find((cc) => cc.id === col.id);
        const val = task.customValues[col.id];
        if (customDef?.type === 'boolean') {
          return (
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => {
                e.stopPropagation();
                onUpdateTask(task.id, {
                  customValues: { ...task.customValues, [col.id]: e.target.checked },
                });
              }}
              className="rounded border-slate-300 text-slate-900 focus:ring-amber-500 cursor-pointer"
            />
          );
        }
        return <span className="text-xs text-slate-600 truncate">{String(val ?? '—')}</span>;
      }
    }
  };

  return (
    <div className="flex flex-col h-full bg-white select-none min-w-0">
      {/* Header */}
      <div
        ref={headerRef}
        className="overflow-hidden border-b-2 border-sky-300 bg-sky-200/70 shrink-0"
        style={{ height: GANTT_HEADER_HEIGHT }}
      >
        <div
          className="flex items-stretch h-full border-r border-sky-300"
          style={{ width: totalWidth + 32 }}
        >
          {visibleCols.map((col) => {
            const alignEnd = ['duration', 'completion', 'cost'].includes(col.id);
            return (
              <div
                key={col.id}
                style={{ width: col.width }}
                className="relative px-2.5 flex items-center border-l border-sky-300 text-[11px] font-bold text-slate-800 shrink-0"
              >
                <span className={`truncate w-full ${alignEnd ? 'text-left' : 'text-right'}`}>
                  {col.name}
                </span>
                <div
                  onMouseDown={(e) => startResize(e, col.id, col.width)}
                  className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-amber-400/80 transition-colors"
                  title="برای تغییر عرض ستون بکشید"
                />
              </div>
            );
          })}
          <div className="w-8 shrink-0 border-l border-sky-300" />
        </div>
      </div>

      {/* Body */}
      <div
        ref={bodyRef}
        onScroll={syncHeaderScroll}
        className="flex-1 overflow-auto min-h-0 bg-white"
      >
        <div className="border-r border-slate-300" style={{ width: totalWidth + 32 }}>
          {tasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              هیچ فعالیتی مطابق فیلتر فعلی یافت نشد.
            </div>
          ) : (
            tasks.map((task) => {
              const isSelected = selectedSet.has(task.id);
              const isCrit = criticalPathEnabled && task.isCritical;
              return (
                <div
                  key={task.id}
                  onClick={(e) => {
                    const mode = e.shiftKey
                      ? 'range'
                      : e.metaKey || e.ctrlKey
                        ? 'toggle'
                        : 'single';
                    onSelectTask(task.id, mode);
                  }}
                  style={{ height: GANTT_ROW_HEIGHT }}
                  className={`group flex items-stretch border-b transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-100 border-b-amber-400 ring-1 ring-inset ring-amber-400 shadow-[inset_-4px_0_0_0_#d97706] font-medium'
                      : task.isSummary
                        ? 'bg-slate-100/80 border-slate-300 hover:bg-slate-200/60'
                        : 'bg-white border-slate-300 hover:bg-sky-50/50'
                  }`}
                >
                  {visibleCols.map((col) => {
                    const alignEnd = ['duration', 'completion', 'cost'].includes(col.id);
                    const isEditingDate =
                      editingCell?.taskId === task.id && editingCell?.colId === 'startDate' && col.id === 'startDate';
                    return (
                      <div
                        key={col.id}
                        style={{ width: col.width }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startEdit(task, col.id);
                        }}
                        className={`px-2.5 flex items-center border-l shrink-0 ${
                          isSelected ? 'border-amber-300' : 'border-slate-300'
                        } ${
                          isEditingDate ? 'overflow-visible z-30' : 'overflow-hidden'
                        } ${alignEnd ? 'justify-end' : ''} ${
                          isCrit && col.id === 'outline' ? 'text-red-700' : ''
                        }`}
                      >
                        {renderCell(task, col)}
                      </div>
                    );
                  })}
                  <div
                    className={`w-8 shrink-0 flex items-center justify-center border-l ${
                      isSelected ? 'border-amber-300' : 'border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTaskModal(task.id);
                      }}
                      title="مشخصات فعالیت"
                      aria-label={`مشخصات ${task.name}`}
                      className={`p-1 rounded hover:text-slate-900 hover:bg-amber-200/70 transition-opacity cursor-pointer ${
                        isSelected
                          ? 'opacity-100 text-amber-800'
                          : 'text-slate-400 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
