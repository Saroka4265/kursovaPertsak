"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Preload. Дає вікну тільки ці функції (window.api), більше нічого.
// Кожна викликає відповідний ipcMain.handle у main.ts. Типи описані в renderer/api.d.ts
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('api', {
    ping: () => electron_1.ipcRenderer.invoke('ping'),
    // 'profile' - свій профіль Chrome, 'cdp' - вже відкритий Chrome
    connectTeams: (mode) => electron_1.ipcRenderer.invoke('teams:connect', mode),
    refreshTeams: () => electron_1.ipcRenderer.invoke('teams:list'),
    onTeams: (callback) => electron_1.ipcRenderer.on('teams', (_event, names) => callback(names)),
    pickFiles: () => electron_1.ipcRenderer.invoke('files:pick'),
    clearFiles: () => electron_1.ipcRenderer.invoke('files:clear'),
    uploadToTeams: (teams) => electron_1.ipcRenderer.invoke('teams:upload', teams),
    askAi: (history) => electron_1.ipcRenderer.invoke('ai:ask', history),
    onLog: (callback) => electron_1.ipcRenderer.on('log', (_event, text) => callback(text)),
});
