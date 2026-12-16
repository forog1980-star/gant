import React from 'react';
import {
  FolderOpen,
  Info,
  Layers,
  Plus,
  Redo2,
  Settings,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { ProjectMode, ViewType } from '../types/gantt';

interface TopBarProps {
  projectName: string;
  projectMode: ProjectMode;
  activeView: ViewType;
  onChangeView: (view: ViewType) => void;
  onChangeMode: (mode: ProjectMode) => void;
  onOpenProjectFiles: () => void;
  onOpenSettings: () => void;
  onOpenAsanSaz: () => void;
  onPrimaryAdd: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  projectMode,
  activeView,
  onChangeView,
  onChangeMode,
  onOpenProjectFiles,
  onOpenSettings,
  onOpenAsanSaz,
  onPrimaryAdd,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const isSimple = projectMode === 'simple';

  const views: Array<{ id: ViewType; label: string }> = isSimple
    ? [{ id: 'gantt', label: 'نمودار گانت' }]
    : [
        { id: 'gantt', label: 'نمودار گانت' },
        { id: 'resources', label: 'نمودار منابع' },
        { id: 'pert', label: 'شبکه پرت' },
      ];

  return (
    <header className="h-14 bg-white border-b border-slate-300 px-5 flex items-center justify-between gap-4 shrink-0">
      {/* Right side (RTL start): Brand, Project Name, Distinctive Files button, and Primary Add */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./app-icon.png"
            alt="آیکون گانت‌پروژه"
            className="w-7 h-7 rounded-md border border-slate-200 object-contain bg-white shrink-0 shadow-2xs"
          />
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            گانت‌پروژه
          </span>
          <span className="text-slate-300 select-none hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="text-sm font-medium text-slate-600 truncate max-w-[180px] hidden sm:inline">
            {projectName || 'پروژه بدون عنوان'}
          </span>
        </div>

        <div className="h-5 w-px bg-slate-200 shrink-0 hidden sm:block" aria-hidden="true" />

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenProjectFiles}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <FolderOpen className="w-3.5 h-3.5 text-teal-100" />
            پرونده‌ها
          </button>

          <button
            type="button"
            onClick={onPrimaryAdd}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            {activeView === 'resources' && !isSimple ? 'منبع جدید' : 'فعالیت جدید'}
          </button>
        </div>
      </div>

      {/* Left side (RTL end): View tabs, Mode switch, History, Settings, and AsanSaz */}
      <div className="flex items-center gap-2.5 h-full shrink-0">
        <nav className="flex items-center gap-1.5" aria-label="نماهای اصلی">
          {views.map((v) => {
            const active = activeView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onChangeView(v.id)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                    : 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100'
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </nav>

        <div className="h-5 w-px bg-slate-200 shrink-0 hidden md:block" aria-hidden="true" />

        {/* Simple / Pro quick switcher */}
        <button
          type="button"
          onClick={() => onChangeMode(isSimple ? 'pro' : 'simple')}
          title={
            isSimple
              ? 'در حال نمایش حالت ساده — کلیک برای تغییر به حالت حرفه‌ای'
              : 'در حال نمایش حالت حرفه‌ای — کلیک برای تغییر به حالت ساده'
          }
          className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            isSimple
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
              : 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100'
          }`}
        >
          {isSimple ? (
            <>
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              حالت ساده
            </>
          ) : (
            <>
              <Layers className="w-3.5 h-3.5 text-indigo-700" />
              حالت حرفه‌ای
            </>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="واگرد (Ctrl+Z)"
              aria-label="واگرد"
              className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="ازنو (Ctrl+Y)"
              aria-label="ازنو"
              className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            title="تنظیمات و تقویم پروژه"
            aria-label="تنظیمات پروژه"
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden lg:inline">تنظیمات</span>
          </button>

          <button
            type="button"
            onClick={onOpenAsanSaz}
            title="درباره گروه نرم‌افزاری آسان‌ساز"
            aria-label="آسان‌ساز"
            className="px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-teal-700" />
            <span>آسان‌ساز</span>
          </button>
        </div>
      </div>
    </header>
  );
};
