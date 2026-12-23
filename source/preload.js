const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('fekra', { call: (method, args) => ipcRenderer.invoke('call', method, args) });
