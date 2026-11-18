// Помічник у чаті: пояснюємо ШІ, хто він, яка сьогодні дата і які в учителя класи
import { askGemini, ChatTurn } from './gemini';

function instruction(teams: string[]): string {
  const now = new Date();
  const today = now.toLocaleDateString('uk-UA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return [
    'Ти помічник учителя в програмі для MS Teams (розсилка файлів класам).',
    'Відповідай коротко, тією мовою, якою пише учитель (українська, російська або англійська), без markdown-розмітки.',
    `Сьогодні ${today}.`,
    teams.length ? 'Команди (класи) учителя:\n' + teams.join('\n') : 'Teams ще не підключено.',
  ].join('\n');
}

export async function askAssistant(history: ChatTurn[], teams: string[]): Promise<{ text: string }> {
  return { text: await askGemini(history, instruction(teams)) };
}
