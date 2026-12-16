export interface DesktopDownloadProgress {
  receivedBytes: number;
  totalBytes: number;
  percent: number | null;
}

export interface DesktopDownloadPayload {
  url: string;
  fileName?: string;
  version?: string;
  sha256AssetUrl?: string;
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

export interface DesktopDownloadState {
  inProgress: boolean;
  version: string | null;
  progress: DesktopDownloadProgress | null;
  lastResult: DesktopDownloadResult | null;
}

export interface DesktopActionResult {
  ok: boolean;
  error?: string;
}

export interface DesktopUpdaterBridge {
  getDownloadState: () => Promise<DesktopDownloadState>;
  downloadInstaller: (payload: DesktopDownloadPayload) => Promise<DesktopDownloadResult>;
  openInstaller: (filePath: string) => Promise<DesktopActionResult>;
  showInstallerInFolder: (filePath: string) => Promise<DesktopActionResult>;
  onDownloadProgress: (listener: (progress: DesktopDownloadProgress) => void) => () => void;
  onDownloadState: (listener: (state: DesktopDownloadState) => void) => () => void;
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
