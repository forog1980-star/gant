import React, { useState } from 'react';
import { Building2, Globe, Mail, Phone, RefreshCw, X } from 'lucide-react';
import { toPersianDigits } from '../../engine/jalali';
import { APP_VERSION } from '../../engine/updater';
import { UpdateCheckerPanel } from '../common/UpdateCheckerPanel';

interface AsanSazModalProps {
  onClose: () => void;
  onBackupProject?: () => void;
}

const ASANSAZ_LOGO_SRC = './assets/aistudio/__________________________1__ff3d8c74.webp';

export const AsanSazModal: React.FC<AsanSazModalProps> = ({ onClose, onBackupProject }) => {
  const [tab, setTab] = useState<'about' | 'update'>('about');
  const [updateDownloading, setUpdateDownloading] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={updateDownloading ? undefined : onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-teal-700 text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold">آسان‌ساز</h2>
            <p className="text-[11px] text-teal-100 mt-0.5">
              گروه نرم‌افزاری آسان‌ساز · نسخه {toPersianDigits(APP_VERSION)}
            </p>
          </div>
          <button
            type="button"
            disabled={updateDownloading}
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-teal-100 hover:text-white hover:bg-teal-600/80 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Minimal Tabs */}
        <div className="px-5 border-b border-slate-200 bg-slate-50/80 flex items-center gap-6 shrink-0">
          <button
            type="button"
            disabled={updateDownloading}
            onClick={() => setTab('about')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              tab === 'about'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            درباره آسان‌ساز
          </button>
          <button
            type="button"
            onClick={() => setTab('update')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'update'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            به‌روزرسانی
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'about' && (
            <>
              {/* AsanSaz Official Logo */}
              <div className="flex flex-col items-center justify-center py-3 px-4 rounded-lg border border-slate-200 bg-white">
                <img
                  src={ASANSAZ_LOGO_SRC}
                  alt="لوگوی گروه نرم‌افزاری آسان‌ساز"
                  className="h-36 w-auto object-contain select-none"
                />
              </div>

              {/* Producer & Contact Info */}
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
                  <a
                    href="mailto:mahdyabbasy@yahoo.com"
                    dir="ltr"
                    className="font-semibold text-teal-800 hover:underline font-mono-num"
                  >
                    mahdyabbasy@yahoo.com
                  </a>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
                    <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    تلفن ارتباط با ما
                  </span>
                  <a
                    href="tel:09198675179"
                    className="font-semibold text-slate-900 hover:text-teal-800 hover:underline inline-flex items-center gap-1.5"
                  >
                    <span dir="ltr" className="font-mono-num">
                      09198675179
                    </span>
                    <span className="text-slate-500 font-medium">(عباسی)</span>
                  </a>
                </div>
              </div>
            </>
          )}

          {tab === 'update' && (
            <UpdateCheckerPanel
              onBackupProject={onBackupProject}
              onDownloadingChange={setUpdateDownloading}
              compact
            />
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              disabled={updateDownloading}
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {updateDownloading ? 'در حال دریافت...' : 'بستن'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
