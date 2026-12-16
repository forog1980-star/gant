const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const path = require('path');

const ALLOWED_EXACT_HOSTS = new Set([
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
]);

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 30000;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

/**
 * Validates that a download URL uses HTTPS and points strictly to an official
 * GitHub release download host (blocks HTTP, loopback, private IPs, and arbitrary hosts).
 */
function isAllowedDownloadUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();

  if (host === 'github.com') {
    return /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/(download|latest\/download)\/.+/i.test(
      parsed.pathname
    );
  }
  return ALLOWED_EXACT_HOSTS.has(host);
}

/**
 * Sanitizes the installer filename to prevent path traversal and ensure a safe .exe name.
 */
function sanitizeInstallerFileName(rawName) {
  const base = path.basename(typeof rawName === 'string' ? rawName.trim() : '');
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+/, '');
  if (!cleaned || !cleaned.toLowerCase().endsWith('.exe')) {
    return 'GanttProject-AsanSaz-Setup.exe';
  }
  return cleaned.slice(0, 120);
}

/**
 * Resolves the target file path inside baseDir and verifies strict directory confinement.
 */
function resolveConfinedPath(baseDir, fileName) {
  const resolvedBase = path.resolve(baseDir);
  const safeName = sanitizeInstallerFileName(fileName);
  const targetPath = path.resolve(resolvedBase, safeName);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    throw new Error('مسیر ذخیره‌سازی فایل نصب نامعتبر است.');
  }
  return targetPath;
}

/**
 * Computes SHA-256 hex digest of a local file.
 */
function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

/**
 * Streams an HTTPS file download from an allowlisted GitHub URL, verifying
 * redirect targets, Content-Length completeness, non-empty size, and SHA-256.
 */
function downloadAndVerifyInstaller({
  url,
  targetDir,
  fileName,
  expectedSha256,
  onProgress,
  httpsModule = https,
}) {
  return new Promise((resolve) => {
    if (!isAllowedDownloadUrl(url)) {
      resolve({
        ok: false,
        error: 'نشانی فایل دانلود معتبر نیست و فقط دانلود از انتشارهای رسمی گیت‌هاب مجاز است.',
      });
      return;
    }

    let normalizedExpectedSha = null;
    if (typeof expectedSha256 === 'string' && expectedSha256.trim()) {
      const candidate = expectedSha256.trim().toLowerCase();
      if (!SHA256_HEX_RE.test(candidate)) {
        resolve({
          ok: false,
          error: 'مقدار SHA-256 اعلام‌شده برای بررسی فایل نامعتبر است.',
        });
        return;
      }
      normalizedExpectedSha = candidate;
    }

    let finalPath;
    try {
      fs.mkdirSync(targetDir, { recursive: true });
      finalPath = resolveConfinedPath(targetDir, fileName);
    } catch (err) {
      resolve({
        ok: false,
        error: err && err.message ? err.message : 'امکان ایجاد پوشه دانلود وجود ندارد.',
      });
      return;
    }

    const partPath = `${finalPath}.part`;
    let settled = false;

    const cleanupPart = () => {
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {
        // ignore cleanup errors
      }
    };

    const fail = (errorMessage) => {
      if (settled) return;
      settled = true;
      cleanupPart();
      resolve({ ok: false, error: errorMessage });
    };

    const requestUrl = (currentUrl, redirectCount) => {
      if (settled) return;
      if (!isAllowedDownloadUrl(currentUrl)) {
        fail('مسیر هدایت دانلود خارج از سرورهای مجاز گیت‌هاب است و متوقف شد.');
        return;
      }

      const req = httpsModule.get(
        currentUrl,
        {
          headers: {
            'User-Agent': 'GanttProject-AsanSaz-Updater',
            Accept: 'application/octet-stream',
          },
          timeout: REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const status = res.statusCode || 0;

          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            if (redirectCount >= MAX_REDIRECTS) {
              fail('تعداد تغییر مسیرهای دانلود بیش از حد مجاز است.');
              return;
            }
            let nextUrl;
            try {
              nextUrl = new URL(res.headers.location, currentUrl).toString();
            } catch {
              fail('نشانی تغییر مسیر دانلود نامعتبر است.');
              return;
            }
            requestUrl(nextUrl, redirectCount + 1);
            return;
          }

          if (status !== 200) {
            res.resume();
            fail(`دریافت فایل نصب از سرور با کد خطای ${status} متوقف شد.`);
            return;
          }

          const contentLengthHeader = res.headers['content-length'];
          const totalBytes =
            contentLengthHeader && !Number.isNaN(Number(contentLengthHeader))
              ? Number(contentLengthHeader)
              : 0;

          let receivedBytes = 0;
          let lastEmitTime = 0;
          const hash = crypto.createHash('sha256');
          const fileStream = fs.createWriteStream(partPath);

          fileStream.on('error', () => {
            res.destroy();
            fail('خطا در ذخیره فایل نصب روی دیسک. فضای خالی و دسترسی پوشه دانلود را بررسی کنید.');
          });

          res.on('data', (chunk) => {
            receivedBytes += chunk.length;
            hash.update(chunk);
            if (typeof onProgress === 'function') {
              const now = Date.now();
              if (now - lastEmitTime >= 120 || (totalBytes > 0 && receivedBytes >= totalBytes)) {
                lastEmitTime = now;
                const percent =
                  totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null;
                onProgress({ receivedBytes, totalBytes, percent });
              }
            }
          });

          res.on('error', () => {
            fileStream.destroy();
            fail('اتصال اینترنت هنگام دریافت فایل نصب قطع شد. لطفاً دوباره تلاش کنید.');
          });

          res.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close(() => {
              if (settled) return;

              if (receivedBytes <= 0) {
                fail('فایل دریافت‌شده خالی است و قابل نصب نیست.');
                return;
              }

              if (totalBytes > 0 && receivedBytes !== totalBytes) {
                fail('دانلود فایل نصب ناقص انجام شد. لطفاً دوباره تلاش کنید.');
                return;
              }

              const computedSha256 = hash.digest('hex').toLowerCase();

              if (normalizedExpectedSha && computedSha256 !== normalizedExpectedSha) {
                fail(
                  'بررسی صحت فایل (SHA-256) ناموفق بود. فایل دریافت‌شده با نسخه منتشرشده مطابقت ندارد و حذف شد.'
                );
                return;
              }

              try {
                if (fs.existsSync(finalPath)) {
                  fs.unlinkSync(finalPath);
                }
                fs.renameSync(partPath, finalPath);
              } catch {
                fail('امکان نهایی‌سازی فایل نصب در پوشه دانلود وجود نداشت. ممکن است فایل باز باشد.');
                return;
              }

              if (typeof onProgress === 'function') {
                onProgress({
                  receivedBytes,
                  totalBytes: totalBytes || receivedBytes,
                  percent: 100,
                });
              }

              settled = true;
              resolve({
                ok: true,
                filePath: finalPath,
                fileName: path.basename(finalPath),
                sizeBytes: receivedBytes,
                sha256: computedSha256,
                sha256Verified: Boolean(normalizedExpectedSha),
              });
            });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy();
        fail('زمان انتظار برای دریافت فایل نصب به پایان رسید. لطفاً دوباره تلاش کنید.');
      });

      req.on('error', () => {
        fail('امکان برقراری ارتباط برای دانلود فایل نصب وجود ندارد.');
      });
    };

    requestUrl(url, 0);
  });
}

