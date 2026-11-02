// Автовхід у Microsoft (email і пароль з .env).
// Сторінки входу бувають різні, тому кожного разу дивимось, що зараз відкрито, і робимо один крок.
import type { Page } from 'playwright';
import { login } from './selectors';

export interface Credentials {
  email: string;
  password: string;
}

type Log = (text: string) => void;

// Кожен крок робимо максимум один раз. Якщо пароль неправильний, не вводимо його по колу,
// бо Microsoft може заблокувати акаунт.
export function createAutoLogin(creds: Credentials, log: Log): (page: Page) => Promise<void> {
  const done = new Set<string>();
  const visible = (locator: ReturnType<typeof login.emailInput>) => locator.isVisible().catch(() => false);

  return async (page: Page) => {
    // "Не виходити з системи?" - так, щоб вхід запам'ятався
    if (!done.has('stay') && (await visible(login.staySignedInYes(page)))) {
      done.add('stay');
      await login.staySignedInYes(page).click();
      log('"Не виходити з системи": Так');
      return;
    }

    if (await visible(login.passwordInput(page))) {
      if (!done.has('password')) {
        done.add('password');
        await login.passwordInput(page).fill(creds.password);
        await login.passwordInput(page).press('Enter');
        log('Пароль введено'); // сам пароль у журнал не пишемо
      } else if (!done.has('password-again')) {
        done.add('password-again');
        log('Microsoft знову просить пароль, можливо він неправильний у .env. Увійдіть вручну.');
      }
      return;
    }

    if (!done.has('use-password') && (await visible(login.usePassword(page)))) {
      done.add('use-password');
      await login.usePassword(page).click();
      return;
    }

    if (!done.has('email') && (await visible(login.emailInput(page)))) {
      done.add('email');
      await login.emailInput(page).fill(creds.email);
      await login.emailInput(page).press('Enter');
      log(`Введено email ${creds.email}`);
      return;
    }

    // список збережених акаунтів
    if (!done.has('pick') && (await visible(login.accountPicker(page)))) {
      if (await visible(login.accountTile(page, creds.email))) {
        done.add('pick');
        await login.accountTile(page, creds.email).click();
        log(`Обрано акаунт ${creds.email}`);
      }
    }
  };
}
