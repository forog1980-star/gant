export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) || '3.4.0';

const DEFAULT_GITHUB_REPO = ((import.meta.env.VITE_GITHUB_REPO as string | undefined) || '').trim();
const REPO_STORAGE_KEY = 'ganttproject_asansaz_github_repo';
const AUTO_CHECK_STORAGE_KEY = 'ganttproject_asansaz_auto_update';
const LAST_CHECK_STORAGE_KEY = 'ganttproject_asansaz_last_update_check';

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'offline' | 'unconfigured' | 'error';
  currentVersion: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  message: string;
}

export function getConfiguredGithubRepo(): string {
  try {
    const saved = localStorage.getItem(REPO_STORAGE_KEY);
    if (saved && saved.trim()) return normalizeRepoSlug(saved);
  } catch {
    // ignore storage errors
  }
  return normalizeRepoSlug(DEFAULT_GITHUB_REPO);
}

export function setConfiguredGithubRepo(repoInput: string): string {
  const clean = normalizeRepoSlug(repoInput);
  try {
    if (clean) {
      localStorage.setItem(REPO_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(REPO_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getAutoUpdateEnabled(): boolean {
  try {
    const saved = localStorage.getItem(AUTO_CHECK_STORAGE_KEY);
    if (saved === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_CHECK_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getLastUpdateCheckTime(): string | null {
  try {
    return localStorage.getItem(LAST_CHECK_STORAGE_KEY);
  } catch {
    return null;
  }
}

function recordLastCheckTime(): void {
  try {
    localStorage.setItem(LAST_CHECK_STORAGE_KEY, new Date().toISOString());
  } catch {
    // ignore
  }
}

export function normalizeRepoSlug(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/github\.com\/([^/\s]+\/[^/\s#?]+)/i);
  const raw = match ? match[1] : trimmed;
  return raw.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
}

/**
 * Compares two semantic version strings (e.g. "3.5.0" vs "3.4.0").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GithubReleaseAsset[];
}

export async function checkForAppUpdates(repoOverride?: string): Promise<UpdateCheckResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      currentVersion: APP_VERSION,
      message: 'اتصال به اینترنت برقرار نیست. لطفاً پس از اتصال به اینترنت دوباره بررسی کنید.',
    };
  }

  const repo = normalizeRepoSlug(repoOverride ?? getConfiguredGithubRepo());
  if (!repo || !repo.includes('/')) {
    return {
      status: 'unconfigured',
      currentVersion: APP_VERSION,
      message:
        'نشانی مخزن گیت‌هاب برای دریافت به‌روزرسانی تنظیم نشده است. می‌توانید نام مخزن (مانند username/repo) را در پایین وارد و ذخیره کنید.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 404) {
      recordLastCheckTime();
      return {
        status: 'up-to-date',
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        releaseUrl: `https://github.com/${repo}/releases`,
        message: 'هنوز نسخه جدیدتری در انتشارهای گیت‌هاب ثبت نشده است.',
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        currentVersion: APP_VERSION,
        message: 'امکان ارتباط با سرور به‌روزرسانی در این لحظه وجود ندارد. لطفاً کمی بعد تلاش کنید.',
      };
    }

    const data = (await response.json()) as GithubReleasePayload;
    recordLastCheckTime();

    const rawTag = (data.tag_name || '').trim();
    const latestVersion = rawTag.replace(/^v/i, '') || APP_VERSION;
    const exeAsset = data.assets?.find((a) =>
      (a.name || '').toLowerCase().endsWith('.exe')
    );
    const downloadUrl =
      exeAsset?.browser_download_url ||
      `https://github.com/${repo}/releases/latest/download/GanttProject-AsanSaz-Setup.exe`;
    const releaseUrl = data.html_url || `https://github.com/${repo}/releases/latest`;

    if (compareSemver(latestVersion, APP_VERSION) > 0) {
      return {
        status: 'update-available',
        currentVersion: APP_VERSION,
        latestVersion,
        downloadUrl,
        releaseUrl,
        releaseNotes: (data.body || '').trim(),
        publishedAt: data.published_at,
        message: 'نسخه جدید گانت‌پروژه آماده دریافت است. مایل به به‌روزرسانی هستید؟',
      };
    }

    return {
      status: 'up-to-date',
      currentVersion: APP_VERSION,
      latestVersion,
      downloadUrl,
      releaseUrl,
      message: 'نرم‌افزار گانت‌پروژه شما به آخرین نسخه موجود به‌روز است.',
    };
  } catch {
    return {
      status: 'error',
      currentVersion: APP_VERSION,
      message: 'خطا در بررسی نسخه جدید. لطفاً اتصال اینترنت خود را بررسی کرده و دوباره تلاش کنید.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
