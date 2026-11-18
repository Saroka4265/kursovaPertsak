"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.askAssistant = askAssistant;
// Помічник у чаті: пояснюємо ШІ, хто він, яка сьогодні дата і які в учителя класи
const gemini_1 = require("./gemini");
function instruction(teams) {
    const now = new Date();
    const today = now.toLocaleDateString('uk-UA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    return [
        'Ти помічник учителя в програмі для MS Teams (розсилка файлів класам).',
        'Відповідай коротко, тією мовою, якою пише учитель (українська, російська або англійська), без markdown-розмітки.',
        `Сьогодні ${today}.`,
        teams.length ? 'Команди (класи) учителя:\n' + teams.join('\n') : 'Teams ще не підключено.',
    ].join('\n');
}
async function askAssistant(history, teams) {
    return { text: await (0, gemini_1.askGemini)(history, instruction(teams)) };
}
