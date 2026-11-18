"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadToTeam = uploadToTeam;
// Завантаження файлів у вкладку з файлами одного класу ("Спільне" / "Общий доступ" / "Shared").
// Файли тільки додаємо: якщо такий вже є, натискаємо "Зберегти обидва".
const path_1 = __importDefault(require("path"));
const selectors_1 = require("./selectors");
const snapshot_1 = require("./snapshot");
const frames_1 = require("./frames");
const teamsList_1 = require("./teamsList");
async function uploadToTeam(page, teamName, filePaths, log, debugFile) {
    await (0, snapshot_1.runSteps)(page, debugFile, log, async (step) => {
        step('відкрити команду');
        await (0, teamsList_1.openTeam)(page, teamName);
        step('відкрити канал "Загальний"');
        // Звичайна команда одразу відкривається в каналі "Загальний",
        // а клас спочатку показує свою сторінку (Class Notebook, Завдання...), тому тиснемо канал.
        // Якщо каналу в списку немає, значить ми вже в ньому
        await selectors_1.teams.generalChannel(page).click({ timeout: 10_000 }).catch(() => { });
        step('відкрити вкладку з файлами');
        await selectors_1.files.tab(page).click({ timeout: 15_000 });
        step('натиснути "Створити або передати"');
        // чекаємо вікно вибору файлу ще до кліку, щоб його не пропустити.
        // Вікно Windows при цьому не відкривається, файли підставляє Playwright
        const chooser = page.waitForEvent('filechooser', { timeout: 90_000 });
        chooser.catch(() => { }); // якщо впадемо раніше, щоб не було помилки "unhandled rejection"
        // Кнопка з'являється раніше, ніж SharePoint (iframe) готовий, і перше натискання
        // може нічого не зробити. Тому тиснемо ще раз, поки не відкриється меню (до 3 спроб)
        let menuItem = null;
        for (let attempt = 1; attempt <= 3 && !menuItem; attempt++) {
            await (await (0, frames_1.inAnyFrame)(page, selectors_1.files.uploadButton, 20_000)).click();
            menuItem = await (0, frames_1.inAnyFrame)(page, selectors_1.files.uploadFilesItem, 5_000).catch(() => null);
        }
        if (!menuItem)
            throw new Error('меню не відкрилось після 3 спроб');
        step('обрати в меню "Передавання файлів"');
        await menuItem.click();
        step('обрати файли');
        await (await chooser).setFiles(filePaths);
        // Якщо файли з такими назвами вже є, на кожен може з'явитись вікно "Зберегти обидва".
        // Тиснемо, поки воно з'являється (а може і не з'явитись жодного разу)
        for (let i = 0; i < filePaths.length; i++) {
            const keepBoth = await (0, frames_1.inAnyFrame)(page, selectors_1.files.keepBoth, 3_000).catch(() => null);
            if (!keepBoth)
                break;
            await keepBoth.click().catch(() => { }); // вікно могло вже закритись
        }
        for (const [i, file] of filePaths.entries()) {
            step(`дочекатися завантаження ${i + 1}/${filePaths.length}: ${path_1.default.basename(file)}`);
            await (0, frames_1.inAnyFrame)(page, scope => selectors_1.files.fileRow(scope, path_1.default.parse(file).name), 60_000);
        }
    });
}
