// Зчитує назви всіх команд (класів) з розділу "Команди"
import type { Page } from 'playwright';
import { teams, NOT_A_TEAM } from './selectors';
import type { Log } from './connection';
import { saveSnapshot } from './snapshot';

// Відкриває команду (клас)
export async function openTeam(page: Page, name: string): Promise<void> {
  await teams.appButton(page).click({ timeout: 10_000 });
  await teams.teamCardButton(page, name).click({ timeout: 15_000 });
}

// debugFile - куди зберегти знімок сторінки, якщо команд не знайдено
export async function readTeams(page: Page, log: Log, debugFile: string): Promise<string[]> {
  log('Відкриваю розділ "Команди"...');
  try {
    await teams.appButton(page).click({ timeout: 10_000 });
  } catch {
    // можливо, розділ вже відкритий
    log('Кнопку "Команди" не знайдено, читаю поточну сторінку');
  }

  // команди бувають плитками або списком
  const cards = teams.teamCards(page);
  const treeItems = teams.teamTreeItems(page);
  try {
    await cards.first().or(treeItems.first()).waitFor({ timeout: 15_000 });
  } catch {
    log('Команди не знайдено');
    await saveSnapshot(page, debugFile, log);
    return [];
  }

  let names: string[];
  if (await cards.count() > 0) {
    // у плитці назва в першій кнопці
    names = await cards.evaluateAll(groups => groups.map(group => {
      const btn = group.querySelector('button');
      return (btn?.getAttribute('aria-label') || btn?.textContent || '').trim();
    }));
  } else {
    // у списку назва це перший рядок тексту
    const texts = await treeItems.allInnerTexts();
    names = texts.map(text => text.split('\n').map(line => line.trim()).find(line => line) ?? '');
  }
  names = names.filter(name => name && !NOT_A_TEAM.test(name));

  const unique = [...new Set(names)];
  log(`Знайдено команд: ${unique.length}`);
  return unique;
}
