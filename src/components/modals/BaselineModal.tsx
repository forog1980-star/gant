import React, { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { formatJalaliNumeric, toPersianDigits } from '../../engine/jalali';
import { Baseline } from '../../types/gantt';

interface BaselineModalProps {
  baselines: Baseline[];
  activeBaselineId: string | null;
  onClose: () => void;
  onCreate: (name: string) => void;
  onSelectActive: (id: string | null) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

export const BaselineModal: React.FC<BaselineModalProps> = ({
  baselines,
  activeBaselineId,
  onClose,
  onCreate,
  onSelectActive,
  onRename,
  onDelete,
}) => {
  const [name, setName] = useState(`مبنای ${toPersianDigits(baselines.length + 1)}`);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(name);
    setName(`مبنای ${toPersianDigits(baselines.length + 2)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">مبناهای پروژه</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ثبت نسخه مبنا از زمان‌بندی برای مقایسه انحرافات روی نمودار گانت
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

        <div className="p-5 space-y-4">
          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="نام مبنا..."
              className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              ذخیره مبنا
            </button>
          </form>

          <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {baselines.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                هنوز هیچ مبنایی ذخیره نشده است. یک مبنا ایجاد کنید تا تاریخ‌های فعلی ثبت شوند.
              </div>
            ) : (
              baselines.map((b) => {
                const isActive = b.id === activeBaselineId;
                return (
                  <div
                    key={b.id}
                    className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                      isActive ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <input
                      type="text"
                      value={b.name}
                      onChange={(e) => onRename(b.id, e.target.value)}
                      className="text-xs font-medium text-slate-900 bg-transparent border-b border-transparent focus:border-slate-300 focus:outline-none flex-1 min-w-0"
                    />
                    <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                      {formatJalaliNumeric(b.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectActive(isActive ? null : b.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3" />}
                      {isActive ? 'در حال نمایش' : 'مقایسه'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(b.id)}
                      title="حذف مبنا"
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
