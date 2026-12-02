const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ptcDesktop", {
  saveServer: (value) => ipcRenderer.invoke("ptc:save-server", value),
  currentServer: () => ipcRenderer.invoke("ptc:current-server"),
  quit: () => ipcRenderer.invoke("ptc:quit"),
});
