import React, { useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Home,
  Printer,
  Upload,
  X,
} from 'lucide-react';
import { createBlankProject } from '../../data/houseBuildingSample';
import {
  exportToCsv,
  exportToGanXml,
  exportToIcs,
  parseGanXml,
  triggerFileDownload,
} from '../../engine/io';
import {
  PERSIAN_WEEKDAY_NAMES,
  SATURDAY_FIRST_DAY_INDICES,
  toPersianDigits,
} from '../../engine/jalali';
import { ProjectData } from '../../types/gantt';

interface ProjectFilesModalProps {
  project: ProjectData;
  onClose: () => void;
  onLoadProject: (next: ProjectData) => void;
  onResetSample: () => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

export const ProjectFilesModal: React.FC<ProjectFilesModalProps> = ({
  project,
  onClose,
  onLoadProject,
  onResetSample,
  onNotify,
}) => {
  const [showNewWizard, setShowNewWizard] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newDesc, setNewDesc] = useState('');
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    const created = createBlankProject({
      name: newName,
      company: newCompany,
      description: newDesc,
      weekends,
      onlyShowWeekends: false,
    });
    onLoadProject(created);
    onNotify(`پروژه «${created.name}» ایجاد شد.`, 'info');
    onClose();
  };

  const baseSlug =
    (project.name || 'ganttproject')
      .trim()
      .replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white rounded-lg border border-slate-200 shadow-xl flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">پرونده‌ها و خروجی پروژه</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              باز کردن فایل‌های .gan، ایجاد پروژه جدید یا دریافت خروجی از زمان‌بندی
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
          {showNewWizard ? (
            <form onSubmit={handleCreateNew} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">ایجاد پروژه جدید</h3>
                <button
                  type="button"
                  onClick={() => setShowNewWizard(false)}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  بازگشت به پرونده‌ها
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
                  placeholder="مثلاً راه‌اندازی سامانه جدید"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  سازمان / شرکت
                </label>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  توضیحات
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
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
                  onClick={() => setShowNewWizard(false)}
                  className="px-4 py-1.5 text-xs font-medium border border-slate-200 rounded-md cursor-pointer"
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
          ) : (
            <>
              {/* Create / Open */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">باز کردن یا ایجاد</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowNewWizard(true)}
                    className="p-3 text-right border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4 text-slate-700 mb-1.5" />
                    <div className="text-xs font-semibold text-slate-900">پروژه جدید</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">شروع زمان‌بندی خام</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 text-right border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-slate-700 mb-1.5" />
                    <div className="text-xs font-semibold text-slate-900">باز کردن فایل .gan</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">ورود فایل GanttProject</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onResetSample();
                      onNotify('پروژه نمونه ساخت ساختمان مسکونی بارگذاری شد.', 'info');
                      onClose();
                    }}
                    className="p-3 text-right border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Home className="w-4 h-4 text-slate-700 mb-1.5" />
                    <div className="text-xs font-semibold text-slate-900">نمونه ساخت ساختمان</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">بارگذاری پروژه نمونه</div>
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
                        فعالیت‌ها، تاریخ‌های شمسی، هزینه‌ها، وابستگی‌ها و منابع
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerFileDownload(
                        `${baseSlug}.ics`,
                        exportToIcs(project),
                        'text/calendar'
                      );
                      onNotify(`فایل ${baseSlug}.ics ذخیره شد.`, 'info');
                    }}
                    className="p-3 flex items-start gap-3 border border-slate-200 rounded-md hover:bg-slate-50 text-right cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">تقویم (.ics)</div>
                      <div className="text-[11px] text-slate-500">
                        ورود نقاط عطف و تاریخ فعالیت‌ها به نرم‌افزارهای تقویم
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setTimeout(() => window.print(), 100);
                    }}
                    className="p-3 flex items-start gap-3 border border-slate-200 rounded-md hover:bg-slate-50 text-right cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">چاپ / ذخیره PDF</div>
                      <div className="text-[11px] text-slate-500">
                        چاپ نمای فعلی زمان‌بندی پروژه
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
