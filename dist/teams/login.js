"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAutoLogin = createAutoLogin;
const selectors_1 = require("./selectors");
// Кожен крок робимо максимум один раз. Якщо пароль неправильний, не вводимо його по колу,
// бо Microsoft може заблокувати акаунт.
function createAutoLogin(creds, log) {
    const done = new Set();
    const visible = (locator) => locator.isVisible().catch(() => false);
    return async (page) => {
        // "Не виходити з системи?" - так, щоб вхід запам'ятався
        if (!done.has('stay') && (await visible(selectors_1.login.staySignedInYes(page)))) {
            done.add('stay');
            await selectors_1.login.staySignedInYes(page).click();
            log('"Не виходити з системи": Так');
            return;
        }
        if (await visible(selectors_1.login.passwordInput(page))) {
            if (!done.has('password')) {
                done.add('password');
                await selectors_1.login.passwordInput(page).fill(creds.password);
                await selectors_1.login.passwordInput(page).press('Enter');
                log('Пароль введено'); // сам пароль у журнал не пишемо
            }
            else if (!done.has('password-again')) {
                done.add('password-again');
                log('Microsoft знову просить пароль, можливо він неправильний у .env. Увійдіть вручну.');
            }
            return;
        }
        if (!done.has('use-password') && (await visible(selectors_1.login.usePassword(page)))) {
            done.add('use-password');
            await selectors_1.login.usePassword(page).click();
            return;
        }
        if (!done.has('email') && (await visible(selectors_1.login.emailInput(page)))) {
            done.add('email');
            await selectors_1.login.emailInput(page).fill(creds.email);
            await selectors_1.login.emailInput(page).press('Enter');
            log(`Введено email ${creds.email}`);
            return;
        }
        // список збережених акаунтів
        if (!done.has('pick') && (await visible(selectors_1.login.accountPicker(page)))) {
            if (await visible(selectors_1.login.accountTile(page, creds.email))) {
                done.add('pick');
                await selectors_1.login.accountTile(page, creds.email).click();
                log(`Обрано акаунт ${creds.email}`);
            }
        }
    };
}
