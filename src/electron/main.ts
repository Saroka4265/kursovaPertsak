// Головний процес Electron. Тут створюється вікно, і звідси керуємо Chrome з Teams і запитами до ШІ.
// Вікно саме нічого такого робити не може, воно просить через window.api (див. preload.ts).
import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import fs from 'fs';
import path from 'path';
import { connectPersistent, connectOverCdp, disconnect, isConnected, getTeamsPage } from '../teams/connection';
import type { Credentials } from '../teams/login';
import { readTeams } from '../teams/teamsList';
import { uploadToTeam } from '../teams/upload';
import type { Page } from 'playwright';
import type { ChatTurn } from '../ai/gemini';
import { askAssistant } from '../ai/assistant';

// Паролі і ключ ШІ лежать у .env (він в .gitignore)
const envFile = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

// Якщо email або пароля немає, вчитель входить вручну
function getCredentials(): Credentials | null {
  const { TEAMS_EMAIL, TEAMS_PASSWORD } = process.env;
  return TEAMS_EMAIL && TEAMS_PASSWORD ? { email: TEAMS_EMAIL, password: TEAMS_PASSWORD } : null;
}

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'Відвідуваність MS Teams',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // сторінка не має прямого доступу до Node.js
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // __dirname тут dist/electron, тому два рівні вгору
  mainWindow.loadFile(path.join(__dirname, '..', '..', 'static', 'index.html'));
  mainWindow.on('closed', () => (mainWindow = null));
}

// Пише рядок у журнал у вікні
function log(text: string): void {
  mainWindow?.webContents.send('log', text);
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// файли в %APPDATA%\kursova
const dataFile = (name: string) => path.join(app.getPath('userData'), name);

// Кнопка "Перевірити зв'язок"
ipcMain.handle('ping', () => ({
  electron: process.versions.electron,
  node: process.versions.node,
  chrome: process.versions.chrome,
}));

// Підключення до Teams

let connecting = false;

ipcMain.handle('teams:connect', async (_event, mode: 'profile' | 'cdp') => {
  if (isConnected()) {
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
      await connectOverCdp(9222, creds, log);
    } else {
      // тут Chrome зберігає вхід у Teams
      await connectPersistent(dataFile('chrome-profile'), creds, log);
    }
    log('Teams підключено');
    await loadTeams();
    return true;
  } catch (err) {
    log(`Помилка: ${errorText(err)}`);
    await disconnect();
    return false;
  } finally {
    connecting = false;
  }
});

// Вкладка Teams одна, тому дії йдуть по одній. busy - що зараз виконується.
// Будь-яку дію з Teams запускаємо через withTeams: якщо Teams не підключений або зайнятий,
// дія не почнеться і повернеться undefined
let busy: string | null = null;

async function withTeams<T>(name: string, action: (page: Page) => Promise<T>): Promise<T | undefined> {
  const page = getTeamsPage();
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
  } finally {
    busy = null;
  }
}

// Список команд. Зберігаємо його ще й тут, бо він потрібен для ШІ
let knownTeams: string[] = [];

async function loadTeams(): Promise<void> {
  await withTeams('зчитування команд', async page => {
    try {
      knownTeams = await readTeams(page, log, dataFile('teams-snapshot.txt'));
      mainWindow?.webContents.send('teams', knownTeams);
    } catch (err) {
      log(`Не вдалося зчитати команди: ${errorText(err)}`);
    }
  });
}

ipcMain.handle('teams:list', () => loadTeams());

// Розсилка файлів. Повні шляхи лишаються тут, у вікно йдуть тільки назви
let pickedFiles: string[] = [];

// Кожен вибір додає файли до вже обраних, тому можна набрати файли з різних папок
ipcMain.handle('files:pick', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: 'Оберіть файли для розсилки (можна кілька, з Ctrl або Shift)',
    properties: ['openFile', 'multiSelections'],
  });
  if (!result.canceled) pickedFiles = [...new Set([...pickedFiles, ...result.filePaths])];
  return pickedFiles.map(file => path.basename(file));
});

ipcMain.handle('files:clear', () => {
  pickedFiles = [];
});

ipcMain.handle('teams:upload', async (_event, teamNames: string[]) => {
  if (teamNames.length === 0 || pickedFiles.length === 0) {
    log('Оберіть класи і файл');
    return;
  }
  await withTeams('розсилка файлів', async page => {
    // перед відправкою показуємо список класів, щоб не надіслати не туди
    const fileList = pickedFiles.map(file => path.basename(file)).join('\n');
    const answer = await dialog.showMessageBox(mainWindow!, {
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

    const failed: string[] = [];
    for (const [i, team] of teamNames.entries()) {
      log(`Завантажую ${i + 1}/${teamNames.length}: ${team}...`);
      try {
        await uploadToTeam(page, team, pickedFiles, log, dataFile('upload-snapshot.txt'));
        log(`${team}: готово`);
      } catch (err) {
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
ipcMain.handle('ai:ask', async (_event, history: ChatTurn[]) => {
  // перевіряємо, що прийшло з вікна, і беремо не більше 20 останніх повідомлень
  const turns = (Array.isArray(history) ? history : [])
    .filter(t => (t?.role === 'user' || t?.role === 'model') && typeof t.text === 'string')
    .slice(-20)
    .map(t => ({ role: t.role, text: t.text.slice(0, 4000) }));
  if (turns.length === 0) return { error: 'порожнє повідомлення' };
  try {
    return await askAssistant(turns, knownTeams);
  } catch (err) {
    // помилку показуємо в чаті, а не кидаємо далі
    log(`ШІ: ${errorText(err)}`);
    return { error: errorText(err) };
  }
});

app.whenReady().then(() => {
  // вікну не потрібні дозволи (камера, мікрофон, геолокація), забороняємо всі
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  createWindow();
});

app.on('window-all-closed', () => app.quit());

// перед виходом треба закрити Chrome, тому перший quit зупиняємо і чекаємо
let cleanedUp = false;
app.on('before-quit', async event => {
  if (cleanedUp) return;
  event.preventDefault();
  await disconnect();
  cleanedUp = true;
  app.quit();
});
