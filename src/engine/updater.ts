import type {
  DesktopActionResult,
  DesktopDownloadPayload,
  DesktopDownloadProgress,
  DesktopDownloadResult,
  DesktopDownloadState,
} from '../types/desktop';

const envMeta =
  typeof import.meta !== 'undefined' &&
  (import.meta as { env?: Record<string, string | undefined> }).env
    ? (import.meta as { env: Record<string, string | undefined> }).env
    : {};

export const DEFAULT_GITHUB_REPO = (
  envMeta.VITE_GITHUB_REPO || 'forog1980-star/gant'
).trim();

export const APP_VERSION = (envMeta.VITE_APP_VERSION || '3.4.0').trim();

export const STABLE_DIRECT_DOWNLOAD_URL = `https://github.com/${DEFAULT_GITHUB_REPO}/releases/latest/download/GanttProject-AsanSaz-Setup.exe`;

const REPO_STORAGE_KEY = 'ganttproject_asansaz_github_repo';
const AUTO_CHECK_STORAGE_KEY = 'ganttproject_asansaz_auto_update';
const LAST_CHECK_STORAGE_KEY = 'ganttproject_asansaz_last_update_check';

const SEMVER_CORE_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const LABELED_SHA256_RE = /(?:^|[\s*-])sha-?256\s*[:=]\s*`?([a-f0-9]{64})`?(?:\b|$)/im;
const CHECKSUM_FILE_RE = /^([a-f0-9]{64})(?:\s+\*?[^\r\n]+)?$/i;

export type UpdateStatus =
  | 'update-available'
  | 'up-to-date'
  | 'no-exe-asset'
  | 'offline'
  | 'rate-limited'
  | 'unconfigured'
  | 'error';

export interface UpdateCheckResult {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  downloadUrl?: string;
  fileName?: string;
  assetSizeBytes?: number;
  sha256AssetUrl?: string;
  expectedSha256?: string;
  hasSha256Source?: boolean;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  message: string;
  retryable?: boolean;
}

export interface CheckUpdateOptions {
  repoOverride?: string;
  currentVersion?: string;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  timeoutMs?: number;
}

interface GithubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GithubReleaseAsset[];
}

// Concurrency guard keyed by repo + version so simultaneous manual/auto checks deduplicate cleanly
const inFlightChecks = new Map<string, Promise<UpdateCheckResult>>();

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.desktopEnv?.isDesktop);
}

export function isDesktopUpdaterAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.desktopEnv?.isDesktop) &&
    Boolean(window.desktopEnv?.updater?.downloadInstaller)
  );
}

