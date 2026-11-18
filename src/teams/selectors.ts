// Усі селектори Teams тут, щоб після оновлення Teams правити тільки цей файл.
// Шукаємо за роллю і назвою, а не за CSS-класами, бо класи в Teams постійно змінюються.
// Назви кнопок пишемо трьома мовами: англійською, українською і російською.
import type { Page, Frame, Locator } from 'playwright';

// потім Teams сам перекидає на teams.cloud.microsoft
export const TEAMS_URL = 'https://teams.microsoft.com';

const LOGIN_HOSTS = ['login.microsoftonline.com', 'login.live.com', 'login.microsoft.com'];

export function isLoginUrl(url: string): boolean {
  return LOGIN_HOSTS.some(host => url.includes(host));
}

// Сторінка входу Microsoft. Поля шукаємо за типом input, він не залежить від мови.
// Замість кнопки "Далі" просто тиснемо Enter.
export const login = {
  emailInput: (page: Page) => page.locator('input[type="email"]'),
  passwordInput: (page: Page) => page.locator('input[type="password"]'),

  accountPicker: (page: Page) =>
    page.getByText(/Pick an account|Виберіть обліковий запис|Выберите учетную запись/i).first(),
  accountTile: (page: Page, email: string) => page.getByText(email, { exact: true }).first(),

  usePassword: (page: Page) => {
    const name = /Use your password|Використ\S* пароль|Использ\S* пароль/i;
    return page.getByRole('button', { name }).or(page.getByRole('link', { name })).first();
  },

  staySignedInYes: (page: Page) => page.getByRole('button', { name: /^(Yes|Так|Да)$/i }).first(),
};

// Teams завантажився, якщо в меню є кнопка "Чат"
export function teamsReady(page: Page): Locator {
  const name = /Chat|Чат/i;
  return page.getByRole('button', { name }).or(page.getByRole('tab', { name })).first();
}

export const teams = {
  // Кнопка "Команди" в лівому меню. Перевіряємо тільки початок назви, бо буває "Команди, 2 непрочитані".
  // Шукаємо тільки в navigation, бо нижче є ще одна кнопка "Команды".
  appButton: (page: Page) => {
    // \b тут не підходить, у JS він не працює з кирилицею
    const name = /^(Teams|Команди|Команды)(\s|,|\(|$)/i;
    return page.getByRole('navigation').getByRole('button', { name }).first();
  },

  // плитка має назву типу "<назва> Команда 5 из 32"
  teamCards: (page: Page) => page.getByRole('group', { name: /(Team|Команда) \d+ (of|з|из) \d+$/i }),

  // якщо команди показані списком
  teamTreeItems: (page: Page) => page.locator('[role="tree"] [role="treeitem"][aria-level="1"]'),

  teamCardButton: (page: Page, name: string) =>
    teams.teamCards(page).getByRole('button', { name, exact: true }).first(),

  // Канал "Загальний" у списку "Основні канали" зліва.
  // Клас (Classes) спочатку відкриває свою сторінку, і вкладка з файлами є тільки в цьому каналі.
  // (?!\s*доступ) - щоб не сплутати з вкладкою "Общий доступ"
  generalChannel: (page: Page) => {
    const name = /^(General|Загальн\S*|Общий)(?!\s*доступ)(\s|,|$)/i;
    return page.getByRole('treeitem', { name })
      .or(page.getByRole('link', { name }))
      .or(page.getByRole('button', { name }))
      .first();
  },
};

// Вкладка з файлами. Раніше називалась "Files / Файли / Файлы",
// зараз "Shared / Спільне / Общий доступ" (перевірено українською і російською).
// Всередині вона з SharePoint (iframe), тому тут scope може бути і фреймом.
type Scope = Page | Frame;

export const files = {
  tab: (page: Page) =>
    page.getByRole('tab', { name: /^(Shared|Files|Спільн|Файли|Общий доступ|Файлы)/i }).first(),

  uploadButton: (scope: Scope) => {
    const name = /^(Create or upload|Создать или отправить|Створити (або|чи) (передати|завантажити)|Upload|Отправить|Передати)/i;
    return scope.getByRole('button', { name }).or(scope.getByRole('menuitem', { name })).first();
  },
  // Пункт саме про файли, а не про папку: "Передавання файлів" / "Отправка файлов" / "Files upload".
  // SharePoint не завжди дає пунктам роль menuitem, тому шукаємо ще й за текстом
  // Назва має бути короткою (2 слова: "Отправка файлов"), щоб не зачепити довгі підказки
  // на сторінці, де теж є слова "файли" і "отправить". І беремо тільки видиме.
  uploadFilesItem: (scope: Scope) => {
    const verb = '(upload|отправ|передат|передач|передав|завантаж)\\S*';
    const noun = '(file|файл)\\S*';
    const name = new RegExp(`^\\s*(${verb}\\s+${noun}|${noun}\\s+${verb})\\s*$`, 'i');
    return scope.getByRole('menuitem', { name })
      .or(scope.getByText(name))
      .filter({ visible: true })
      .first();
  },

  keepBoth: (scope: Scope) =>
    scope.getByRole('button', { name: /Keep both|Зберегти обидва|Сохранить оба|Оставить оба/i }).first(),

  // файл з'явився в списку, значить завантажився
  fileRow: (scope: Scope, fileName: string) => scope.getByText(fileName).first(),
};

// заголовки груп у списку, це не команди
export const NOT_A_TEAM = /^(Your teams|Hidden teams|Ваші команди|Приховані команди|Ваши команды|Скрытые команды)$/i;
