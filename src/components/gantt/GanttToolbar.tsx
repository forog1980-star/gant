import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Diamond,
  Filter,
  Flame,
  History,
  Indent,
  Link2,
  Outdent,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
  CalendarClock,
} from 'lucide-react';
import { ZOOM_LEVELS } from '../../engine/calendar';
import { formatJalaliNumeric } from '../../engine/jalali';
import { Baseline, BuiltInFilterId, ProjectMode, TaskColumnConfig } from '../../types/gantt';

interface GanttToolbarProps {
  projectMode: ProjectMode;
  selectedIds: number[];
  canIndent: boolean;
  canOutdent: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  criticalPathEnabled: boolean;
  zoomLevel: number;
  activeFilter: BuiltInFilterId;
  searchQuery: string;
  baselines: Baseline[];
  activeBaselineId: string | null;
  taskColumns: TaskColumnConfig[];
  onAddTask: () => void;
  onAddMilestone: () => void;
  onDeleteSelected: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onLinkSelected: () => void;
  onUnlinkSelected: () => void;
  onEditSelected: () => void;
  onToggleCriticalPath: () => void;
  onZoomChange: (level: number) => void;
  onScrollToToday: () => void;
  onFilterChange: (filter: BuiltInFilterId) => void;
  onSearchChange: (q: string) => void;
  onOpenBaselines: () => void;
  onSelectBaseline: (id: string | null) => void;
  onToggleColumn: (colId: string) => void;
}

const FILTER_OPTIONS: Array<{ id: BuiltInFilterId; label: string }> = [
  { id: 'all', label: 'همه فعالیت‌ها' },
  { id: 'incomplete', label: 'تکمیل‌نشده‌ها' },
  { id: 'critical', label: 'فقط مسیر بحرانی' },
  { id: 'dueToday', label: 'موعد امروز' },
  { id: 'inProgressToday', label: 'در حال اجرا امروز' },
  { id: 'overdue', label: 'عقب‌افتاده' },
];

