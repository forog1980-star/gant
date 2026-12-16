import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Globe,
  Mail,
  Phone,
  RefreshCw,
  WifiOff,
  X,
} from 'lucide-react';
import { formatJalaliNumeric, toPersianDigits } from '../../engine/jalali';
import {
  APP_VERSION,
  checkForAppUpdates,
  getAutoUpdateEnabled,
  getConfiguredGithubRepo,
  getLastUpdateCheckTime,
  setAutoUpdateEnabled,
  setConfiguredGithubRepo,
  UpdateCheckResult,
} from '../../engine/updater';

interface AsanSazModalProps {
  onClose: () => void;
}

const ASANSAZ_LOGO_SRC = './assets/aistudio/__________________________1__ff3d8c74.webp';

export const AsanSazModal: React.FC<AsanSazModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<'about' | 'update'>('about');

  const [autoUpdate, setAutoUpdate] = useState<boolean>(() => getAutoUpdateEnabled());
  const [githubRepo, setGithubRepo] = useState<string>(() => getConfiguredGithubRepo());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [lastCheckIso, setLastCheckIso] = useState<string | null>(() => getLastUpdateCheckTime());

  const handleManualCheckUpdate = async () => {
    const cleanedRepo = setConfiguredGithubRepo(githubRepo);
    setGithubRepo(cleanedRepo);
    setCheckingUpdate(true);
    try {
      const res = await checkForAppUpdates(cleanedRepo);
      setUpdateResult(res);
      setLastCheckIso(getLastUpdateCheckTime());
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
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
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-teal-100 hover:text-white hover:bg-teal-600/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Minimal Tabs */}
        <div className="px-5 border-b border-slate-200 bg-slate-50/80 flex items-center gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setTab('about')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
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
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    نسخه فعلی: {toPersianDigits(APP_VERSION)}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {lastCheckIso
                      ? `آخرین بررسی: ${formatJalaliNumeric(lastCheckIso.slice(0, 10))}`
                      : 'آماده بررسی نسخه جدید'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={handleManualCheckUpdate}
                  className="px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                  />
                  {checkingUpdate ? 'در حال بررسی...' : 'بررسی به‌روزرسانی'}
                </button>
              </div>

              {updateResult && (
                <div
                  className={`p-3 rounded-lg border text-xs space-y-2.5 ${
                    updateResult.status === 'update-available'
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : updateResult.status === 'up-to-date'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                        : updateResult.status === 'offline'
                          ? 'border-slate-300 bg-slate-100 text-slate-800'
                          : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <div className="flex items-start gap-2 font-semibold leading-relaxed">
                    {updateResult.status === 'up-to-date' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : updateResult.status === 'offline' ? (
                      <WifiOff className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    ) : (
                      <RefreshCw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    )}
                    <span>{updateResult.message}</span>
                  </div>

                  {updateResult.status === 'update-available' && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-200/80">
                      <span className="text-[11px] font-medium">
                        نسخه جدید: {toPersianDigits(updateResult.latestVersion || '')}
                      </span>
                      <a
                        href={updateResult.downloadUrl || updateResult.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        دریافت نسخه جدید
                      </a>
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoUpdate}
                  onChange={(e) => {
                    setAutoUpdate(e.target.checked);
                    setAutoUpdateEnabled(e.target.checked);
                  }}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                بررسی خودکار نسخه جدید هنگام اجرای برنامه
              </label>

              {/* Subtle collapsible repo setting to keep UI clean & uncluttered */}
              <details className="text-[11px] text-slate-500">
                <summary className="cursor-pointer hover:text-slate-800 select-none">
                  تنظیمات پیشرفته نشانی دریافت به‌روزرسانی
                </summary>
                <div className="mt-2 space-y-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={githubRepo}
                    onChange={(e) => {
                      setGithubRepo(e.target.value);
                      setConfiguredGithubRepo(e.target.value);
                    }}
                    placeholder="username/repository-name"
                    className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-800 border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                  <p className="text-[10px] text-slate-400">
                    در نسخه نصبی ساخته‌شده روی گیت‌هاب این نشانی به‌صورت خودکار ثبت می‌شود.
                  </p>
                </div>
              </details>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-end">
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
