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
const SHA_FETCH_TIMEOUT_MS = 15000;
const MAX_SHA_FILE_BYTES = 4096;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const VERSION_SAFE_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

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
 * Produces a versioned local filename (e.g. GanttProject-AsanSaz-Setup-3.5.0.exe)
 * to avoid Windows file-lock collisions with previously downloaded installers.
 */
function buildVersionedInstallerFileName(rawName, version) {
  const safeBase = sanitizeInstallerFileName(rawName);
  const cleanVersion =
    typeof version === 'string' ? version.trim().replace(/^v/i, '') : '';
  if (!cleanVersion || !VERSION_SAFE_RE.test(cleanVersion)) {
    return safeBase;
  }
  const stem = safeBase.slice(0, -4); // strip ".exe"
  if (stem.includes(cleanVersion)) {
    return safeBase;
  }
  return `${stem}-${cleanVersion}.exe`.slice(0, 140);
}

/**
 * Resolves the target file path inside baseDir and verifies strict directory confinement.
 */
function resolveConfinedPath(baseDir, fileName, version) {
  const resolvedBase = path.resolve(baseDir);
  const safeName = buildVersionedInstallerFileName(fileName, version);
  const targetPath = path.resolve(resolvedBase, safeName);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    throw new Error('مسیر ذخیره‌سازی فایل نصب نامعتبر است.');
  }
  return targetPath;
}

/**
 * Parses a standard .sha256 checksum file ("<64-hex>  filename.exe" or "<64-hex>").
 */
function parseSha256ChecksumFile(rawText) {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const match = trimmed.match(/^([a-f0-9]{64})(?:\s+\*?[^\r\n]+)?$/i);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Fetches a .sha256 checksum asset directly from Electron Main Process (immune to
 * browser CORS), enforcing the exact same HTTPS GitHub host allowlist on all redirects.
 */
function fetchSha256FromUrl(url, httpsModule = https) {
  return new Promise((resolve) => {
    if (!isAllowedDownloadUrl(url)) {
      resolve({
        ok: false,
        error: 'نشانی فایل اصالت‌سنجی SHA-256 خارج از دامنه‌های رسمی گیت‌هاب است.',
      });
      return;
    }

    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const requestUrl = (currentUrl, redirectCount) => {
      if (settled) return;
      if (!isAllowedDownloadUrl(currentUrl)) {
        done({
          ok: false,
          error: 'مسیر هدایت فایل SHA-256 خارج از سرورهای مجاز گیت‌هاب است.',
        });
        return;
      }

      const req = httpsModule.get(
        currentUrl,
        {
          headers: {
            'User-Agent': 'GanttProject-AsanSaz-Updater',
            Accept: 'text/plain, application/octet-stream',
          },
          timeout: SHA_FETCH_TIMEOUT_MS,
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            if (redirectCount >= MAX_REDIRECTS) {
              done({
                ok: false,
                error: 'تعداد تغییر مسیرهای فایل SHA-256 بیش از حد مجاز است.',
              });
              return;
            }
            let nextUrl;
            try {
              nextUrl = new URL(res.headers.location, currentUrl).toString();
            } catch {
              done({ ok: false, error: 'نشانی تغییر مسیر فایل SHA-256 نامعتبر است.' });
              return;
            }
            requestUrl(nextUrl, redirectCount + 1);
            return;
          }

          if (status !== 200) {
            res.resume();
            done({
              ok: false,
              error: `دریافت فایل اصالت‌سنجی SHA-256 با کد خطای ${status} ناموفق بود.`,
            });
            return;
          }

          let total = 0;
          const chunks = [];
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total > MAX_SHA_FILE_BYTES) {
              res.destroy();
              done({
                ok: false,
                error: 'حجم فایل SHA-256 غیرعادی است و رد شد.',
              });
              return;
            }
            chunks.push(chunk);
          });

          res.on('error', () => {
            done({
              ok: false,
              error: 'خطا در دریافت فایل اصالت‌سنجی SHA-256 از سرور.',
            });
          });

          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            const parsed = parseSha256ChecksumFile(text);
            if (!parsed) {
              done({
                ok: false,
                error: 'قالب فایل اصالت‌سنجی SHA-256 نامعتبر است.',
              });
              return;
            }
            done({ ok: true, sha256: parsed });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy();
        done({
          ok: false,
          error: 'زمان انتظار برای دریافت فایل SHA-256 به پایان رسید.',
        });
      });

      req.on('error', () => {
        done({
          ok: false,
          error: 'امکان ارتباط با سرور برای دریافت فایل SHA-256 وجود ندارد.',
        });
      });
    };

    requestUrl(url, 0);
  });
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
 * Streams an HTTPS file download from an allowlisted GitHub URL with strict
 * FAIL-CLOSED SHA-256 verification: missing checksum, checksum fetch error,
 * checksum conflict, or hash mismatch aborts the update and deletes temp files.
 */