export function isSafeHttpsUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeRepoSlug(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/github\.com\/([^/\s]+\/[^/\s#?]+)/i);
  const raw = match ? match[1] : trimmed;
  const cleaned = raw.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export function getConfiguredGithubRepo(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(REPO_STORAGE_KEY);
      if (saved && saved.trim()) {
        const normalized = normalizeRepoSlug(saved);
        if (normalized) return normalized;
      }
    }
  } catch {
    // ignore storage errors
  }
  return normalizeRepoSlug(DEFAULT_GITHUB_REPO);
}

export function setConfiguredGithubRepo(repoInput: string): string {
  const clean = normalizeRepoSlug(repoInput);
  try {
    if (typeof localStorage !== 'undefined') {
      if (clean && clean !== normalizeRepoSlug(DEFAULT_GITHUB_REPO)) {
        localStorage.setItem(REPO_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(REPO_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  return clean || normalizeRepoSlug(DEFAULT_GITHUB_REPO);
}

export function getAutoUpdateEnabled(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(AUTO_CHECK_STORAGE_KEY);
      if (saved === 'false') return false;
    }
  } catch {
    // ignore
  }
  return true;
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTO_CHECK_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // ignore
  }
}

export function getLastUpdateCheckTime(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(LAST_CHECK_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return null;
}

function recordLastCheckTime(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_CHECK_STORAGE_KEY, new Date().toISOString());
    }
  } catch {
    // ignore
  }
}

export function isValidSemver(version: string): boolean {
  return SEMVER_CORE_RE.test((version || '').trim());
}

export function normalizeSemver(version: string): string {
  const m = (version || '').trim().match(SEMVER_CORE_RE);
  if (!m) return '';
  return `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}`;
}

/**
 * Compares two semantic version strings (e.g. "3.5.0" vs "3.4.0").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) => {
    const m = (v || '').trim().match(SEMVER_CORE_RE);
    if (!m) return [0, 0, 0];
    return [parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0, parseInt(m[3], 10) || 0];
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/**
 * Strictly extracts an explicitly labeled SHA-256 hash from release notes.
 * Never matches unlabeled random 64-character hex strings in prose.
 */
export function extractLabeledSha256FromReleaseBody(body?: string): string | undefined {
  if (!body || typeof body !== 'string') return undefined;
  const match = body.match(LABELED_SHA256_RE);
  return match ? match[1].toLowerCase() : undefined;
}

/**
 * Strictly parses a standalone .sha256 checksum file ("<64-hex>  filename.exe" or "<64-hex>").
 */
export function extractSha256FromChecksumFile(text?: string): string | undefined {
  if (!text || typeof text !== 'string') return undefined;
  const match = text.trim().match(CHECKSUM_FILE_RE);
  return match ? match[1].toLowerCase() : undefined;
}

function selectWindowsExeAsset(assets?: GithubReleaseAsset[]): GithubReleaseAsset | undefined {
  if (!Array.isArray(assets) || assets.length === 0) return undefined;
  const exeAssets = assets.filter(
    (a) =>
      typeof a.name === 'string' &&
      a.name.toLowerCase().endsWith('.exe') &&
      isSafeHttpsUrl(a.browser_download_url)
  );
  if (exeAssets.length === 0) return undefined;
  return (
    exeAssets.find((a) => (a.name || '').toLowerCase() === 'ganttproject-asansaz-setup.exe') ||
    exeAssets.find((a) => (a.name || '').toLowerCase().includes('setup')) ||
    exeAssets[0]
  );
}

function selectSha256Asset(
  assets: GithubReleaseAsset[] | undefined,
  exeName: string
): GithubReleaseAsset | undefined {
  if (!Array.isArray(assets) || assets.length === 0) return undefined;
  const lowerExe = exeName.toLowerCase();
  const candidates = assets.filter(
    (a) =>
      typeof a.name === 'string' &&
      (a.name.toLowerCase().endsWith('.sha256') || a.name.toLowerCase().includes('sha256')) &&
      isSafeHttpsUrl(a.browser_download_url)
  );
  return (
    candidates.find((a) => (a.name || '').toLowerCase() === `${lowerExe}.sha256`) || candidates[0]
  );
}

async function performUpdateCheck(options: CheckUpdateOptions): Promise<UpdateCheckResult> {
  const currentVersion = normalizeSemver(options.currentVersion || APP_VERSION) || APP_VERSION;
  const onlineFn =
    options.isOnline ??
    (() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));

  if (!onlineFn()) {
    return {
      status: 'offline',
      currentVersion,
      message: 'اتصال به اینترنت برقرار نیست. لطفاً پس از اتصال به اینترنت دوباره بررسی کنید.',
      retryable: true,
    };
  }

  const repo = normalizeRepoSlug(options.repoOverride ?? getConfiguredGithubRepo());
  if (!repo) {
    return {
      status: 'unconfigured',
      currentVersion,
      message:
        'نشانی مخزن گیت‌هاب معتبر نیست. نام مخزن را به شکل owner/repo (مانند forog1980-star/gant) وارد کنید.',
      retryable: false,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);

  try {
    const response = await fetchImpl(
      `https://api.github.com/repos/${repo}/releases?per_page=10`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
        cache: 'no-store',
        signal: controller.signal,
      }
    );

    if (response.status === 403 || response.status === 429) {
      return {
        status: 'rate-limited',
        currentVersion,
        releaseUrl: `https://github.com/${repo}/releases`,
        message:
          'محدودیت موقت درخواست به سرور گیت‌هاب (Rate Limit) فعال شده است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
        retryable: true,
      };
    }

    if (response.status === 404) {
      recordLastCheckTime();
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion: currentVersion,
        releaseUrl: `https://github.com/${repo}/releases`,
        message: 'هنوز انتشار رسمی جدیدتری در مخزن گیت‌هاب ثبت نشده است.',
        retryable: false,
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        currentVersion,
        releaseUrl: `https://github.com/${repo}/releases`,
        message: `امکان دریافت اطلاعات به‌روزرسانی از سرور گیت‌هاب وجود ندارد (کد خطا: ${response.status}). لطفاً کمی بعد دوباره تلاش کنید.`,
        retryable: true,
      };
    }

    const rawList = (await response.json()) as unknown;
    const releases: GithubReleasePayload[] = Array.isArray(rawList)
      ? (rawList as GithubReleasePayload[])
      : [];

    recordLastCheckTime();

    // Strictly exclude Draft and Prerelease releases, and require valid SemVer tag
    const publishedStable = releases
      .filter((r) => !r.draft && !r.prerelease && isValidSemver(r.tag_name || ''))
      .map((r) => ({
        release: r,
        version: normalizeSemver(r.tag_name || ''),
      }))
      .sort((a, b) => compareSemver(b.version, a.version));

    if (publishedStable.length === 0) {
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion: currentVersion,
        releaseUrl: `https://github.com/${repo}/releases`,
        message: 'نرم‌افزار گانت‌پروژه شما به آخرین نسخه رسمی موجود به‌روز است.',
        retryable: false,
      };
    }

    const best = publishedStable[0];
    const releaseUrl = isSafeHttpsUrl(best.release.html_url)
      ? best.release.html_url
      : `https://github.com/${repo}/releases`;

    // Compare SemVer strictly: older versions (e.g. v1.0.0 vs 3.4.0) are NEVER treated as newer
    if (compareSemver(best.version, currentVersion) <= 0) {
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion: best.version,
        publishedAt: best.release.published_at,
        releaseUrl,
        message: 'نرم‌افزار گانت‌پروژه شما به آخرین نسخه موجود به‌روز است.',
        retryable: false,
      };
    }

    // Newer stable release exists: verify real Windows .exe installer asset is attached
    const exeAsset = selectWindowsExeAsset(best.release.assets);
    if (!exeAsset || !exeAsset.browser_download_url) {
      return {
        status: 'no-exe-asset',
        currentVersion,
        latestVersion: best.version,
        publishedAt: best.release.published_at,
        releaseNotes: (best.release.body || '').trim(),
        releaseUrl,
        message:
          'نسخه جدید در گیت‌هاب ثبت شده است، اما فایل نصبی ویندوز (.exe) هنوز در این انتشار پیوست نشده است.',
        retryable: true,
      };
    }

    const exeFileName = exeAsset.name || 'GanttProject-AsanSaz-Setup.exe';
    const shaAsset = selectSha256Asset(best.release.assets, exeFileName);
    const sha256AssetUrl = shaAsset?.browser_download_url;
    const expectedSha256 = extractLabeledSha256FromReleaseBody(best.release.body);

    return {
      status: 'update-available',
      currentVersion,
      latestVersion: best.version,
      downloadUrl: exeAsset.browser_download_url,
      fileName: exeFileName,
      assetSizeBytes: typeof exeAsset.size === 'number' ? exeAsset.size : undefined,
      sha256AssetUrl,
      expectedSha256,
      hasSha256Source: Boolean(sha256AssetUrl || expectedSha256),
      releaseUrl,
      releaseNotes: (best.release.body || '').trim(),
      publishedAt: best.release.published_at,
      message: 'نسخه جدید گانت‌پروژه آماده دریافت است. مایل به به‌روزرسانی هستید؟',
      retryable: false,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'error',
      currentVersion,
      releaseUrl: `https://github.com/${repo}/releases`,
      message: isTimeout
        ? 'زمان پاسخ‌گویی سرور به‌روزرسانی به پایان رسید. لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.'
        : 'خطا در برقراری ارتباط با سرور به‌روزرسانی. لطفاً اتصال اینترنت خود را بررسی کرده و دوباره تلاش کنید.',
      retryable: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Checks GitHub Releases for a newer stable Windows release.
 * Deduplicates concurrent calls for the same repo/version to prevent duplicate requests.
 */
export function checkForAppUpdates(
  repoOrOptions?: string | CheckUpdateOptions
): Promise<UpdateCheckResult> {
  const options: CheckUpdateOptions =
    typeof repoOrOptions === 'string'
      ? { repoOverride: repoOrOptions }
      : repoOrOptions || {};

  const effectiveRepo = normalizeRepoSlug(options.repoOverride ?? getConfiguredGithubRepo());
  const effectiveVersion = normalizeSemver(options.currentVersion || APP_VERSION) || APP_VERSION;
  const dedupeKey = `${effectiveRepo}::${effectiveVersion}`;

  const existing = inFlightChecks.get(dedupeKey);
  if (existing) {
    return existing;
  }

  const promise = performUpdateCheck(options).finally(() => {
    inFlightChecks.delete(dedupeKey);
  });

  inFlightChecks.set(dedupeKey, promise);
  return promise;
}

export async function getDesktopDownloadState(): Promise<DesktopDownloadState | null> {
  const bridge = typeof window !== 'undefined' ? window.desktopEnv?.updater : undefined;
  if (!bridge?.getDownloadState) return null;
  try {
    return await bridge.getDownloadState();
  } catch {
    return null;
  }
}

export function subscribeDesktopDownloadState(
  listener: (state: DesktopDownloadState) => void
): () => void {
  const bridge = typeof window !== 'undefined' ? window.desktopEnv?.updater : undefined;
  if (!bridge?.onDownloadState) return () => {};
  return bridge.onDownloadState(listener);
}

export async function downloadUpdateInDesktop(
  payload: DesktopDownloadPayload,
  onProgress?: (progress: DesktopDownloadProgress) => void
): Promise<DesktopDownloadResult> {
  const bridge = typeof window !== 'undefined' ? window.desktopEnv?.updater : undefined;
  if (!bridge) {
    return {
      ok: false,
      sha256Verified: false,
      error: 'دانلود مستقیم درون‌برنامه‌ای فقط در نسخه نصبی دسکتاپ ویندوز در دسترس است.',
    };
  }

  // Client-side Fail-Closed guard mirroring Main Process policy
  if (!payload.sha256AssetUrl && !payload.expectedSha256) {
    return {
      ok: false,
      sha256Verified: false,
      error:
        'فایل یا کد اصالت‌سنجی SHA-256 برای این انتشار ثبت نشده است؛ دریافت درون‌برنامه‌ای به دلایل امنیتی مسدود شد.',
    };
  }

  const unsubscribe = onProgress ? bridge.onDownloadProgress(onProgress) : () => {};
  try {
    return await bridge.downloadInstaller(payload);
  } catch {
    return {
      ok: false,
      sha256Verified: false,
      error: 'خطا در ارتباط با بخش دانلود دسکتاپ. لطفاً دوباره تلاش کنید.',
    };
  } finally {
    unsubscribe();
  }
}

export async function openDownloadedInstaller(filePath: string): Promise<DesktopActionResult> {
  const bridge = typeof window !== 'undefined' ? window.desktopEnv?.updater : undefined;
  if (!bridge) {
    return { ok: false, error: 'اجرای مستقیم فایل نصب فقط در نسخه دسکتاپ امکان‌پذیر است.' };
  }
  return bridge.openInstaller(filePath);
}

export async function showDownloadedInstallerInFolder(
  filePath: string
): Promise<DesktopActionResult> {
  const bridge = typeof window !== 'undefined' ? window.desktopEnv?.updater : undefined;
  if (!bridge) {
    return { ok: false, error: 'نمایش پوشه فایل فقط در نسخه دسکتاپ امکان‌پذیر است.' };
  }
  return bridge.showInstallerInFolder(filePath);
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} مگابایت`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} کیلوبایت`;
}
