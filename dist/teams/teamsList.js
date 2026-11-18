"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openTeam = openTeam;
exports.readTeams = readTeams;
const selectors_1 = require("./selectors");
const snapshot_1 = require("./snapshot");
// Відкриває команду (клас)
async function openTeam(page, name) {
    await selectors_1.teams.appButton(page).click({ timeout: 10_000 });
    await selectors_1.teams.teamCardButton(page, name).click({ timeout: 15_000 });
}
// debugFile - куди зберегти знімок сторінки, якщо команд не знайдено
async function readTeams(page, log, debugFile) {
    log('Відкриваю розділ "Команди"...');
    try {
        await selectors_1.teams.appButton(page).click({ timeout: 10_000 });
    }
    catch {
        // можливо, розділ вже відкритий
        log('Кнопку "Команди" не знайдено, читаю поточну сторінку');
    }
    // команди бувають плитками або списком
    const cards = selectors_1.teams.teamCards(page);
    const treeItems = selectors_1.teams.teamTreeItems(page);
    try {
        await cards.first().or(treeItems.first()).waitFor({ timeout: 15_000 });
    }
    catch {
        log('Команди не знайдено');
        await (0, snapshot_1.saveSnapshot)(page, debugFile, log);
        return [];
    }
    let names;
    if (await cards.count() > 0) {
        // у плитці назва в першій кнопці
        names = await cards.evaluateAll(groups => groups.map(group => {
            const btn = group.querySelector('button');
            return (btn?.getAttribute('aria-label') || btn?.textContent || '').trim();
        }));
    }
    else {
        // у списку назва це перший рядок тексту
        const texts = await treeItems.allInnerTexts();
        names = texts.map(text => text.split('\n').map(line => line.trim()).find(line => line) ?? '');
    }
    names = names.filter(name => name && !selectors_1.NOT_A_TEAM.test(name));
    const unique = [...new Set(names)];
    log(`Знайдено команд: ${unique.length}`);
    return unique;
}
