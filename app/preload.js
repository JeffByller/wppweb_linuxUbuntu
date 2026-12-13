const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hubApi', {
  selectService: (id) => ipcRenderer.send('hub:select', id),
  reloadActive: () => ipcRenderer.send('hub:reload'),
  triggerUpdate: () => ipcRenderer.send('hub:update'),
  onState: (cb) => ipcRenderer.on('hub:state', (_e, state) => cb(state)),
});
