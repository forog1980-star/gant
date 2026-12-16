import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Home,
  Layers,
  Printer,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { createBlankProject } from '../../data/houseBuildingSample';
import { ROLE_DOMAIN_PRESETS } from '../../data/presets';
import {
  buildGoogleCalendarUrl,
  buildOutlookWebCalendarUrl,
  CalendarProvider,
  exportToCsv,
  exportToExcelXlsx,
  exportToGanXml,
  exportToIcs,
  parseGanXml,
  triggerFileDownload,
} from '../../engine/io';
import {
  formatJalaliShort,
  PERSIAN_WEEKDAY_NAMES,
  SATURDAY_FIRST_DAY_INDICES,
  toPersianDigits,
} from '../../engine/jalali';
import { ProjectData, ProjectMode } from '../../types/gantt';

interface ProjectFilesModalProps {
  project: ProjectData;
  onClose: () => void;
  onLoadProject: (next: ProjectData) => void;
  onResetSample: () => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

const CALENDAR_PROVIDERS: Array<{
  id: CalendarProvider;
  label: string;
  subtitle: string;
  guide: string;
}> = [
  {
    id: 'outlook-desktop',
    label: 'مایکروسافت اوتلوک (Outlook دسکتاپ / ویندوز)',
    subtitle: 'سازگار با Microsoft Outlook و تقویم ویندوز با منطقه زمانی تهران و یادآور',
    guide:
      'پس از دانلود فایل .ics روی آن دوبار کلیک کنید یا در Outlook از مسیر File ← Open & Export ← Import/Export وارد نمایید.',
  },
  {
    id: 'outlook-web',
    label: 'اوتلوک وب (Outlook.com / Microsoft 365)',
    subtitle: 'ثبت مستقیم رویداد در نسخه وب اوتلوک یا ورود یکجای کل پروژه با فایل .ics',
    guide:
      'می‌توانید فایل .ics را در Outlook Web بخش Add Calendar ← Upload from file بارگذاری کنید یا از دکمه‌های ثبت مستقیم زیر برای هر فعالیت استفاده نمایید.',
  },
  {
    id: 'google',
    label: 'گوگل کلندر (Google Calendar)',
    subtitle: 'ثبت مستقیم فعالیت‌ها در تقویم گوگل یا دانلود فایل استاندارد برای ورود یکجا',
    guide:
      'برای ورود یکجای کل پروژه، در Google Calendar به Settings ← Import & Export بروید و فایل دانلودشده را انتخاب کنید، یا هر فعالیت را مستقیم ثبت نمایید.',
  },
  {
    id: 'apple',
    label: 'تقویم اپل (Apple Calendar / مک و آیفون)',
    subtitle: 'سازگار کامل با تقویم macOS و iOS به همراه یادآورها و توضیحات فارسی',
    guide:
      'کافی است فایل .ics دانلودشده را در مک یا آیفون باز کنید تا همه رویدادها در تقویم اپل ثبت شوند.',
  },
  {
    id: 'standard',
    label: 'سایر تقویم‌ها (فایل استاندارد جهانی .ics)',
    subtitle: 'سازگار با Thunderbird، Nextcloud، Zimbra و سایر نرم‌افزارهای تقویم',
    guide:
      'فایل استاندارد RFC 5545 با پشتیبانی کامل از یونیکد فارسی و منطقه زمانی Asia/Tehran دانلود می‌شود.',
  },
];

export const ProjectFilesModal: React.FC<ProjectFilesModalProps> = ({
  project,
  onClose,
  onLoadProject,
  onResetSample,
  onNotify,
}) => {
  const [modalView, setModalView] = useState<'main' | 'new-wizard' | 'calendar-export'>('main');
  const [exportingExcel, setExportingExcel] = useState(false);

  // New Project Wizard state
  const [newMode, setNewMode] = useState<ProjectMode>('simple');
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [selectedDomainId, setSelectedDomainId] = useState<string>('none');
  // Default Iranian weekend: Thursday (4) and Friday (5)
  const [weekends, setWeekends] = useState<boolean[]>([
    false,
    false,
    false,
    false,
    true,
    true,
    false,
  ]);

  // Calendar Export Selector state
  const [calProvider, setCalProvider] = useState<CalendarProvider>('outlook-desktop');
  const [calScope, setCalScope] = useState<'all' | 'milestones' | 'critical'>('all');
  const [calIncludeAlarm, setCalIncludeAlarm] = useState(true);
  const [calIncludeJalali, setCalIncludeJalali] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openWizardWithMode = (mode: ProjectMode) => {
    setNewMode(mode);
    setModalView('new-wizard');
  };

  const handleImportGan = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseGanXml(text);
      onLoadProject(parsed);
      onNotify(
        `پروژه «${parsed.name}» بارگذاری شد (${toPersianDigits(parsed.tasks.length)} فعالیت).`,
        'info'
      );
      onClose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'خطا در خواندن فایل XML گانت‌پروژه (.gan).',
        'error'
      );
    }
  };

  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenDomain =
      newMode === 'pro'
        ? ROLE_DOMAIN_PRESETS.find((d) => d.id === selectedDomainId)
        : undefined;

    const created = createBlankProject({
      name: newName,
      company: newCompany,
      description: newDesc,
      weekends,
      onlyShowWeekends: false,
      mode: newMode,
      extraRoles: chosenDomain?.roles,
    });
    onLoadProject(created);
    onNotify(
      `پروژه «${created.name}» در حالت ${newMode === 'simple' ? 'ساده' : 'حرفه‌ای'} ایجاد شد.`,
      'info'
    );
    onClose();
  };

  const baseSlug =
    (project.name || 'ganttproject')
      .trim()
      .replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project';

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      await exportToExcelXlsx(project, `${baseSlug}.xlsx`);
      onNotify(`فایل اکسل گانت چارت (${baseSlug}.xlsx) با نوارهای رنگی ذخیره شد.`, 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'خطا در ساخت فایل اکسل.',
        'error'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const activeProviderMeta =
    CALENDAR_PROVIDERS.find((p) => p.id === calProvider) ?? CALENDAR_PROVIDERS[0];

  const calendarTasksPreview = project.tasks.filter((t) => {
    if (calScope === 'milestones') return t.isMilestone;
    if (calScope === 'critical') return t.isCritical;
    return !t.isSummary;
  });

  const handleDownloadIcs = () => {
    const ics = exportToIcs(project, {
      provider: calProvider,
      scope: calScope,
      includeAlarm: calIncludeAlarm,
      includeJalaliInTitle: calIncludeJalali,
    });
    triggerFileDownload(`${baseSlug}-${calProvider}.ics`, ics, 'text/calendar;charset=utf-8');
    onNotify(
      `فایل تقویم برای «${activeProviderMeta.label}» ذخیره شد (${toPersianDigits(
        calendarTasksPreview.length || project.tasks.length
      )} رویداد).`,
      'info'
    );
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
          <div>
            <h2 className="text-base font-semibold text-slate-900">پرونده‌ها و خروجی پروژه</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تولید گانت چارت ساده یا حرفه‌ای. لطفاً یکی را انتخاب کنید.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {modalView === 'new-wizard' && (
            <form onSubmit={handleCreateNew} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {newMode === 'simple'
                    ? 'تولید گانت چارت ساده (پروژه جدید)'
                    : 'تولید گانت چارت حرفه‌ای (پروژه جدید)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalView('main')}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  بازگشت به پرونده‌ها
                </button>
              </div>

              {/* Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewMode('simple')}
                  className={`p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                    newMode === 'simple'
                      ? 'border-emerald-600 bg-emerald-50/75 ring-1 ring-emerald-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    تولید گانت چارت ساده
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    فقط نمودار گانت؛ ثبت سریع فعالیت و تاریخ با قابلیت کشیدن نوار از دو طرف بدون
                    پیچیدگی‌های منابع و پرت.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setNewMode('pro')}
                  className={`p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                    newMode === 'pro'
                      ? 'border-indigo-600 bg-indigo-50/75 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Layers className="w-4 h-4 text-indigo-700" />
                    تولید گانت چارت حرفه‌ای
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    امکانات کامل شامل نمودار منابع، شبکه پرت، مسیر بحرانی، مبناها، نقش‌ها و ستون‌های
                    سفارشی.
                  </p>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  نام پروژه
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثلاً دفتر فنی، برنامه تولید قطعه، راه‌اندازی سامانه..."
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
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="اختیاری"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                {newMode === 'pro' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      زمینه کاری (الگوی آماده نقش‌ها)
                    </label>
                    <select
                      value={selectedDomainId}
                      onChange={(e) => setSelectedDomainId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="none">بدون الگوی اضافی (پیش‌فرض)</option>
                      {ROLE_DOMAIN_PRESETS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  توضیحات
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  روزهای تعطیل پایان هفته
                </span>
                <div className="flex flex-wrap gap-2">
                  {SATURDAY_FIRST_DAY_INDICES.map((idx) => {
                    const dayName = PERSIAN_WEEKDAY_NAMES[idx];
                    return (
                      <label
                        key={idx}
                        className={`px-2.5 py-1.5 text-xs rounded-md border cursor-pointer select-none ${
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
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalView('main')}
                  className="px-4 py-1.5 text-xs font-medium border border-slate-300 rounded-md cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md cursor-pointer"
                >
                  ایجاد پروژه
                </button>
              </div>
            </form>
          )}

          {modalView === 'calendar-export' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-700" />
                  انتخاب تقویم برای ثبت و خروجی زمان‌بندی
                </h3>
                <button
                  type="button"
                  onClick={() => setModalView('main')}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  بازگشت به پرونده‌ها
                </button>
              </div>

              {/* Calendar Provider Selection */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  نرم‌افزار تقویم (کلندر) مقصد را انتخاب کنید:
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {CALENDAR_PROVIDERS.map((prov) => {
                    const selected = calProvider === prov.id;
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => setCalProvider(prov.id)}
                        className={`p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/75 ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{prov.label}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{prov.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scope & Options */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/80 space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="text-xs font-medium text-slate-700 inline-flex items-center gap-2">
                    محدوده رویدادها:
                    <select
                      value={calScope}
                      onChange={(e) =>
                        setCalScope(e.target.value as 'all' | 'milestones' | 'critical')
                      }
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="all">همه فعالیت‌ها و نقاط عطف</option>
                      <option value="milestones">فقط نقاط عطف (Milestones)</option>
                      <option value="critical">فقط فعالیت‌های مسیر بحرانی</option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calIncludeAlarm}
                      onChange={(e) => setCalIncludeAlarm(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    یادآور یک روز قبل از شروع
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calIncludeJalali}
                      onChange={(e) => setCalIncludeJalali(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    درج تاریخ شمسی در عنوان
                  </label>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed border-t border-slate-200 pt-2">
                  {activeProviderMeta.guide}
                </p>
              </div>

              {/* Direct 1-click web registration list for Google Calendar / Outlook Web */}
              {(calProvider === 'google' || calProvider === 'outlook-web') &&
                calendarTasksPreview.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">
                      ثبت مستقیم تکی در{' '}
                      {calProvider === 'google' ? 'گوگل کلندر' : 'اوتلوک وب'} (
                      {toPersianDigits(calendarTasksPreview.length)} مورد):
                    </div>
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {calendarTasksPreview.map((t) => {
                        const url =
                          calProvider === 'google'
                            ? buildGoogleCalendarUrl(t, project)
                            : buildOutlookWebCalendarUrl(t, project);
                        return (
                          <div
                            key={t.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{t.name}</div>
                              <div className="text-[10px] text-slate-500">
                                {formatJalaliShort(t.startDate)}
                                {!t.isMilestone && ` تا ${formatJalaliShort(t.displayEndDate)}`}
                              </div>
                            </div>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 rounded inline-flex items-center gap-1 shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              ثبت در تقویم
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setModalView('main')}
                  className="px-4 py-1.5 text-xs font-medium border border-slate-300 rounded-md cursor-pointer"
                >
                  بازگشت
                </button>
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="px-4 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  دانلود فایل تقویم (.ics) برای {activeProviderMeta.label.split('(')[0].trim()}
                </button>
              </div>
            </div>
          )}

          {modalView === 'main' && (
            <>
              {/* Create New: Simple vs Pro prominent cards */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">
                  شروع پروژه جدید (انتخاب نوع گانت چارت)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => openWizardWithMode('simple')}
                    className="p-3.5 text-right border-2 border-emerald-200 bg-emerald-50/55 rounded-lg hover:bg-emerald-50 hover:border-emerald-400 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-emerald-900">
                      <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="text-xs font-bold">تولید گانت چارت ساده</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                      مناسب شروع سریع؛ فقط نمودار گانت با ورود ساده نام و تاریخ و امکان کشیدن نوار از
                      ابتدا و انتها.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => openWizardWithMode('pro')}
                    className="p-3.5 text-right border-2 border-indigo-200 bg-indigo-50/55 rounded-lg hover:bg-indigo-50 hover:border-indigo-400 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-indigo-900">
                      <Briefcase className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span className="text-xs font-bold">تولید گانت چارت حرفه‌ای</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                      کامل و مهندسی؛ شامل نمودار منابع، شبکه پرت، مسیر بحرانی، نقش‌های تخصصی و
                      ستون‌های سفارشی.
                    </p>
                  </button>
                </div>

                {/* Open file / Sample */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 flex items-center gap-3 text-right border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-slate-700 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        باز کردن فایل گانت (.gan)
                      </div>
                      <div className="text-[11px] text-slate-500">ورود فایل GanttProject</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onResetSample();
                      onNotify('پروژه نمونه ساخت ساختمان مسکونی بارگذاری شد.', 'info');
                      onClose();
                    }}
                    className="p-3 flex items-center gap-3 text-right border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Home className="w-4 h-4 text-slate-700 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        نمونه ساخت ساختمان
                      </div>
                      <div className="text-[11px] text-slate-500">
                        بارگذاری پروژه نمونه (حالت حرفه‌ای)
                      </div>
                    </div>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".gan,.xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportGan(f);
                  }}
                />
              </div>

              {/* Export Formats */}
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">خروجی از پروژه فعلی</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={exportingExcel}
                    onClick={handleExportExcel}
                    className="p-3 flex items-start gap-3 border border-emerald-200 bg-emerald-50/45 rounded-md hover:bg-emerald-50 hover:border-emerald-400 text-right cursor-pointer disabled:opacity-60"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {exportingExcel
                          ? 'در حال ساخت نمودار گانت اکسل...'
                          : 'فایل اکسل نمودار گانت (.xlsx)'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        خروجی گرافیکی کامل گانت چارت با نوارهای رنگی اجرا، درصد پیشرفت و تقویم شمسی
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalView('calendar-export')}
                    className="p-3 flex items-start gap-3 border border-indigo-200 bg-indigo-50/45 rounded-md hover:bg-indigo-50 hover:border-indigo-400 text-right cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-indigo-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        ثبت در تقویم‌ها (.ics / Outlook / Google)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        انتخاب تقویم مقصد (اوتلوک، گوگل کلندر، اپل یا استاندارد) با یادآور
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerFileDownload(
                        `${baseSlug}.gan`,
                        exportToGanXml(project),
                        'application/xml'
                      );
                      onNotify(`فایل ${baseSlug}.gan ذخیره شد.`, 'info');
                    }}
                    className="p-3 flex items-start gap-3 border border-slate-200 rounded-md hover:bg-slate-50 text-right cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        فایل گانت‌پروژه (.gan)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        فایل کامل XML سازگار با نسخه دسکتاپ GanttProject
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerFileDownload(`${baseSlug}.csv`, exportToCsv(project), 'text/csv');
                      onNotify(`فایل ${baseSlug}.csv ذخیره شد.`, 'info');
                    }}
                    className="p-3 flex items-start gap-3 border border-slate-200 rounded-md hover:bg-slate-50 text-right cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">صفحه‌گسترده (.csv)</div>
                      <div className="text-[11px] text-slate-500">
                        جدول فعالیت‌ها، تاریخ‌های شمسی، هزینه‌ها، وابستگی‌ها و منابع
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setTimeout(() => window.print(), 100);
                    }}
                    className="p-3 flex items-start gap-3 border border-slate-200 rounded-md hover:bg-slate-50 text-right cursor-pointer sm:col-span-2"
                  >
                    <Printer className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">چاپ / ذخیره PDF</div>
                      <div className="text-[11px] text-slate-500">
                        چاپ نمای فعلی زمان‌بندی و نمودار گانت با حفظ رنگ نوارها
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