/**
 * Registers strictly scoped IPC handlers for user-controlled update download and execution.
 * Never auto-runs any installer; only opens a file downloaded and verified in this session.
 */
function registerUpdaterIpc({ app, ipcMain, shell }) {
  const verifiedInstallerPaths = new Set();
  let downloadInProgress = false;

  ipcMain.handle('updater:download', async (event, payload) => {
    if (downloadInProgress) {
      return {
        ok: false,
        error: 'یک فرآیند دریافت به‌روزرسانی هم‌اکنون در حال اجرا است.',
      };
    }

    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'درخواست دریافت به‌روزرسانی نامعتبر است.' };
    }

    downloadInProgress = true;
    try {
      let targetDir;
      try {
        targetDir = app.getPath('downloads');
      } catch {
        targetDir = path.join(app.getPath('userData'), 'updates');
      }

      const result = await downloadAndVerifyInstaller({
        url: payload.url,
        targetDir,
        fileName: payload.fileName,
        expectedSha256: payload.expectedSha256,
        onProgress: (progress) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('updater:download-progress', progress);
          }
        },
      });

      if (result.ok && result.filePath) {
        verifiedInstallerPaths.add(result.filePath);
      }
      return result;
    } finally {
      downloadInProgress = false;
    }
  });

  ipcMain.handle('updater:open-installer', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !verifiedInstallerPaths.has(filePath)) {
      return {
        ok: false,
        error: 'فایل نصب انتخاب‌شده در این نشست دریافت و تأیید نشده است.',
      };
    }
    if (!fs.existsSync(filePath)) {
      verifiedInstallerPaths.delete(filePath);
      return {
        ok: false,
        error: 'فایل نصب در مسیر ذخیره‌شده یافت نشد. لطفاً دوباره دریافت کنید.',
      };
    }

    const openError = await shell.openPath(filePath);
    if (openError) {
      return {
        ok: false,
        error: `اجرای فایل نصب با خطا مواجه شد: ${openError}`,
      };
    }
    return { ok: true };
  });

  ipcMain.handle('updater:show-in-folder', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !verifiedInstallerPaths.has(filePath)) {
      return {
        ok: false,
        error: 'فایل نصب انتخاب‌شده در این نشست دریافت و تأیید نشده است.',
      };
    }
    if (!fs.existsSync(filePath)) {
      verifiedInstallerPaths.delete(filePath);
      return {
        ok: false,
        error: 'فایل نصب در مسیر ذخیره‌شده یافت نشد.',
      };
    }
    shell.showItemInFolder(filePath);
    return { ok: true };
  });
}

module.exports = {
  isAllowedDownloadUrl,
  sanitizeInstallerFileName,
  resolveConfinedPath,
  computeFileSha256,
  downloadAndVerifyInstaller,
  registerUpdaterIpc,
};
