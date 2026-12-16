export interface DesktopDownloadProgress {
  receivedBytes: number;
  totalBytes: number;
  percent: number | null;
}

export interface DesktopDownloadPayload {
  url: string;
  fileName?: string;
  expectedSha256?: string;
}

export interface DesktopDownloadResult {
  ok: boolean;
  filePath?: string;
  fileName?: string;
  sizeBytes?: number;
  sha256?: string;
  sha256Verified?: boolean;
  error?: string;
}

export interface DesktopActionResult {
  ok: boolean;
  error?: string;
}

export interface DesktopUpdaterBridge {
  downloadInstaller: (payload: DesktopDownloadPayload) => Promise<DesktopDownloadResult>;
  openInstaller: (filePath: string) => Promise<DesktopActionResult>;
  showInstallerInFolder: (filePath: string) => Promise<DesktopActionResult>;
  onDownloadProgress: (listener: (progress: DesktopDownloadProgress) => void) => () => void;
}

export interface DesktopEnv {
  isDesktop: boolean;
  platform: string;
  updater?: DesktopUpdaterBridge;
}

declare global {
  interface Window {
    desktopEnv?: DesktopEnv;
  }
}

export {};
