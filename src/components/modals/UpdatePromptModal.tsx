import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { toPersianDigits } from '../../engine/jalali';
import { UpdateCheckResult } from '../../engine/updater';

interface UpdatePromptModalProps {
  updateInfo: UpdateCheckResult;
  onClose: () => void;
}

export const UpdatePromptModal: React.FC<UpdatePromptModalProps> = ({
  updateInfo,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 bg-teal-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-teal-100" />
            <h2 className="text-sm font-bold">اعلان به‌روزرسانی نرم‌افزار</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1 rounded-md text-teal-100 hover:text-white hover:bg-teal-600/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm font-semibold text-slate-900 leading-relaxed">
            نسخه جدید گانت‌پروژه آماده دریافت است. مایل به به‌روزرسانی هستید؟
          </p>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-md border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500">نسخه فعلی</div>
              <div className="font-mono-num font-bold text-slate-800 mt-0.5">
                {toPersianDigits(updateInfo.currentVersion)}
              </div>
            </div>
            <div className="p-2.5 rounded-md border border-emerald-200 bg-emerald-50/70">
              <div className="text-[11px] text-emerald-700">نسخه جدید</div>
              <div className="font-mono-num font-bold text-emerald-900 mt-0.5">
                {toPersianDigits(updateInfo.latestVersion || '')}
              </div>
            </div>
          </div>

          {updateInfo.releaseNotes && (
            <div className="p-3 rounded-md border border-slate-200 bg-slate-50/70 max-h-32 overflow-y-auto">
              <div className="text-[11px] font-semibold text-slate-700 mb-1">
                تغییرات نسخه جدید:
              </div>
              <div className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
                {updateInfo.releaseNotes}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              فعلاً نه
            </button>
            <a
              href={updateInfo.downloadUrl || updateInfo.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              بله، دریافت و به‌روزرسانی
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
