"use strict";
// Запити до Gemini. Звичайний fetch, без бібліотек.
// Ключ береться з .env і використовується тільки тут, у вікно він не потрапляє.
Object.defineProperty(exports, "__esModule", { value: true });
exports.askGemini = askGemini;
// модель можна поміняти в .env через GEMINI_MODEL
const DEFAULT_MODEL = 'gemini-flash-lite-latest';
const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// Надсилає запит і повертає текст відповіді
async function generate(body) {
    const key = process.env.GEMINI_API_KEY;
    if (!key)
        throw new Error('немає GEMINI_API_KEY у файлі .env');
    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    let response;
    try {
        response = await fetch(`${API_URL}/${model}:generateContent`, {
            method: 'POST',
            // ключ у заголовку, а не в адресі
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(30_000),
        });
    }
    catch {
        throw new Error('немає зв\'язку з Gemini (перевірте інтернет)');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        if (response.status === 400 || response.status === 401 || response.status === 403) {
            throw new Error(`ключ Gemini не підходить або модель «${model}» недоступна (${response.status}: ${data?.error?.message ?? ''})`);
        }
        if (response.status === 429)
            throw new Error('вичерпано безкоштовний ліміт Gemini, спробуйте за хвилину');
        throw new Error(`Gemini відповів помилкою ${response.status}: ${data?.error?.message ?? ''}`);
    }
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    return parts.map(part => part.text ?? '').join('').trim();
}
// Відповідь у чаті. system - інструкція для ШІ
async function askGemini(history, system) {
    const text = await generate({
        systemInstruction: { parts: [{ text: system }] },
        contents: history.map(turn => ({ role: turn.role, parts: [{ text: turn.text }] })),
    });
    if (!text)
        throw new Error('Gemini не дав відповіді');
    return text;
}
