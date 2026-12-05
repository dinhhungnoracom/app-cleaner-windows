const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appCleanerAPI', {
  getPlatformInfo: () => ipcRenderer.invoke('app:platform'),
  scanApps: () => ipcRenderer.invoke('apps:scan'),
  getLeftovers: (app) => ipcRenderer.invoke('apps:leftovers', app),
  uninstallApp: (payload) => ipcRenderer.invoke('apps:uninstall', payload),
  openLocation: (targetPath) => ipcRenderer.invoke('apps:openLocation', targetPath),

  scanTrash: () => ipcRenderer.invoke('trash:scan'),
  emptyTrash: () => ipcRenderer.invoke('trash:empty'),
  openTrash: () => ipcRenderer.invoke('trash:open'),

  getMonitorSnapshot: () => ipcRenderer.invoke('monitor:snapshot'),
  terminateProcess: (payload) => ipcRenderer.invoke('monitor:terminate', payload),
});
