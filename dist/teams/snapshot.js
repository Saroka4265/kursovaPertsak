"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.saveSnapshot = saveSnapshot;
exports.runSteps = runSteps;
// Якщо щось не знайшлось, зберігаємо у файл список елементів сторінки (роль і назва).
// По ньому потім видно, як виправити selectors.ts. Cookies і паролів там немає.
const fs_1 = __importDefault(require("fs"));
async function saveSnapshot(page, file, log) {
    try {
        const parts = [];
        for (const frame of page.frames()) {
            const snapshot = await frame.locator('body').ariaSnapshot({ timeout: 5_000 }).catch(() => '');
            if (snapshot)
                parts.push(`===== ${frame.url().slice(0, 120)} =====\n${snapshot}`);
        }
        fs_1.default.writeFileSync(file, parts.join('\n\n'), 'utf8');
        log(`Знімок сторінки збережено: ${file}`);
    }
    catch {
        // не вийшло, то й не треба
    }
}
// Виконує дії по кроках. Перед кожним кроком викликаємо step('назва'),
// і якщо щось впаде, в помилці буде видно, на якому кроці, а сторінка збережеться у debugFile
async function runSteps(page, debugFile, log, actions) {
    let current = '';
    try {
        await actions(name => (current = name));
    }
    catch (err) {
        await saveSnapshot(page, debugFile, log);
        const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
        throw new Error(`крок "${current}": ${msg}`);
    }
}
