const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const { scanInstalledApps, findAppLeftovers, uninstallApp } = require('./windowsScanner');
const { scanRecycleBin, emptyRecycleBin, openRecycleBin } = require('./recycleBinService');
const { getMonitorSnapshot, terminateProcess } = require('./systemMonitor');

let mainWindow = null;

function createWindow() {
  const iconPath = path.resolve(__dirname, '..', '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 620,
    title: 'App Cleaner',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
ipcMain.handle('app:platform', () => ({
  platform: process.platform,
  isWindows: process.platform === 'win32',
  arch: process.arch,
  version: app.getVersion(),
}));

ipcMain.handle('apps:scan', async () => {
  return scanInstalledApps();
});

ipcMain.handle('apps:leftovers', async (_event, targetApp) => {
  return findAppLeftovers(targetApp);
});

ipcMain.handle('apps:uninstall', async (_event, { targetApp, leftoverPaths }) => {
  return uninstallApp(targetApp, leftoverPaths || [], shell);
});

ipcMain.handle('apps:openLocation', async (_event, targetPath) => {
  if (!targetPath || !fs.existsSync(targetPath)) {
    return { ok: false, error: 'Thư mục không tồn tại trên máy.' };
  }
  await shell.openPath(targetPath);
  return { ok: true };
});

ipcMain.handle('trash:scan', async () => {
  return scanRecycleBin();
});

ipcMain.handle('trash:empty', async () => {
  return emptyRecycleBin();
});

ipcMain.handle('trash:open', async () => {
  return openRecycleBin();
});

ipcMain.handle('monitor:snapshot', async () => {
  return getMonitorSnapshot();
});

ipcMain.handle('monitor:terminate', async (_event, { pid, force }) => {
  return terminateProcess(pid, Boolean(force));
});
