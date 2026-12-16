import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { todayISO } from '../../engine/calendar';
import {
  formatJalaliDayMonth,
  formatJalaliNumeric,
  PERSIAN_WEEKDAY_NAMES,
  SATURDAY_FIRST_DAY_INDICES,
} from '../../engine/jalali';
import {
  CalendarEvent,
  CalendarEventType,
  CustomColumnDef,
  CustomPropertyType,
  ProjectCalendar,
  ProjectData,
  Role,
} from '../../types/gantt';
import { JalaliDateInput } from '../common/JalaliDateInput';

interface ProjectSettingsModalProps {
  project: ProjectData;
  onClose: () => void;
  onSaveSettings: (
    patch: Partial<Pick<ProjectData, 'name' | 'company' | 'webLink' | 'description'>> & {
      calendar?: ProjectCalendar;
      roles?: Role[];
    }
  ) => void;
  onAddCustomColumn: (col: CustomColumnDef) => void;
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
  onClose,
  onSaveSettings,
  onAddCustomColumn,
}) => {
  const [tab, setTab] = useState<'info' | 'calendar' | 'roles' | 'columns'>('info');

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

  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<CustomPropertyType>('text');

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

  const handleAddRole = () => {
    const trimmed = newRoleName.trim();
    if (!trimmed) return;
    setRoles((prev) => [...prev, { id: `role-${Date.now()}`, name: trimmed }]);
    setNewRoleName('');
  };

  const handleCreateCustomCol = () => {
    const trimmed = newColName.trim();
    if (!trimmed) return;
    onAddCustomColumn({
      id: `tpc_${Date.now()}`,
      name: trimmed,
      type: newColType,
    });
    setNewColName('');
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-lg border border-slate-200 shadow-xl flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">تنظیمات پروژه و تقویم</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 border-b border-slate-200 flex items-center gap-6 bg-slate-50 overflow-x-auto">
          {(
            [
              { id: 'info', label: 'اطلاعات پروژه' },
              { id: 'calendar', label: 'تقویم و تعطیلات' },
              { id: 'roles', label: 'نقش‌ها' },
              { id: 'columns', label: 'ستون‌های سفارشی' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'info' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">نام پروژه</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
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
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">لینک وب</label>
                  <input
                    type="url"
                    dir="ltr"
                    value={webLink}
                    onChange={(e) => setWebLink(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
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
                            : 'bg-white text-slate-700 border-slate-200'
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
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    <option value="HOLIDAY">تعطیل رسمی (غیرکاری)</option>
                    <option value="WORKING_DAY">روز کاری استثنا</option>
                  </select>
                  <input
                    type="text"
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="عنوان مناسبت یا تعطیلی..."
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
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
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-48 overflow-y-auto">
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

          {tab === 'roles' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="نقش جدید پروژه (مثلاً مهندس کنترل کیفیت)"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
                <button
                  type="button"
                  onClick={handleAddRole}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن نقش
                </button>
              </div>
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {roles.map((r) => (
                  <div
                    key={r.id}
                    className="px-3 py-2 flex items-center justify-between text-xs text-slate-800"
                  >
                    <span>{r.name}</span>
                    {!r.id.startsWith('Default:') && (
                      <button
                        type="button"
                        onClick={() => setRoles((prev) => prev.filter((x) => x.id !== r.id))}
                        title="حذف نقش"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'columns' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="نام ستون سفارشی (مثلاً مسئول فاز)"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
                <select
                  value={newColType}
                  onChange={(e) => setNewColType(e.target.value as CustomPropertyType)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                >
                  <option value="text">متن</option>
                  <option value="int">عدد صحیح</option>
                  <option value="double">عدد اعشاری</option>
                  <option value="boolean">چک‌باکس</option>
                  <option value="date">تاریخ</option>
                </select>
                <button
                  type="button"
                  onClick={handleCreateCustomCol}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن ستون
                </button>
              </div>
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                {project.customColumns.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    هیچ ستون سفارشی تعریف نشده است.
                  </div>
                ) : (
                  project.customColumns.map((cc) => (
                    <div
                      key={cc.id}
                      className="px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-900">{cc.name}</span>
                      <span className="text-slate-500">{CUSTOM_TYPE_LABELS[cc.type]}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
            >
              اعمال تنظیمات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
