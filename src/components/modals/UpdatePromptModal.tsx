import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  HardDriveDownload,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatJalaliNumeric, toPersianDigits } from '../../engine/jalali';
import {
  downloadUpdateInDesktop,
  formatBytesCompact,
  getDesktopDownloadState,
  isDesktopUpdaterAvailable,
  isSafeHttpsUrl,
  openDownloadedInstaller,
  showDownloadedInstallerInFolder,
  subscribeDesktopDownloadState,
  UpdateCheckResult,
} from '../../engine/updater';
import type { DesktopDownloadProgress, DesktopDownloadResult } from '../../types/desktop';

interface UpdatePromptModalProps {
  updateInfo: UpdateCheckResult;
  onClose: () => void;
  onBackupProject?: () => void;
}

export const UpdatePromptModal: React.FC<UpdatePromptModalProps> = ({
  updateInfo,
  onClose,
  onBackupProject,
}) => {
  const desktopMode = isDesktopUpdaterAvailable();

  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DesktopDownloadProgress | null>(null);
  const [downloadResult, setDownloadResult] = useState<DesktopDownloadResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [backupSaved, setBackupSaved] = useState(false);

  // Sync with Electron Main Process download state to avoid UI conflicts across modals
  useEffect(() => {
    if (!desktopMode) return;
    let active = true;
    getDesktopDownloadState().then((st) => {
      if (!active || !st) return;
      setDownloading(st.inProgress);
      if (st.progress) setProgress(st.progress);
      if (st.lastResult) setDownloadResult(st.lastResult);
    });
    const unsubscribe = subscribeDesktopDownloadState((st) => {
      if (!active) return;
      setDownloading(st.inProgress);
      if (st.progress) setProgress(st.progress);
      if (st.lastResult) setDownloadResult(st.lastResult);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [desktopMode]);

  const publishedDate =
    updateInfo.publishedAt && updateInfo.publishedAt.length >= 10
      ? formatJalaliNumeric(updateInfo.publishedAt.slice(0, 10))
      : null;

  const safeDownloadHref = isSafeHttpsUrl(updateInfo.downloadUrl)
    ? updateInfo.downloadUrl
    : undefined;
  const safeReleaseHref = isSafeHttpsUrl(updateInfo.releaseUrl)
    ? updateInfo.releaseUrl
    : undefined;
  const verifiedDownloadReady = Boolean(
    downloadResult?.ok && downloadResult.sha256Verified === true && downloadResult.filePath
  );

  const handleDesktopDownload = async () => {
    if (!updateInfo.downloadUrl || !updateInfo.hasSha256Source || downloading) return;
    setDownloading(true);
    setActionError(null);
    setDownloadResult(null);
    setProgress({
      receivedBytes: 0,
      totalBytes: updateInfo.assetSizeBytes || 0,
      percent: 0,
    });
    try {
      const res = await downloadUpdateInDesktop(
        {
          url: updateInfo.downloadUrl,
          fileName: updateInfo.fileName,
          version: updateInfo.latestVersion,
          sha256AssetUrl: updateInfo.sha256AssetUrl,
          expectedSha256: updateInfo.expectedSha256,
        },
        (p) => setProgress(p)
      );
      setDownloadResult(res);
    } finally {
      setDownloading(false);
    }
  };

  const handleRunInstaller = async () => {
    if (!verifiedDownloadReady || !downloadResult?.filePath) return;
    setActionError(null);
    const res = await openDownloadedInstaller(downloadResult.filePath);
    if (!res.ok) {
      setActionError(res.error || 'اجرای فایل نصب با خطا مواجه شد.');
    }
  };

  const handleShowFolder = async () => {
    if (!verifiedDownloadReady || !downloadResult?.filePath) return;
    setActionError(null);
    const res = await showDownloadedInstallerInFolder(downloadResult.filePath);
    if (!res.ok) {
      setActionError(res.error || 'امکان نمایش پوشه فایل وجود نداشت.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={downloading ? undefined : onClose}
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
            disabled={downloading}
            onClick={onClose}
            aria-label="بستن"
            className="p-1 rounded-md text-teal-100 hover:text-white hover:bg-teal-600/80 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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

          {(publishedDate || updateInfo.assetSizeBytes) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-0.5">
              {publishedDate && <span>تاریخ انتشار: {publishedDate}</span>}
              {updateInfo.assetSizeBytes ? (
                <span>
                  حجم فایل: {toPersianDigits(formatBytesCompact(updateInfo.assetSizeBytes))}
                </span>
              ) : null}
            </div>
          )}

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

          {/* User data preservation notice + optional backup */}
          <div className="p-2.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              اطلاعات و پروژه‌های شما هنگام ارتقا حفظ می‌شوند.
            </span>
            {onBackupProject && (
              <button
                type="button"
                onClick={() => {
                  onBackupProject();
                  setBackupSaved(true);
                }}
                className="text-[11px] font-semibold text-teal-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                {backupSaved ? 'پشتیبان ذخیره شد' : 'ذخیره پشتیبان (.gan)'}
              </button>
            )}
          </div>

          {/* Desktop Fail-Closed warning if release lacks SHA-256 */}
          {desktopMode && !updateInfo.hasSha256Source && (
            <div className="p-2.5 rounded-md border border-rose-300 bg-rose-50 text-rose-900 text-[11px] flex items-start gap-1.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <span>
                فایل یا کد اصالت‌سنجی SHA-256 برای این انتشار ثبت نشده است؛ دریافت و اجرای
                درون‌برنامه‌ای به دلایل امنیتی غیرفعال است.
              </span>
            </div>
          )}

          {/* Desktop progress & post-download explicit user confirmation */}
          {desktopMode && downloading && progress && (
            <div className="space-y-1.5 text-[11px] text-slate-700">
              <div className="flex items-center justify-between">
                <span>
                  در حال دریافت:{' '}
                  {toPersianDigits(formatBytesCompact(progress.receivedBytes) || '0')}
                  {progress.totalBytes > 0
                    ? ` از ${toPersianDigits(formatBytesCompact(progress.totalBytes))}`
                    : ''}
                </span>
                {progress.percent !== null && (
                  <span className="font-mono-num font-bold">
                    {toPersianDigits(`${progress.percent}%`)}
                  </span>
                )}
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-700 transition-all duration-150"
                  style={{ width: `${progress.percent ?? 15}%` }}
                />
              </div>
            </div>
          )}

          {desktopMode && downloadResult && !downloadResult.ok && (
            <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-rose-900 text-xs leading-relaxed">
              {downloadResult.error}
            </div>
          )}

          {desktopMode && verifiedDownloadReady && downloadResult?.filePath && (
            <div className="p-3 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-950 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                فایل نصب دریافت و با SHA-256 تأیید شد.
              </div>
              <div className="text-[11px] text-slate-700 break-all" dir="ltr">
                {downloadResult.filePath}
              </div>
              <div className="text-[11px] text-emerald-800 font-medium">
                اصالت فایل با کد SHA-256 انتشار رسمی گیت‌هاب تأیید شد.
              </div>
              <div className="text-[11px] text-slate-600 leading-relaxed">
                نکته: پس از باز شدن پنجره نصب ویندوز، نرم‌افزار گانت‌پروژه را ببندید تا ارتقا بدون
                خطای قفل فایل انجام شود.
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRunInstaller}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  اجرای فایل نصب
                </button>
                <button
                  type="button"
                  onClick={handleShowFolder}
                  className="px-3 py-1.5 text-xs font-medium bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  نمایش در پوشه
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div className="p-2 rounded border border-rose-200 bg-rose-50 text-rose-900 text-[11px]">
              {actionError}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
            {safeReleaseHref ? (
              <a
                href={safeReleaseHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-slate-500 hover:text-teal-800 hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                صفحه انتشار
              </a>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={onClose}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {verifiedDownloadReady ? 'بستن' : 'فعلاً نه'}
              </button>

              {desktopMode ? (
                !verifiedDownloadReady &&
                updateInfo.hasSha256Source && (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDesktopDownload}
                    className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading ? 'در حال دریافت...' : 'بله، دریافت فایل نصب'}
                  </button>
                )
              ) : (
                safeDownloadHref && (
                  <a
                    href={safeDownloadHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    بله، دریافت و به‌روزرسانی
                  </a>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
