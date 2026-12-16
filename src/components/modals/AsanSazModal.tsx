import React from 'react';
import { Building2, Globe, Image as ImageIcon, Mail, Phone, X } from 'lucide-react';

interface AsanSazModalProps {
  onClose: () => void;
}

export const AsanSazModal: React.FC<AsanSazModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 bg-teal-700 text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">آسان‌ساز</h2>
            <p className="text-[11px] text-teal-100 mt-0.5">درباره تولیدکننده نرم‌افزار</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-teal-100 hover:text-white hover:bg-teal-600/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Logo Placeholder Box */}
          <div className="flex flex-col items-center justify-center p-5 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/80">
            <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 shadow-2xs">
              <ImageIcon className="w-7 h-7" />
            </div>
            <span className="mt-2.5 text-xs font-semibold text-slate-600">محل درج لوگو</span>
            <span className="text-[11px] text-slate-400 mt-0.5">گروه نرم‌افزاری آسان‌ساز</span>
          </div>

          {/* Producer Details */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                تولیدکننده
              </span>
              <span className="font-semibold text-slate-900">گروه نرم‌افزاری آسان‌ساز</span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                کشور تولیدکننده
              </span>
              <span className="font-semibold text-slate-900">ایران</span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Mail className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                ایمیل
              </span>
              <span className="text-slate-400 font-mono-num" dir="ltr">
                —
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                تلفن ارتباط با ما
              </span>
              <span className="text-slate-400 font-mono-num" dir="ltr">
                —
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
