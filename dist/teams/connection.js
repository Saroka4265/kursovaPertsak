"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isConnected = isConnected;
exports.getTeamsPage = getTeamsPage;
exports.connectPersistent = connectPersistent;
exports.connectOverCdp = connectOverCdp;
exports.disconnect = disconnect;
// Підключення до Teams: запускаємо Chrome, відкриваємо Teams і чекаємо, поки вчитель увійде.
// Про Electron цей файл нічого не знає, повідомлення пише через log.
const playwright_1 = require("playwright");
const selectors_1 = require("./selectors");
const login_1 = require("./login");
// підключення одне на всю програму
let context = null;
let cdpBrowser = null; // тільки для режиму CDP
let teamsPage = null;
function isConnected() {
    return teamsPage !== null && !teamsPage.isClosed();
}
function getTeamsPage() {
    return isConnected() ? teamsPage : null;
}
// Основний спосіб: окремий профіль Chrome у profileDir.
// Вхід зберігається в профілі, тому вручну входити треба тільки перший раз.
async function connectPersistent(profileDir, creds, log) {
    log('Запускаю Google Chrome з профілем програми...');
    try {
        context = await playwright_1.chromium.launchPersistentContext(profileDir, {
            channel: 'chrome', // звичайний Chrome, а не браузер з Playwright
            headless: false,
            viewport: null,
            // без цього Playwright додає --no-sandbox і Chrome показує попередження
            chromiumSandbox: true,
        });
    }
    catch (err) {
        context = null;
        throw new Error(explainError(err));
    }
    context.on('close', () => {
        context = null;
        teamsPage = null;
        log('Вікно Chrome закрито, Teams відключено');
    });
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(selectors_1.TEAMS_URL);
    await waitUntilLoggedIn(page, creds, log);
    teamsPage = page;
    return page;
}
// Другий спосіб: підключитись до Chrome, який запущено з --remote-debugging-port (див. README)
async function connectOverCdp(port, creds, log) {
    log(`Підключаюся до відкритого Chrome на порту ${port}...`);
    try {
        cdpBrowser = await playwright_1.chromium.connectOverCDP(`http://localhost:${port}`);
    }
    catch (err) {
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
    let page = ctx.pages().find(p => p.url().startsWith(selectors_1.TEAMS_URL));
    if (page) {
        log('Знайдено відкриту вкладку Teams');
    }
    else {
        page = await ctx.newPage();
        await page.goto(selectors_1.TEAMS_URL);
    }
    await waitUntilLoggedIn(page, creds, log);
    teamsPage = page;
    return page;
}
// Чекаємо, поки завантажиться Teams. Якщо відкрилась сторінка входу, пробуємо увійти самі.
// Час не обмежуємо, бо людині може знадобитись підтвердити вхід у телефоні.
async function waitUntilLoggedIn(page, creds, log) {
    const autoLoginStep = creds ? (0, login_1.createAutoLogin)(creds, log) : null;
    let askedToLogin = false;
    while (true) {
        if (page.isClosed()) {
            throw new Error('Вкладку Teams закрито до завершення входу');
        }
        if (await (0, selectors_1.teamsReady)(page).isVisible().catch(() => false)) {
            return;
        }
        if ((0, selectors_1.isLoginUrl)(page.url())) {
            if (!askedToLogin) {
                log(autoLoginStep
                    ? 'Teams просить увійти, виконую вхід автоматично...'
                    : 'Увійдіть в акаунт Microsoft у вікні Chrome. Програма зачекає.');
                askedToLogin = true;
            }
            // якщо крок не вийшов, нічого страшного, спробуємо ще раз через 2 секунди
            await autoLoginStep?.(page).catch(() => { });
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
}
async function disconnect() {
    // свій профіль закриваємо повністю
    await context?.close().catch(() => { });
    // у режимі CDP тільки від'єднуємось, Chrome користувача лишається
    await cdpBrowser?.close().catch(() => { });
    context = null;
    cdpBrowser = null;
    teamsPage = null;
}
// Помилки Playwright переводимо в нормальний текст
function explainError(err) {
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
