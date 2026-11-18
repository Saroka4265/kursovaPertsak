// Підключення до Teams: запускаємо Chrome, відкриваємо Teams і чекаємо, поки вчитель увійде.
// Про Electron цей файл нічого не знає, повідомлення пише через log.
import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { TEAMS_URL, isLoginUrl, teamsReady } from './selectors';
import { Credentials, createAutoLogin } from './login';

export type Log = (text: string) => void;

// підключення одне на всю програму
let context: BrowserContext | null = null;
let cdpBrowser: Browser | null = null; // тільки для режиму CDP
let teamsPage: Page | null = null;

export function isConnected(): boolean {
  return teamsPage !== null && !teamsPage.isClosed();
}

export function getTeamsPage(): Page | null {
  return isConnected() ? teamsPage : null;
}

// Основний спосіб: окремий профіль Chrome у profileDir.
// Вхід зберігається в профілі, тому вручну входити треба тільки перший раз.
export async function connectPersistent(
  profileDir: string,
  creds: Credentials | null,
  log: Log,
): Promise<Page> {
  log('Запускаю Google Chrome з профілем програми...');
  try {
    context = await chromium.launchPersistentContext(profileDir, {
      channel: 'chrome', // звичайний Chrome, а не браузер з Playwright
      headless: false,
      viewport: null,
      // без цього Playwright додає --no-sandbox і Chrome показує попередження
      chromiumSandbox: true,
    });
  } catch (err) {
    context = null;
    throw new Error(explainError(err));
  }

  context.on('close', () => {
    context = null;
    teamsPage = null;
    log('Вікно Chrome закрито, Teams відключено');
  });

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(TEAMS_URL);
  await waitUntilLoggedIn(page, creds, log);
  teamsPage = page;
  return page;
}

// Другий спосіб: підключитись до Chrome, який запущено з --remote-debugging-port (див. README)
export async function connectOverCdp(port: number, creds: Credentials | null, log: Log): Promise<Page> {
  log(`Підключаюся до відкритого Chrome на порту ${port}...`);
  try {
    cdpBrowser = await chromium.connectOverCDP(`http://localhost:${port}`);
  } catch (err) {
    cdpBrowser = null;
    throw new Error(explainError(err));
  }

  cdpBrowser.on('disconnected', () => {
    cdpBrowser = null;
    teamsPage = null;
    log('Зв\'язок із Chrome втрачено, Teams відключено');
  });

  // якщо Teams вже відкритий, беремо цю вкладку
  const ctx = cdpBrowser.contexts()[0];
  let page = ctx.pages().find(p => p.url().startsWith(TEAMS_URL));
  if (page) {
    log('Знайдено відкриту вкладку Teams');
  } else {
    page = await ctx.newPage();
    await page.goto(TEAMS_URL);
  }
  await waitUntilLoggedIn(page, creds, log);
  teamsPage = page;
  return page;
}

// Чекаємо, поки завантажиться Teams. Якщо відкрилась сторінка входу, пробуємо увійти самі.
// Час не обмежуємо, бо людині може знадобитись підтвердити вхід у телефоні.
async function waitUntilLoggedIn(page: Page, creds: Credentials | null, log: Log): Promise<void> {
  const autoLoginStep = creds ? createAutoLogin(creds, log) : null;
  let askedToLogin = false;
  while (true) {
    if (page.isClosed()) {
      throw new Error('Вкладку Teams закрито до завершення входу');
    }
    if (await teamsReady(page).isVisible().catch(() => false)) {
      return;
    }
    if (isLoginUrl(page.url())) {
      if (!askedToLogin) {
        log(autoLoginStep
          ? 'Teams просить увійти, виконую вхід автоматично...'
          : 'Увійдіть в акаунт Microsoft у вікні Chrome. Програма зачекає.');
        askedToLogin = true;
      }
      // якщо крок не вийшов, нічого страшного, спробуємо ще раз через 2 секунди
      await autoLoginStep?.(page).catch(() => {});
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

export async function disconnect(): Promise<void> {
  // свій профіль закриваємо повністю
  await context?.close().catch(() => {});
  // у режимі CDP тільки від'єднуємось, Chrome користувача лишається
  await cdpBrowser?.close().catch(() => {});
  context = null;
  cdpBrowser = null;
  teamsPage = null;
}

// Помилки Playwright переводимо в нормальний текст
function explainError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/distribution 'chrome' is not found|Chromium distribution/i.test(text)) {
    return 'Google Chrome не встановлено. Встановіть його з google.com/chrome';
  }
  if (/ProcessSingleton|already in use|has been closed/i.test(text)) {
    return 'Профіль Chrome уже зайнятий: закрийте вікно Chrome, відкрите програмою, і спробуйте ще раз';
  }
  if (/ECONNREFUSED|connectOverCDP/i.test(text)) {
    return 'Не вдалося підключитися до Chrome. Запустіть його з налагодженням (див. README.md)';
  }
  return text;
}
