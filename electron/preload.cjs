const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopEnv', {
  isDesktop: true,
  platform: process.platform,
  updater: {
    getDownloadState: () => ipcRenderer.invoke('updater:get-state'),
    downloadInstaller: (payload) => ipcRenderer.invoke('updater:download', payload),
    openInstaller: (filePath) => ipcRenderer.invoke('updater:open-installer', filePath),
    showInstallerInFolder: (filePath) =>
      ipcRenderer.invoke('updater:show-in-folder', filePath),
    onDownloadProgress: (listener) => {
      if (typeof listener !== 'function') {
        return () => {};
      }
      const handler = (_event, progress) => listener(progress);
      ipcRenderer.on('updater:download-progress', handler);
      return () => {
        ipcRenderer.removeListener('updater:download-progress', handler);
      };
    },
    onDownloadState: (listener) => {
      if (typeof listener !== 'function') {
        return () => {};
      }
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('updater:download-state', handler);
      return () => {
        ipcRenderer.removeListener('updater:download-state', handler);
      };
    },
  },
});