async function downloadAndVerifyInstaller({
  url,
  targetDir,
  fileName,
  version,
  sha256AssetUrl,
  expectedSha256,
  onProgress,
  httpsModule = https,
}) {
  if (!isAllowedDownloadUrl(url)) {
    return {
      ok: false,
      sha256Verified: false,
      error: 'نشانی فایل دانلود معتبر نیست و فقط دانلود از انتشارهای رسمی گیت‌هاب مجاز است.',
    };
  }

  let bodySha = null;
  if (typeof expectedSha256 === 'string' && expectedSha256.trim()) {
    const candidate = expectedSha256.trim().toLowerCase();
    if (!SHA256_HEX_RE.test(candidate)) {
      return {
        ok: false,
        sha256Verified: false,
        error: 'مقدار SHA-256 اعلام‌شده در انتشار نامعتبر است؛ عملیات متوقف شد.',
      };
    }
    bodySha = candidate;
  }

  // FAIL-CLOSED: resolve authoritative SHA-256 before writing/accepting installer
  let authoritativeSha = null;
  if (typeof sha256AssetUrl === 'string' && sha256AssetUrl.trim()) {
    const shaFetch = await fetchSha256FromUrl(sha256AssetUrl.trim(), httpsModule);
    if (!shaFetch.ok || !shaFetch.sha256) {
      return {
        ok: false,
        sha256Verified: false,
        error:
          shaFetch.error ||
          'دریافت فایل اصالت‌سنجی SHA-256 ناموفق بود؛ به دلایل امنیتی نصب‌کننده دریافت نشد.',
      };
    }
    if (bodySha && bodySha !== shaFetch.sha256) {
      return {
        ok: false,
        sha256Verified: false,
        error:
          'کد SHA-256 فایل انتشار با متن توضیحات انتشار تطابق ندارد؛ به دلایل امنیتی عملیات متوقف شد.',
      };
    }
    authoritativeSha = shaFetch.sha256;
  } else if (bodySha) {
    authoritativeSha = bodySha;
  } else {
    return {
      ok: false,
      sha256Verified: false,
      error:
        'فایل یا کد اصالت‌سنجی SHA-256 در این انتشار وجود ندارد؛ به دلایل امنیتی، دریافت و اجرای درون‌برنامه‌ای متوقف شد.',
    };
  }

  let finalPath;
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    finalPath = resolveConfinedPath(targetDir, fileName, version);
  } catch (err) {
    return {
      ok: false,
      sha256Verified: false,
      error: err && err.message ? err.message : 'امکان ایجاد پوشه دانلود وجود ندارد.',
    };
  }

  return new Promise((resolve) => {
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
      resolve({ ok: false, sha256Verified: false, error: errorMessage });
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

              if (computedSha256 !== authoritativeSha) {
                fail(
                  'بررسی اصالت فایل (SHA-256) ناموفق بود. فایل دریافت‌شده با نسخه منتشرشده مطابقت ندارد و حذف شد.'
                );
                return;
              }

              try {
                if (fs.existsSync(finalPath)) {
                  fs.unlinkSync(finalPath);
                }
                fs.renameSync(partPath, finalPath);
              } catch {
                fail(
                  'امکان نهایی‌سازی فایل نصب در پوشه دانلود وجود نداشت. ممکن است فایل نصب از قبل باز باشد.'
                );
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
                sha256Verified: true,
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
 * Never auto-runs any installer; only opens a SHA-256-verified file downloaded in this session.
 */
function registerUpdaterIpc({ app, ipcMain, shell }) {
  const verifiedInstallerPaths = new Set();
  const state = {
    inProgress: false,
    version: null,
    progress: null,
    lastResult: null,
  };

  const broadcastState = (sender) => {
    const snapshot = { ...state };
    try {
      const { BrowserWindow } = require('electron');
      if (BrowserWindow && typeof BrowserWindow.getAllWindows === 'function') {
        for (const win of BrowserWindow.getAllWindows()) {
          if (!win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
            win.webContents.send('updater:download-state', snapshot);
          }
        }
        return;
      }
    } catch {
      // Fallback for unit-test environments without Electron BrowserWindow
    }
    if (sender && typeof sender.isDestroyed === 'function' && !sender.isDestroyed()) {
      sender.send('updater:download-state', snapshot);
    }
  };

  ipcMain.handle('updater:get-state', async () => {
    return { ...state };
  });

  ipcMain.handle('updater:download', async (event, payload) => {
    if (state.inProgress) {
      return {
        ok: false,
        sha256Verified: false,
        error: 'یک فرآیند دریافت به‌روزرسانی هم‌اکنون در حال اجرا است.',
      };
    }

    if (!payload || typeof payload !== 'object') {
      return {
        ok: false,
        sha256Verified: false,
        error: 'درخواست دریافت به‌روزرسانی نامعتبر است.',
      };
    }

    state.inProgress = true;
    state.version = typeof payload.version === 'string' ? payload.version.trim() : null;
    state.progress = { receivedBytes: 0, totalBytes: 0, percent: 0 };
    state.lastResult = null;
    broadcastState(event.sender);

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
        version: payload.version,
        sha256AssetUrl: payload.sha256AssetUrl,
        expectedSha256: payload.expectedSha256,
        onProgress: (progress) => {
          state.progress = progress;
          if (event.sender && !event.sender.isDestroyed()) {
            event.sender.send('updater:download-progress', progress);
          }
          broadcastState(event.sender);
        },
      });

      if (result.ok && result.sha256Verified === true && result.filePath) {
        verifiedInstallerPaths.add(result.filePath);
      }
      state.lastResult = result;
      return result;
    } finally {
      state.inProgress = false;
      broadcastState(event.sender);
    }
  });

  ipcMain.handle('updater:open-installer', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !verifiedInstallerPaths.has(filePath)) {
      return {
        ok: false,
        error: 'فایل نصب انتخاب‌شده در این نشست دریافت و با SHA-256 تأیید نشده است.',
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
        error: 'فایل نصب انتخاب‌شده در این نشست دریافت و با SHA-256 تأیید نشده است.',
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
  buildVersionedInstallerFileName,
  resolveConfinedPath,
  parseSha256ChecksumFile,
  fetchSha256FromUrl,
  computeFileSha256,
  downloadAndVerifyInstaller,
  registerUpdaterIpc,
};
