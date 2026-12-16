import React, { useMemo, useState } from 'react';
import { Check, Maximize2, Minimize2, Plus, RefreshCw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { ROLE_DOMAIN_PRESETS, SUGGESTED_CUSTOM_COLUMNS } from '../../data/presets';
import { todayISO } from '../../engine/calendar';
import {
  formatJalaliDayMonth,
  formatJalaliNumeric,
  PERSIAN_WEEKDAY_NAMES,
  SATURDAY_FIRST_DAY_INDICES,
  toPersianDigits,
} from '../../engine/jalali';
import {
  CalendarEvent,
  CalendarEventType,
  CustomColumnDef,
  CustomPropertyType,
  ProjectCalendar,
  ProjectData,
  ProjectMode,
  Role,
} from '../../types/gantt';
import { JalaliDateInput } from '../common/JalaliDateInput';
import { UpdateCheckerPanel } from '../common/UpdateCheckerPanel';

interface ProjectSettingsModalProps {
  project: ProjectData;
  projectMode: ProjectMode;
  onClose: () => void;
  onSaveSettings: (
    patch: Partial<Pick<ProjectData, 'name' | 'company' | 'webLink' | 'description'>> & {
      calendar?: ProjectCalendar;
      roles?: Role[];
    }
  ) => void;
  onAddCustomColumn: (col: CustomColumnDef) => void;
  onDeleteCustomColumn: (colId: string) => void;
  onBackupProject?: () => void;
}

const CUSTOM_TYPE_LABELS: Record<CustomPropertyType, string> = {
  text: 'متن',
  int: 'عدد صحیح',
  double: 'عدد اعشاری',
  boolean: 'چک‌باکس',
  date: 'تاریخ',
};

export const ProjectSettingsModal: React.FC<ProjectSettingsModalProps> = ({
  project,
  projectMode,
  onClose,
  onSaveSettings,
  onAddCustomColumn,
  onDeleteCustomColumn,
  onBackupProject,
}) => {
  const isSimple = projectMode === 'simple';
  const [tab, setTab] = useState<'info' | 'calendar' | 'roles' | 'columns' | 'update'>('info');
  const [updateDownloading, setUpdateDownloading] = useState(false);

  // Resizable modal dimensions & maximize toggle
  const [isMaximized, setIsMaximized] = useState(false);
  const [modalSize, setModalSize] = useState({ width: 780, height: 600 });

  const [name, setName] = useState(project.name);
  const [company, setCompany] = useState(project.company);
  const [webLink, setWebLink] = useState(project.webLink);
  const [description, setDescription] = useState(project.description);

  const [weekends, setWeekends] = useState<boolean[]>([...project.calendar.weekends]);
  const [onlyShowWeekends, setOnlyShowWeekends] = useState(project.calendar.onlyShowWeekends);
  const [events, setEvents] = useState<CalendarEvent[]>([...project.calendar.events]);

  const [evtDate, setEvtDate] = useState(todayISO());
  const [evtType, setEvtType] = useState<CalendarEventType>('HOLIDAY');
  const [evtTitle, setEvtTitle] = useState('');
  const [evtRecurring, setEvtRecurring] = useState(false);

  const [roles, setRoles] = useState<Role[]>([...project.roles]);
  const [newRoleName, setNewRoleName] = useState('');
  const [selectedDomainId, setSelectedDomainId] = useState<string>(ROLE_DOMAIN_PRESETS[0].id);
  const [rolePresetQuery, setRolePresetQuery] = useState('');

  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<CustomPropertyType>('text');

  const existingRoleNames = useMemo(
    () => new Set(roles.map((r) => r.name.trim())),
    [roles]
  );

  const existingCustomColNames = useMemo(
    () => new Set(project.customColumns.map((c) => c.name.trim())),
    [project.customColumns]
  );

  const activeDomain =
    ROLE_DOMAIN_PRESETS.find((d) => d.id === selectedDomainId) ?? ROLE_DOMAIN_PRESETS[0];

  const displayedPresetRoles = useMemo(() => {
    const q = rolePresetQuery.trim().toLowerCase();
    if (!q) {
      return activeDomain.roles.map((name) => ({ name, domainLabel: activeDomain.label }));
    }
    const results: Array<{ name: string; domainLabel: string }> = [];
    const seen = new Set<string>();
    ROLE_DOMAIN_PRESETS.forEach((domain) => {
      domain.roles.forEach((name) => {
        if (name.toLowerCase().includes(q) && !seen.has(name)) {
          seen.add(name);
          results.push({ name, domainLabel: domain.label });
        }
      });
    });
    return results;
  }, [activeDomain, rolePresetQuery]);

  const handleStartResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsMaximized(false);
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = modalSize.width;
    const startH = modalSize.height;

    const onMove = (ev: MouseEvent) => {
      // Bottom-left resize handle in RTL: dragging left expands width (centered modal grows both sides)
      const dx = (startX - ev.clientX) * 2;
      const dy = (ev.clientY - startY) * 2;
      const maxW = Math.max(540, window.innerWidth - 32);
      const maxH = Math.max(420, window.innerHeight - 32);
      setModalSize({
        width: Math.max(520, Math.min(maxW, Math.round(startW + dx))),
        height: Math.max(420, Math.min(maxH, Math.round(startH + dy))),
      });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleAddEvent = () => {
    if (!evtDate) return;
    setEvents((prev) => [
      ...prev,
      {
        id: `cal-evt-${Date.now()}`,
        date: evtDate,
        type: evtType,
        title: evtTitle.trim() || (evtType === 'HOLIDAY' ? 'تعطیل رسمی' : 'روز کاری استثنا'),
        recurring: evtRecurring,
      },
    ]);
    setEvtTitle('');
  };

  const handleAddRole = (roleName?: string) => {
    const trimmed = (roleName ?? newRoleName).trim();
    if (!trimmed) return;
    if (existingRoleNames.has(trimmed)) return;
    setRoles((prev) => [
      ...prev,
      { id: `role-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: trimmed },
    ]);
    if (!roleName) setNewRoleName('');
  };

  const handleAddAllDomainRoles = () => {
    const missing = activeDomain.roles.filter((r) => !existingRoleNames.has(r.trim()));
    if (missing.length === 0) return;
    const now = Date.now();
    setRoles((prev) => [
      ...prev,
      ...missing.map((r, idx) => ({
        id: `role-${now}-${idx}`,
        name: r.trim(),
      })),
    ]);
  };

  const handleReplaceWithDomainRoles = () => {
    const now = Date.now();
    const defaultRole = roles.find((r) => r.id === 'Default:0') ?? {
      id: 'Default:0',
      name: 'تعریف‌نشده',
    };
    setRoles([
      defaultRole,
      ...activeDomain.roles.map((r, idx) => ({
        id: `role-${now}-${idx}`,
        name: r.trim(),
      })),
    ]);
  };

  const handleClearExtraRoles = () => {
    setRoles((prev) => {
      const base = prev.find((r) => r.id === 'Default:0');
      return base ? [base] : [{ id: 'Default:0', name: 'تعریف‌نشده' }];
    });
  };

  const handleCreateCustomCol = (colName?: string, colType?: CustomPropertyType) => {
    const trimmed = (colName ?? newColName).trim();
    if (!trimmed) return;
    if (existingCustomColNames.has(trimmed)) return;
    onAddCustomColumn({
      id: `tpc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      type: colType ?? newColType,
    });
    if (!colName) setNewColName('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      name: name.trim() || project.name,
      company: company.trim(),
      webLink: webLink.trim(),
      description,
      calendar: {
        weekends,
        onlyShowWeekends,
        events,
      },
      roles,
    });
    onClose();
  };

  const tabs = isSimple
    ? ([
        { id: 'info', label: 'اطلاعات پروژه' },
        { id: 'calendar', label: 'تقویم و تعطیلات' },
        { id: 'update', label: 'به‌روزرسانی نرم‌افزار' },
      ] as const)
    : ([
        { id: 'info', label: 'اطلاعات پروژه' },
        { id: 'calendar', label: 'تقویم و تعطیلات' },
        { id: 'roles', label: `نقش‌ها (${toPersianDigits(roles.length)})` },
        {
          id: 'columns',
          label: `ستون‌های سفارشی (${toPersianDigits(project.customColumns.length)})`,
        },
        { id: 'update', label: 'به‌روزرسانی نرم‌افزار' },
      ] as const);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={updateDownloading ? undefined : onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          isMaximized
            ? { width: 'calc(100vw - 32px)', height: 'calc(100vh - 32px)' }
            : {
                width: `min(${modalSize.width}px, calc(100vw - 32px))`,
                height: `min(${modalSize.height}px, calc(100vh - 32px))`,
              }
        }
        className="relative bg-white rounded-lg border border-slate-300 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">تنظیمات پروژه و تقویم</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              برای تغییر اندازه پنجره می‌توانید از دکمه تمام‌صفحه یا گوشه پایین سمت چپ استفاده کنید
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMaximized((prev) => !prev)}
              title={isMaximized ? 'اندازه عادی' : 'بزرگ‌نمایی پنجره'}
              aria-label={isMaximized ? 'اندازه عادی' : 'بزرگ‌نمایی پنجره'}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              {isMaximized ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              disabled={updateDownloading}
              onClick={onClose}
              title={updateDownloading ? 'تا پایان دریافت به‌روزرسانی امکان بستن پنجره نیست' : 'بستن'}
              aria-label="بستن"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 border-b border-slate-200 flex items-center gap-6 bg-white overflow-x-auto shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={updateDownloading && t.id !== 'update'}
              onClick={() => setTab(t.id)}
              className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                tab === t.id
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {tab === 'info' && (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    نام پروژه
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      سازمان / شرکت
                    </label>
                    <input
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      لینک وب
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={webLink}
                      onChange={(e) => setWebLink(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات</label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            )}

            {tab === 'calendar' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-2">
                    روزهای تعطیل پایان هفته
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SATURDAY_FIRST_DAY_INDICES.map((idx) => {
                      const dayName = PERSIAN_WEEKDAY_NAMES[idx];
                      return (
                        <label
                          key={idx}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer select-none ${
                            weekends[idx]
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={weekends[idx]}
                            onChange={() =>
                              setWeekends((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                            }
                          />
                          {dayName}
                        </label>
                      );
                    })}
                  </div>
                  <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyShowWeekends}
                      onChange={(e) => setOnlyShowWeekends(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    زمان‌بندی فعالیت‌ها در روزهای آخر هفته (هفته کاری ۷ روزه)
                  </label>
                </div>

                <div className="border-t border-slate-200 pt-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-800">
                    تعطیلات رسمی و روزهای کاری استثنا
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-36">
                      <JalaliDateInput value={evtDate} onChange={(iso) => setEvtDate(iso)} />
                    </div>
                    <select
                      value={evtType}
                      onChange={(e) => setEvtType(e.target.value as CalendarEventType)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="HOLIDAY">تعطیل رسمی (غیرکاری)</option>
                      <option value="WORKING_DAY">روز کاری استثنا</option>
                    </select>
                    <input
                      type="text"
                      value={evtTitle}
                      onChange={(e) => setEvtTitle(e.target.value)}
                      placeholder="عنوان مناسبت یا تعطیلی..."
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={evtRecurring}
                        onChange={(e) => setEvtRecurring(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      تکرار سالانه
                    </label>
                    <button
                      type="button"
                      onClick={handleAddEvent}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن
                    </button>
                  </div>

                  {events.length > 0 && (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-56 overflow-y-auto">
                      {events.map((ev) => (
                        <div
                          key={ev.id}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num text-slate-600">
                              {ev.recurring
                                ? `هر سال در ${formatJalaliDayMonth(ev.date)}`
                                : formatJalaliNumeric(ev.date)}
                            </span>
                            <span className="font-medium text-slate-900">{ev.title}</span>
                            <span
                              className={
                                ev.type === 'HOLIDAY' ? 'text-red-700' : 'text-emerald-700'
                              }
                            >
                              {ev.type === 'HOLIDAY' ? 'تعطیل رسمی' : 'روز کاری'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEvents((prev) => prev.filter((x) => x.id !== ev.id))}
                            title="حذف رویداد"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!isSimple && tab === 'roles' && (
              <div className="space-y-4">
                {/* Multi-industry preset role picker */}
                <div className="p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/55 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      الگوهای آماده نقش‌ها بر اساس حوزه کاری
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleReplaceWithDomainRoles}
                        title="حذف نقش‌های نامرتبط قبلی و جایگزینی کامل با نقش‌های این حوزه"
                        className="px-2.5 py-1 text-[11px] font-semibold bg-teal-700 text-white hover:bg-teal-800 rounded-md inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        جایگزینی با نقش‌های این دسته
                      </button>
                      <button
                        type="button"
                        onClick={handleAddAllDomainRoles}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-700 text-white hover:bg-indigo-800 rounded-md inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        افزودن همه به لیست فعلی
                      </button>
                    </div>
                  </div>

                  {/* Industry selector tabs */}
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_DOMAIN_PRESETS.map((domain) => (
                      <button
                        key={domain.id}
                        type="button"
                        onClick={() => {
                          setSelectedDomainId(domain.id);
                          setRolePresetQuery('');
                        }}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                          selectedDomainId === domain.id && !rolePresetQuery.trim()
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-indigo-200 hover:border-indigo-400'
                        }`}
                      >
                        {domain.label}
                      </button>
                    ))}
                  </div>

                  {/* Search inside suggested roles */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-600">
                      {rolePresetQuery.trim()
                        ? `نتایج جستجو در همه حوزه‌ها (${toPersianDigits(displayedPresetRoles.length)} مورد)`
                        : `${activeDomain.description} (${toPersianDigits(activeDomain.roles.length)} نقش پیشنهادی)`}
                    </div>
                    <div className="relative w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={rolePresetQuery}
                        onChange={(e) => setRolePresetQuery(e.target.value)}
                        placeholder="جستجوی نقش پیشنهادی..."
                        className="w-full pr-8 pl-2.5 py-1 text-[11px] bg-white border border-indigo-200 rounded-md focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Individual clickable role items */}
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pt-0.5">
                    {displayedPresetRoles.length === 0 ? (
                      <span className="text-[11px] text-slate-500">
                        نقشی با این عنوان در پیشنهادها یافت نشد؛ می‌توانید از کادر پایین به‌صورت
                        دلخواه اضافه کنید.
                      </span>
                    ) : (
                      displayedPresetRoles.map(({ name: rName, domainLabel }) => {
                        const alreadyAdded = existingRoleNames.has(rName);
                        return (
                          <button
                            key={rName}
                            type="button"
                            disabled={alreadyAdded}
                            title={
                              alreadyAdded
                                ? 'قبلاً به پروژه اضافه شده است'
                                : `افزودن به پروژه (${domainLabel})`
                            }
                            onClick={() => handleAddRole(rName)}
                            className={`px-2.5 py-1 text-[11px] rounded border inline-flex items-center gap-1 transition-colors ${
                              alreadyAdded
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 cursor-default'
                                : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-50 hover:border-amber-400 cursor-pointer'
                            }`}
                          >
                            {alreadyAdded ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Plus className="w-3 h-3 text-slate-500" />
                            )}
                            {rName}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Manual custom role creation */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRole();
                      }
                    }}
                    placeholder="یا عنوان نقش دلخواه خود را بنویسید (مثلاً مهندس کنترل کیفیت)..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddRole()}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن نقش
                  </button>
                </div>

                {/* Current project roles list */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-700">
                      نقش‌های فعال در این پروژه ({toPersianDigits(roles.length)})
                    </div>
                    {roles.length > 1 && (
                      <button
                        type="button"
                        onClick={handleClearExtraRoles}
                        className="text-[11px] font-medium text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                      >
                        پاک کردن همه نقش‌های اضافه
                      </button>
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {roles.map((r) => (
                      <div
                        key={r.id}
                        className="px-3 py-2 flex items-center justify-between text-xs text-slate-800 hover:bg-slate-50"
                      >
                        <span className="font-medium">{r.name}</span>
                        {r.id !== 'Default:0' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRoles((prev) => prev.filter((x) => x.id !== r.id))
                            }
                            title="حذف نقش"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">پیش‌فرض</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!isSimple && tab === 'columns' && (
              <div className="space-y-4">
                {/* Suggested ready-made custom columns */}
                <div className="p-3.5 rounded-lg border border-sky-200 bg-sky-50/55 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-950">
                    <Sparkles className="w-3.5 h-3.5 text-sky-700" />
                    ستون‌های سفارشی پیشنهادی (افزودن سریع با یک کلیک)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {SUGGESTED_CUSTOM_COLUMNS.map((sc) => {
                      const alreadyAdded = existingCustomColNames.has(sc.name);
                      return (
                        <button
                          key={sc.name}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => handleCreateCustomCol(sc.name, sc.type)}
                          className={`p-2 text-right rounded-md border transition-colors ${
                            alreadyAdded
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 cursor-default'
                              : 'bg-white border-slate-200 hover:border-sky-400 hover:bg-sky-50/60 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {sc.name}
                            </span>
                            <span className="text-[10px] text-slate-500 shrink-0 inline-flex items-center gap-0.5">
                              {alreadyAdded ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Plus className="w-3 h-3 text-sky-700" />
                              )}
                              {CUSTOM_TYPE_LABELS[sc.type]}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {sc.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom manual column creation */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCustomCol();
                      }
                    }}
                    placeholder="نام ستون سفارشی دلخواه (مثلاً کد قطعه، شماره قرارداد)..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <select
                    value={newColType}
                    onChange={(e) => setNewColType(e.target.value as CustomPropertyType)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="text">متن</option>
                    <option value="int">عدد صحیح</option>
                    <option value="double">عدد اعشاری</option>
                    <option value="boolean">چک‌باکس</option>
                    <option value="date">تاریخ</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleCreateCustomCol()}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن ستون
                  </button>
                </div>

                {/* Active custom columns list */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    ستون‌های سفارشی اضافه‌شده ({toPersianDigits(project.customColumns.length)})
                  </div>
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {project.customColumns.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        هیچ ستون سفارشی تعریف نشده است. می‌توانید از پیشنهادهای بالا یا کادر افزودن
                        ستون استفاده کنید.
                      </div>
                    ) : (
                      project.customColumns.map((cc) => (
                        <div
                          key={cc.id}
                          className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-medium text-slate-900">{cc.name}</span>
                            <span className="text-[11px] text-slate-500">
                              ({CUSTOM_TYPE_LABELS[cc.type]})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomColumn(cc.id)}
                            title="حذف ستون سفارشی"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'update' && (
              <UpdateCheckerPanel
                onBackupProject={onBackupProject}
                onDownloadingChange={setUpdateDownloading}
              />
            )}
          </div>

          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
            {tab === 'update' ? (
              <button
                type="button"
                disabled={updateDownloading}
                onClick={onClose}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {updateDownloading ? 'در حال دریافت به‌روزرسانی...' : 'بستن'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={updateDownloading}
                  onClick={onClose}
                  className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
                >
                  اعمال تنظیمات
                </button>
              </>
            )}
          </div>
        </form>

        {/* Bottom-left draggable resize corner handle (RTL) */}
        <div
          onMouseDown={handleStartResize}
          title="برای تغییر اندازه پنجره بکشید"
          className="absolute bottom-0 left-0 w-4 h-4 cursor-nesw-resize flex items-end justify-start p-0.5 text-slate-400 hover:text-slate-700 select-none z-20"
        >
          <svg viewBox="0 0 12 12" className="w-3 h-3" aria-hidden="true">
            <path
              d="M2 10 L10 2 M6 10 L10 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
