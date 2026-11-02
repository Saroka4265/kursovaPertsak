// Preload. Дає вікну тільки ці функції (window.api), більше нічого.
// Кожна викликає відповідний ipcMain.handle у main.ts. Типи описані в renderer/api.d.ts
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  ping: () => ipcRenderer.invoke('ping'),
  // 'profile' - свій профіль Chrome, 'cdp' - вже відкритий Chrome
  connectTeams: (mode: 'profile' | 'cdp') => ipcRenderer.invoke('teams:connect', mode),
  refreshTeams: () => ipcRenderer.invoke('teams:list'),
  onTeams: (callback: (names: string[]) => void) =>
    ipcRenderer.on('teams', (_event, names: string[]) => callback(names)),
  pickFiles: () => ipcRenderer.invoke('files:pick'),
  clearFiles: () => ipcRenderer.invoke('files:clear'),
  uploadToTeams: (teams: string[]) => ipcRenderer.invoke('teams:upload', teams),
  askAi: (history: unknown) => ipcRenderer.invoke('ai:ask', history),
  onLog: (callback: (text: string) => void) =>
    ipcRenderer.on('log', (_event, text: string) => callback(text)),
});
