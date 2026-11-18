"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Головний процес Electron. Тут створюється вікно, і звідси керуємо Chrome з Teams і запитами до ШІ.
// Вікно саме нічого такого робити не може, воно просить через window.api (див. preload.ts).
const electron_1 = require("electron");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const connection_1 = require("../teams/connection");
const teamsList_1 = require("../teams/teamsList");
const upload_1 = require("../teams/upload");
const assistant_1 = require("../ai/assistant");
// Паролі і ключ ШІ лежать у .env (він в .gitignore)
const envFile = path_1.default.join(__dirname, '..', '..', '.env');
if (fs_1.default.existsSync(envFile)) {
    process.loadEnvFile(envFile);
}
// Якщо email або пароля немає, вчитель входить вручну
function getCredentials() {
    const { TEAMS_EMAIL, TEAMS_PASSWORD } = process.env;
    return TEAMS_EMAIL && TEAMS_PASSWORD ? { email: TEAMS_EMAIL, password: TEAMS_PASSWORD } : null;
}
let mainWindow = null;
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1200,
        height: 800,
        title: 'Відвідуваність MS Teams',
        webPreferences: {
            preload: path_1.default.join(__dirname, 'preload.js'),
            // сторінка не має прямого доступу до Node.js
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    // __dirname тут dist/electron, тому два рівні вгору
    mainWindow.loadFile(path_1.default.join(__dirname, '..', '..', 'static', 'index.html'));
    mainWindow.on('closed', () => (mainWindow = null));
}
// Пише рядок у журнал у вікні
function log(text) {
    mainWindow?.webContents.send('log', text);
}
function errorText(err) {
    return err instanceof Error ? err.message : String(err);
}
// файли в %APPDATA%\kursova
const dataFile = (name) => path_1.default.join(electron_1.app.getPath('userData'), name);
// Кнопка "Перевірити зв'язок"
electron_1.ipcMain.handle('ping', () => ({
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
}));
// Підключення до Teams
let connecting = false;
electron_1.ipcMain.handle('teams:connect', async (_event, mode) => {
    if ((0, connection_1.isConnected)()) {
        log('Teams уже підключено');
        return true;
    }
    if (connecting) {
        log('Підключення вже триває, зачекайте');
        return false;
    }
    connecting = true;
    try {
        const creds = getCredentials();
        if (!creds) {
            log('TEAMS_EMAIL / TEAMS_PASSWORD не знайдено в .env, вхід вручну');
        }
        if (mode === 'cdp') {
            await (0, connection_1.connectOverCdp)(9222, creds, log);
        }
        else {
            // тут Chrome зберігає вхід у Teams
            await (0, connection_1.connectPersistent)(dataFile('chrome-profile'), creds, log);
        }
        log('Teams підключено');
        await loadTeams();
        return true;
    }
    catch (err) {
        log(`Помилка: ${errorText(err)}`);
        await (0, connection_1.disconnect)();
        return false;
    }
    finally {
        connecting = false;
    }
});
// Вкладка Teams одна, тому дії йдуть по одній. busy - що зараз виконується.
// Будь-яку дію з Teams запускаємо через withTeams: якщо Teams не підключений або зайнятий,
// дія не почнеться і повернеться undefined
let busy = null;
async function withTeams(name, action) {
    const page = (0, connection_1.getTeamsPage)();
    if (!page) {
        log('Спочатку підключіться до Teams');
        return undefined;
    }
    if (busy) {
        log(`Зачекайте, триває: ${busy}`);
        return undefined;
    }
    busy = name;
    try {
        return await action(page);
    }
    finally {
        busy = null;
    }
}
// Список команд. Зберігаємо його ще й тут, бо він потрібен для ШІ
let knownTeams = [];
async function loadTeams() {
    await withTeams('зчитування команд', async (page) => {
        try {
            knownTeams = await (0, teamsList_1.readTeams)(page, log, dataFile('teams-snapshot.txt'));
            mainWindow?.webContents.send('teams', knownTeams);
        }
        catch (err) {
            log(`Не вдалося зчитати команди: ${errorText(err)}`);
        }
    });
}
electron_1.ipcMain.handle('teams:list', () => loadTeams());
// Розсилка файлів. Повні шляхи лишаються тут, у вікно йдуть тільки назви
let pickedFiles = [];
// Кожен вибір додає файли до вже обраних, тому можна набрати файли з різних папок
electron_1.ipcMain.handle('files:pick', async () => {
    const result = await electron_1.dialog.showOpenDialog(mainWindow, {
        title: 'Оберіть файли для розсилки (можна кілька, з Ctrl або Shift)',
        properties: ['openFile', 'multiSelections'],
    });
    if (!result.canceled)
        pickedFiles = [...new Set([...pickedFiles, ...result.filePaths])];
    return pickedFiles.map(file => path_1.default.basename(file));
});
electron_1.ipcMain.handle('files:clear', () => {
    pickedFiles = [];
});
electron_1.ipcMain.handle('teams:upload', async (_event, teamNames) => {
    if (teamNames.length === 0 || pickedFiles.length === 0) {
        log('Оберіть класи і файл');
        return;
    }
    await withTeams('розсилка файлів', async (page) => {
        // перед відправкою показуємо список класів, щоб не надіслати не туди
        const fileList = pickedFiles.map(file => path_1.default.basename(file)).join('\n');
        const answer = await electron_1.dialog.showMessageBox(mainWindow, {
            type: 'question',
            buttons: ['Так, завантажити', 'Скасувати'],
            defaultId: 1,
            cancelId: 1,
            title: 'Розсилка файлів',
            message: `Завантажити ${pickedFiles.length} файл(ів) у ${teamNames.length} клас(ів)?`,
            detail: `Файли:\n${fileList}\n\nКласи:\n${teamNames.join('\n')}`,
        });
        if (answer.response !== 0) {
            log('Розсилку скасовано');
            return;
        }
        const failed = [];
        for (const [i, team] of teamNames.entries()) {
            log(`Завантажую ${i + 1}/${teamNames.length}: ${team}...`);
            try {
                await (0, upload_1.uploadToTeam)(page, team, pickedFiles, log, dataFile('upload-snapshot.txt'));
                log(`${team}: готово`);
            }
            catch (err) {
                // якщо в одному класі не вийшло, йдемо далі
                failed.push(team);
                log(`${team}: помилка, ${errorText(err)}`);
            }
        }
        const ok = teamNames.length - failed.length;
        log(`Розсилку завершено: ${ok} з ${teamNames.length}` + (failed.length ? `. Не вдалося: ${failed.join('; ')}` : ''));
    });
});
// Чат з ШІ
electron_1.ipcMain.handle('ai:ask', async (_event, history) => {
    // перевіряємо, що прийшло з вікна, і беремо не більше 20 останніх повідомлень
    const turns = (Array.isArray(history) ? history : [])
        .filter(t => (t?.role === 'user' || t?.role === 'model') && typeof t.text === 'string')
        .slice(-20)
        .map(t => ({ role: t.role, text: t.text.slice(0, 4000) }));
    if (turns.length === 0)
        return { error: 'порожнє повідомлення' };
    try {
        return await (0, assistant_1.askAssistant)(turns, knownTeams);
    }
    catch (err) {
        // помилку показуємо в чаті, а не кидаємо далі
        log(`ШІ: ${errorText(err)}`);
        return { error: errorText(err) };
    }
});
electron_1.app.whenReady().then(() => {
    // вікну не потрібні дозволи (камера, мікрофон, геолокація), забороняємо всі
    electron_1.session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    createWindow();
});
electron_1.app.on('window-all-closed', () => electron_1.app.quit());
// перед виходом треба закрити Chrome, тому перший quit зупиняємо і чекаємо
let cleanedUp = false;
electron_1.app.on('before-quit', async (event) => {
    if (cleanedUp)
        return;
    event.preventDefault();
    await (0, connection_1.disconnect)();
    cleanedUp = true;
    electron_1.app.quit();
});
