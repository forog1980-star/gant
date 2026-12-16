const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const { registerUpdaterIpc } = require('./updaterIpc.cjs');

const isDev = process.env.ELECTRON_DEV === '1';

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 1024,
    minHeight: 640,
    title: 'گانت‌پروژه — گروه نرم‌افزاری آسان‌ساز',
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    backgroundColor: '#f8fafc',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // Open external http/https links in the user's default system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (isDev) {
    win.loadURL('http://localhost:3000');
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  return win;
}

function buildApplicationMenu() {
  const template = [
    {
      label: 'پرونده',
      submenu: [
        {
          label: 'چاپ / ذخیره PDF',
          accelerator: 'CmdOrCtrl+P',
          click: (_item, focusedWindow) => {
            if (focusedWindow) focusedWindow.webContents.print({ printBackground: true });
          },
        },
        { type: 'separator' },
        { label: 'خروج', accelerator: 'Alt+F4', role: 'quit' },
      ],
    },
    {
      label: 'ویرایش',
      submenu: [
        { label: 'برش', role: 'cut' },
        { label: 'کپی', role: 'copy' },
        { label: 'چسباندن', role: 'paste' },
        { label: 'انتخاب همه', role: 'selectAll' },
      ],
    },
    {
      label: 'نمایش',
      submenu: [
        { label: 'بارگذاری مجدد', role: 'reload' },
        { type: 'separator' },
        { label: 'بزرگ‌نمایی', role: 'zoomIn' },
        { label: 'کوچک‌نمایی', role: 'zoomOut' },
        { label: 'اندازه واقعی', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'تمام‌صفحه', role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  registerUpdaterIpc({ app, ipcMain, shell });
  buildApplicationMenu();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