export const GanttToolbar: React.FC<GanttToolbarProps> = ({
  projectMode,
  selectedIds,
  canIndent,
  canOutdent,
  canMoveUp,
  canMoveDown,
  criticalPathEnabled,
  zoomLevel,
  activeFilter,
  searchQuery,
  baselines,
  activeBaselineId,
  taskColumns,
  onAddTask,
  onAddMilestone,
  onDeleteSelected,
  onIndent,
  onOutdent,
  onMoveUp,
  onMoveDown,
  onLinkSelected,
  onUnlinkSelected,
  onEditSelected,
  onToggleCriticalPath,
  onZoomChange,
  onScrollToToday,
  onFilterChange,
  onSearchChange,
  onOpenBaselines,
  onSelectBaseline,
  onToggleColumn,
}) => {
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [baselineMenuOpen, setBaselineMenuOpen] = useState(false);
  const colsRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (colsRef.current && !colsRef.current.contains(e.target as Node)) {
        setColsMenuOpen(false);
      }
      if (baseRef.current && !baseRef.current.contains(e.target as Node)) {
        setBaselineMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const isSimple = projectMode === 'simple';
  const hasSelection = selectedIds.length > 0;
  const activeBaseline = baselines.find((b) => b.id === activeBaselineId);

  return (
    <div className="flex flex-col shrink-0">
      {/* Strip 1: Task creation, hierarchy, linking & properties (distinct soft emerald-mint) */}
      <div className="bg-emerald-100/80 border-b-2 border-emerald-300/90 px-4 py-1.5 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onAddTask}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs"
          title="افزودن فعالیت (Insert)"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-700" />
          فعالیت جدید
        </button>

        <button
          type="button"
          onClick={onAddMilestone}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs"
          title="افزودن نقطه عطف"
        >
          <Diamond className="w-3.5 h-3.5 text-emerald-700" />
          نقطه عطف
        </button>

        <div className="h-5 w-px bg-emerald-300 mx-1" aria-hidden="true" />

        {!isSimple && (
          <>
            <button
              type="button"
              onClick={onIndent}
              disabled={!canIndent}
              title="تورفتگی (تبدیل به زیرفعالیت)"
              aria-label="تورفتگی فعالیت"
              className="p-1.5 rounded-md text-slate-700 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
            >
              <Indent className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOutdent}
              disabled={!canOutdent}
              title="بیرون‌آمدگی (ارتقای سطح)"
              aria-label="بیرون‌آمدگی فعالیت"
              className="p-1.5 rounded-md text-slate-700 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
            >
              <Outdent className="w-4 h-4" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onMoveUp}
          disabled={!canMoveUp}
          title="انتقال به بالا"
          aria-label="انتقال فعالیت به بالا"
          className="p-1.5 rounded-md text-slate-700 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={!canMoveDown}
          title="انتقال به پایین"
          aria-label="انتقال فعالیت به پایین"
          className="p-1.5 rounded-md text-slate-700 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <ArrowDown className="w-4 h-4" />
        </button>

        {!isSimple && (
          <>
            <div className="h-5 w-px bg-emerald-300 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={onLinkSelected}
              disabled={selectedIds.length < 2}
              title="ایجاد پیوند بین فعالیت‌های انتخاب‌شده (پایان به شروع)"
              className="px-2 py-1.5 text-xs font-medium text-slate-800 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" />
              پیوند
            </button>
            <button
              type="button"
              onClick={onUnlinkSelected}
              disabled={!hasSelection}
              title="حذف پیوند فعالیت‌های انتخاب‌شده"
              className="px-2 py-1.5 text-xs font-medium text-slate-800 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Unlink className="w-3.5 h-3.5" />
              حذف پیوند
            </button>
          </>
        )}

        <div className="h-5 w-px bg-emerald-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onEditSelected}
          disabled={selectedIds.length !== 1}
          title="مشخصات فعالیت"
          className="px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:text-slate-950 hover:bg-emerald-200/70 disabled:opacity-35 disabled:pointer-events-none rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          مشخصات
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!hasSelection}
          title="حذف فعالیت‌های انتخاب‌شده (Delete)"
          aria-label="حذف فعالیت‌های انتخاب‌شده"
          className="p-1.5 rounded-md text-slate-700 hover:text-red-700 hover:bg-red-50 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {isSimple && (
          <span className="mr-auto text-[11px] font-medium text-emerald-900 hidden md:inline">
            راهنما: نوار هر فعالیت را از چپ یا راست بکشید تا زمان آن کم یا زیاد شود
          </span>
        )}
      </div>

      {/* Strip 2: Search, Filter, Critical Path, Baselines, Columns, Zoom (distinct soft lavender-indigo) */}
      <div className="bg-indigo-100/75 border-b-2 border-indigo-300/85 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Live Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-indigo-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="جستجوی فعالیت..."
              aria-label="جستجوی فعالیت‌ها"
              className="w-44 pr-8 pl-7 py-1 text-xs bg-white border border-indigo-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="پاک کردن جستجو"
              className="absolute left-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Built-in Filters, Critical Path, Baselines, Columns (Pro Mode) */}
        {!isSimple && (
          <>
            <div className="relative inline-flex items-center">
              <Filter className="w-3.5 h-3.5 text-indigo-500 absolute right-2.5 pointer-events-none" />
              <select
                value={activeFilter}
                onChange={(e) => onFilterChange(e.target.value as BuiltInFilterId)}
                aria-label="فیلتر فعالیت‌ها"
                className="pr-7 pl-6 py-1 text-xs font-medium bg-white border border-indigo-300 rounded-md text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                {FILTER_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onToggleCriticalPath}
              aria-pressed={criticalPathEnabled}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                criticalPathEnabled
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-white border-indigo-300 text-slate-800 hover:bg-indigo-50'
              }`}
            >
              <Flame className={`w-3.5 h-3.5 ${criticalPathEnabled ? 'text-red-600' : 'text-indigo-500'}`} />
              مسیر بحرانی
            </button>

            <div className="relative" ref={baseRef}>
              <button
                type="button"
                onClick={() => setBaselineMenuOpen((v) => !v)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeBaseline
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-white border-indigo-300 text-slate-800 hover:bg-indigo-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {activeBaseline ? `مبنا: ${activeBaseline.name}` : 'مبناها'}
              </button>
              {baselineMenuOpen && (
                <div className="absolute left-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1.5">
                  <div className="px-3 py-1 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                    مقایسه با خط مبنا
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBaseline(null);
                      setBaselineMenuOpen(false);
                    }}
                    className={`w-full text-right px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer flex items-center justify-between ${
                      activeBaselineId === null ? 'font-semibold text-slate-900 bg-slate-50' : 'text-slate-600'
                    }`}
                  >
                    <span>بدون مقایسه (مخفی)</span>
                    {activeBaselineId === null && <span>فعال</span>}
                  </button>
                  {baselines.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onSelectBaseline(b.id);
                        setBaselineMenuOpen(false);
                      }}
                      className={`w-full text-right px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer flex items-center justify-between ${
                        activeBaselineId === b.id ? 'font-semibold text-slate-900 bg-amber-50/70' : 'text-slate-700'
                      }`}
                    >
                      <span className="truncate">{b.name}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0 mr-2">
                        {formatJalaliNumeric(b.createdAt)}
                      </span>
                    </button>
                  ))}
                  <div className="border-t border-slate-100 mt-1 pt-1 px-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBaselineMenuOpen(false);
                        onOpenBaselines();
                      }}
                      className="w-full px-2 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded text-right cursor-pointer"
                    >
                      مدیریت و ایجاد مبنا...
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="relative" ref={colsRef}>
              <button
                type="button"
                onClick={() => setColsMenuOpen((v) => !v)}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-300 rounded-md text-slate-800 hover:bg-indigo-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Columns3 className="w-3.5 h-3.5 text-indigo-600" />
                ستون‌ها
              </button>
              {colsMenuOpen && (
                <div className="absolute left-0 mt-1 w-52 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1.5 max-h-80 overflow-y-auto">
                  <div className="px-3 py-1 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                    ستون‌های قابل نمایش
                  </div>
                  {taskColumns.map((col) => (
                    <label
                      key={col.id}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={col.visible}
                        disabled={col.id === 'name'}
                        onChange={() => onToggleColumn(col.id)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-amber-500"
                      />
                      <span className="truncate">{col.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        </div>

        {/* Zoom Controls & Today */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-white border border-indigo-300 rounded-md overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => onZoomChange(zoomLevel + 1)}
              disabled={zoomLevel >= ZOOM_LEVELS.length - 1}
              title="کوچک‌نمایی"
              aria-label="کوچک‌نمایی"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-indigo-50 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <select
              value={zoomLevel}
              onChange={(e) => onZoomChange(Number(e.target.value))}
              aria-label="مقیاس محور زمان"
              className="px-2 py-1 text-xs font-medium text-slate-800 bg-transparent border-x border-indigo-200 focus:outline-none cursor-pointer"
            >
              {ZOOM_LEVELS.map((z) => (
                <option key={z.level} value={z.level}>
                  {z.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onZoomChange(zoomLevel - 1)}
              disabled={zoomLevel <= 0}
              title="بزرگ‌نمایی"
              aria-label="بزرگ‌نمایی"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-indigo-50 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onScrollToToday}
            title="پرش به تاریخ امروز"
            className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-300 rounded-md text-slate-800 hover:bg-indigo-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
            امروز
          </button>
        </div>
      </div>
    </div>
  );
};
