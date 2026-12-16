import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  HardDriveDownload,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { formatJalaliNumeric, toPersianDigits } from '../../engine/jalali';
import {
  APP_VERSION,
  checkForAppUpdates,
  DEFAULT_GITHUB_REPO,
  downloadUpdateInDesktop,
  formatBytesCompact,
  getAutoUpdateEnabled,
  getConfiguredGithubRepo,
  getDesktopDownloadState,
  getLastUpdateCheckTime,
  isDesktopUpdaterAvailable,
  isSafeHttpsUrl,
  openDownloadedInstaller,
  setAutoUpdateEnabled,
  setConfiguredGithubRepo,
  showDownloadedInstallerInFolder,
  subscribeDesktopDownloadState,
  UpdateCheckResult,
} from '../../engine/updater';
import type { DesktopDownloadProgress, DesktopDownloadResult } from '../../types/desktop';

interface UpdateCheckerPanelProps {
  onBackupProject?: () => void;
  onDownloadingChange?: (downloading: boolean) => void;
  compact?: boolean;
}

function formatPublishedJalali(iso?: string): string | null {
  if (!iso || iso.length < 10) return null;
  try {
    return formatJalaliNumeric(iso.slice(0, 10));
  } catch {
    return null;
  }
}

export const UpdateCheckerPanel: React.FC<UpdateCheckerPanelProps> = ({
  onBackupProject,
  onDownloadingChange,
  compact = false,
}) => {
  const desktopMode = isDesktopUpdaterAvailable();

  const [autoUpdate, setAutoUpdate] = useState<boolean>(() => getAutoUpdateEnabled());
  const [githubRepo, setGithubRepo] = useState<string>(() => getConfiguredGithubRepo());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [lastCheckIso, setLastCheckIso] = useState<string | null>(() => getLastUpdateCheckTime());

  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DesktopDownloadProgress | null>(null);
  const [downloadResult, setDownloadResult] = useState<DesktopDownloadResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState(false);

  // Sync with Electron Main Process download state so reopening or switching modals never conflicts
  useEffect(() => {
    if (!desktopMode) return;
    let active = true;
    getDesktopDownloadState().then((st) => {
      if (!active || !st) return;
      setDownloading(st.inProgress);
      if (st.progress) setDownloadProgress(st.progress);
      if (st.lastResult) setDownloadResult(st.lastResult);
    });
    const unsubscribe = subscribeDesktopDownloadState((st) => {
      if (!active) return;
      setDownloading(st.inProgress);
      if (st.progress) setDownloadProgress(st.progress);
      if (st.lastResult) setDownloadResult(st.lastResult);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [desktopMode]);

  useEffect(() => {
    onDownloadingChange?.(downloading);
    return () => {
      onDownloadingChange?.(false);
    };
  }, [downloading, onDownloadingChange]);

  const handleManualCheckUpdate = async () => {
    if (checkingUpdate || downloading) return;
    const cleanedRepo = setConfiguredGithubRepo(githubRepo);
    setGithubRepo(cleanedRepo);
    setCheckingUpdate(true);
    setActionError(null);
    setDownloadResult(null);
    setDownloadProgress(null);
    try {
      const res = await checkForAppUpdates({ repoOverride: cleanedRepo });
      setUpdateResult(res);
      setLastCheckIso(getLastUpdateCheckTime());
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleDesktopDownload = async () => {
    if (!updateResult?.downloadUrl || !updateResult.hasSha256Source || downloading) return;
    setDownloading(true);
    setActionError(null);
    setDownloadResult(null);
    setDownloadProgress({
      receivedBytes: 0,
      totalBytes: updateResult.assetSizeBytes || 0,
      percent: 0,
    });
    try {
      const result = await downloadUpdateInDesktop(
        {
          url: updateResult.downloadUrl,
          fileName: updateResult.fileName,
          version: updateResult.latestVersion,
          sha256AssetUrl: updateResult.sha256AssetUrl,
          expectedSha256: updateResult.expectedSha256,
        },
        (progress) => setDownloadProgress(progress)
      );
      setDownloadResult(result);
    } finally {
      setDownloading(false);
    }
  };

  const handleRunInstaller = async () => {
    if (!downloadResult?.ok || !downloadResult.sha256Verified || !downloadResult.filePath) return;
    setActionError(null);
    const res = await openDownloadedInstaller(downloadResult.filePath);
    if (!res.ok) {
      setActionError(res.error || 'امکان اجرای فایل نصب وجود نداشت.');
    }
  };

  const handleShowFolder = async () => {
    if (!downloadResult?.ok || !downloadResult.sha256Verified || !downloadResult.filePath) return;
    setActionError(null);
    const res = await showDownloadedInstallerInFolder(downloadResult.filePath);
    if (!res.ok) {
      setActionError(res.error || 'امکان باز کردن پوشه فایل نصب وجود نداشت.');
    }
  };

  const handleBackupClick = () => {
    if (!onBackupProject) return;
    onBackupProject();
    setBackupNotice(true);
    setTimeout(() => setBackupNotice(false), 3500);
  };

  const publishedDateStr = formatPublishedJalali(updateResult?.publishedAt);
  const safeDownloadHref = isSafeHttpsUrl(updateResult?.downloadUrl)
    ? updateResult?.downloadUrl
    : undefined;
  const safeReleaseHref = isSafeHttpsUrl(updateResult?.releaseUrl)
    ? updateResult?.releaseUrl
    : undefined;
  const verifiedDownloadReady = Boolean(
    downloadResult?.ok && downloadResult.sha256Verified === true && downloadResult.filePath
  );

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Current version & manual check action */}
      <div className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/55 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-slate-900">
            نسخه فعلی نصب‌شده: {toPersianDigits(APP_VERSION)}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {lastCheckIso
              ? `آخرین بررسی: ${formatJalaliNumeric(lastCheckIso.slice(0, 10))}`
              : 'آماده بررسی نسخه جدید در گیت‌هاب'}
          </div>
        </div>
        <button
          type="button"
          disabled={checkingUpdate || downloading}
          onClick={handleManualCheckUpdate}
          className="px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
          {checkingUpdate ? 'در حال بررسی...' : 'بررسی به‌روزرسانی'}
        </button>
      </div>

      {/* Synchronized active download banner if download is running from another modal */}
      {desktopMode && downloading && !updateResult && downloadProgress && (
        <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50/90 text-amber-950 text-xs space-y-2">
          <div className="font-semibold">دریافت فایل نصب ویندوز در حال انجام است...</div>
          <div className="flex items-center justify-between text-[11px] text-slate-700">
            <span>
              دریافت‌شده:{' '}
              {toPersianDigits(formatBytesCompact(downloadProgress.receivedBytes) || '0')}
              {downloadProgress.totalBytes > 0
                ? ` از ${toPersianDigits(formatBytesCompact(downloadProgress.totalBytes))}`
                : ''}
            </span>
            {downloadProgress.percent !== null && (
              <span className="font-mono-num font-bold">
                {toPersianDigits(`${downloadProgress.percent}%`)}
              </span>
            )}
          </div>
          <div className="w-full h-2 bg-amber-200/70 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-700 transition-all duration-150"
              style={{ width: `${downloadProgress.percent ?? 15}%` }}
            />
          </div>
        </div>
      )}

      {/* Status result card */}
      {updateResult && (
        <div
          className={`p-3.5 rounded-lg border text-xs space-y-3 ${
            updateResult.status === 'update-available'
              ? 'border-amber-300 bg-amber-50/90 text-amber-950'
              : updateResult.status === 'up-to-date'
                ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950'
                : updateResult.status === 'offline'
                  ? 'border-slate-300 bg-slate-100 text-slate-800'
                  : updateResult.status === 'no-exe-asset'
                    ? 'border-amber-300 bg-amber-50/70 text-amber-950'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2 font-semibold leading-relaxed">
            {updateResult.status === 'up-to-date' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : updateResult.status === 'offline' ? (
              <WifiOff className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
            ) : updateResult.status === 'update-available' ? (
              <Download className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            )}
            <span className="flex-1">{updateResult.message}</span>
          </div>

          {/* Release metadata when newer version exists */}
          {(updateResult.status === 'update-available' ||
            updateResult.status === 'no-exe-asset') && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
              <div className="p-2 rounded border border-amber-200/80 bg-white/80">
                <div className="text-[10px] text-slate-500">نسخه جدید</div>
                <div className="font-mono-num font-bold text-slate-900 mt-0.5">
                  {toPersianDigits(updateResult.latestVersion || '')}
                </div>
              </div>
              {publishedDateStr && (
                <div className="p-2 rounded border border-amber-200/80 bg-white/80">
                  <div className="text-[10px] text-slate-500">تاریخ انتشار</div>
                  <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                    {publishedDateStr}
                  </div>
                </div>
              )}
              {updateResult.assetSizeBytes ? (
                <div className="p-2 rounded border border-amber-200/80 bg-white/80">
                  <div className="text-[10px] text-slate-500">حجم فایل نصب</div>
                  <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                    {toPersianDigits(formatBytesCompact(updateResult.assetSizeBytes))}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Release notes (plain text only) */}
          {updateResult.releaseNotes &&
            (updateResult.status === 'update-available' ||
              updateResult.status === 'no-exe-asset') && (
              <div className="p-2.5 rounded border border-amber-200/80 bg-white/85 max-h-32 overflow-y-auto">
                <div className="text-[11px] font-semibold text-slate-700 mb-1">
                  تغییرات نسخه جدید:
                </div>
                <div className="text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                  {updateResult.releaseNotes}
                </div>
              </div>
            )}

          {/* Desktop fail-closed download & verification flow OR Web direct download link */}
          {updateResult.status === 'update-available' && (
            <div className="pt-2 border-t border-amber-200/80 space-y-2.5">
              {desktopMode ? (
                !updateResult.hasSha256Source ? (
                  <div className="p-2.5 rounded-md border border-rose-300 bg-rose-50 text-rose-900 text-[11px] space-y-2">
                    <div className="flex items-start gap-1.5 font-semibold leading-relaxed">
                      <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <span>
                        فایل یا کد اصالت‌سنجی SHA-256 برای این انتشار ثبت نشده است؛ دریافت و اجرای
                        درون‌برنامه‌ای به دلایل امنیتی مسدود شده است.
                      </span>
                    </div>
                    {safeReleaseHref && (
                      <a
                        href={safeReleaseHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        مشاهده صفحه انتشار در گیت‌هاب
                      </a>
                    )}
                  </div>
                ) : (
                  <>
                    {!verifiedDownloadReady && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={downloading}
                          onClick={handleDesktopDownload}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloading
                            ? 'در حال دریافت و بررسی SHA-256...'
                            : downloadResult && !downloadResult.ok
                              ? 'تلاش مجدد برای دریافت'
                              : 'دریافت فایل نصب ویندوز (.exe)'}
                        </button>
                        {safeReleaseHref && (
                          <a
                            href={safeReleaseHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-medium text-teal-800 hover:underline inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            مشاهده صفحه انتشار
                          </a>
                        )}
                      </div>
                    )}

                    {downloading && downloadProgress && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-700">
                          <span>
                            دریافت‌شده:{' '}
                            {toPersianDigits(
                              formatBytesCompact(downloadProgress.receivedBytes) || '0'
                            )}
                            {downloadProgress.totalBytes > 0
                              ? ` از ${toPersianDigits(formatBytesCompact(downloadProgress.totalBytes))}`
                              : ''}
                          </span>
                          {downloadProgress.percent !== null && (
                            <span className="font-mono-num font-bold">
                              {toPersianDigits(`${downloadProgress.percent}%`)}
                            </span>
                          )}
                        </div>
                        <div className="w-full h-2 bg-amber-200/70 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-700 transition-all duration-150"
                            style={{ width: `${downloadProgress.percent ?? 15}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {downloadResult && !downloadResult.ok && (
                      <div className="p-2.5 rounded border border-rose-300 bg-rose-50 text-rose-900 text-[11px] font-medium leading-relaxed">
                        {downloadResult.error}
                      </div>
                    )}

                    {verifiedDownloadReady && downloadResult?.filePath && (
                      <div className="p-3 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-950 space-y-2">
                        <div className="flex items-center gap-1.5 font-semibold text-xs">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          فایل نصب با موفقیت دریافت و با SHA-256 تأیید شد.
                        </div>
                        <div className="text-[11px] text-slate-700 break-all" dir="ltr">
                          {downloadResult.filePath}
                        </div>
                        <div className="text-[11px] flex items-center gap-1.5 text-emerald-800 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                          <span>صحت فایل با کد SHA-256 انتشار رسمی گیت‌هاب تأیید شد.</span>
                        </div>
                        <div className="text-[11px] text-slate-600 leading-relaxed">
                          نکته: پس از باز شدن پنجره نصب ویندوز، نرم‌افزار گانت‌پروژه را ببندید تا
                          ارتقا بدون خطای قفل فایل انجام شود.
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
                      <div className="p-2 rounded border border-rose-300 bg-rose-50 text-rose-900 text-[11px]">
                        {actionError}
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {safeDownloadHref && (
                    <a
                      href={safeDownloadHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      دانلود فایل نصبی ویندوز (.exe)
                    </a>
                  )}
                  {safeReleaseHref && (
                    <a
                      href={safeReleaseHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-medium text-teal-800 hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      مشاهده صفحه انتشار در گیت‌هاب
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Retry / Releases page actions for errors, rate-limit, offline, or missing .exe */}
          {updateResult.status !== 'update-available' &&
            updateResult.status !== 'up-to-date' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/15">
                {updateResult.retryable && (
                  <button
                    type="button"
                    disabled={checkingUpdate || downloading}
                    onClick={handleManualCheckUpdate}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    تلاش مجدد
                  </button>
                )}
                {safeReleaseHref && (
                  <a
                    href={safeReleaseHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-medium text-teal-800 hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    مشاهده صفحه انتشارها در گیت‌هاب
                  </a>
                )}
              </div>
            )}
        </div>
      )}

      {/* User data safety notice & optional 1-click .gan backup */}
      <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          <span>
            هنگام به‌روزرسانی، تمام پروژه‌ها و تنظیمات ذخیره‌شده شما بدون حذف حفظ می‌شوند.
          </span>
        </div>
        {onBackupProject && (
          <button
            type="button"
            onClick={handleBackupClick}
            className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-teal-700" />
            {backupNotice ? 'فایل پشتیبان ذخیره شد' : 'تهیه پشتیبان پروژه (.gan)'}
          </button>
        )}
      </div>

      {/* Auto-check toggle */}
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

      {/* Collapsible advanced repository configuration */}
      <details className="text-[11px] text-slate-500">
        <summary className="cursor-pointer hover:text-slate-800 select-none">
          تنظیمات پیشرفته مخزن انتشار (پیش‌فرض: {DEFAULT_GITHUB_REPO})
        </summary>
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              dir="ltr"
              disabled={downloading}
              value={githubRepo}
              onChange={(e) => {
                setGithubRepo(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const cleaned = setConfiguredGithubRepo(githubRepo);
                  setGithubRepo(cleaned);
                }
              }}
              onBlur={() => {
                const cleaned = setConfiguredGithubRepo(githubRepo);
                setGithubRepo(cleaned);
              }}
              placeholder={DEFAULT_GITHUB_REPO}
              className="flex-1 px-2.5 py-1.5 text-xs font-mono text-slate-800 border border-slate-300 rounded-md focus:outline-none focus:border-teal-600 disabled:opacity-60"
            />
            {githubRepo !== DEFAULT_GITHUB_REPO && (
              <button
                type="button"
                disabled={downloading}
                onClick={() => {
                  const reset = setConfiguredGithubRepo(DEFAULT_GITHUB_REPO);
                  setGithubRepo(reset);
                }}
                className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-60"
              >
                بازگردانی پیش‌فرض
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400">
            مخزن رسمی به‌روزرسانی به‌صورت پیش‌فرض روی {DEFAULT_GITHUB_REPO} تنظیم شده است.
          </p>
        </div>
      </details>
    </div>
  );
};
