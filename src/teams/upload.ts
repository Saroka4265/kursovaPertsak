// Завантаження файлів у вкладку з файлами одного класу ("Спільне" / "Общий доступ" / "Shared").
// Файли тільки додаємо: якщо такий вже є, натискаємо "Зберегти обидва".
import path from 'path';
import type { Page } from 'playwright';
import { files } from './selectors';
import type { Log } from './connection';
import { runSteps } from './snapshot';
import { inAnyFrame } from './frames';
import { openTeam } from './teamsList';

export async function uploadToTeam(page: Page, teamName: string, filePaths: string[], log: Log, debugFile: string): Promise<void> {
  await runSteps(page, debugFile, log, async step => {
    step('відкрити команду');
    await openTeam(page, teamName);

    step('відкрити вкладку з файлами');
    await files.tab(page).click({ timeout: 15_000 });

    step('натиснути "Створити або передати"');
    // чекаємо вікно вибору файлу ще до кліку, щоб його не пропустити.
    // Вікно Windows при цьому не відкривається, файли підставляє Playwright
    const chooser = page.waitForEvent('filechooser', { timeout: 20_000 });
    await (await inAnyFrame(page, files.uploadButton, 20_000)).click();

    step('обрати в меню "Передавання файлів"');
    await (await inAnyFrame(page, files.uploadFilesItem, 10_000)).click();

    step('обрати файли');
    await (await chooser).setFiles(filePaths);

    // Якщо файли з такими назвами вже є, на кожен може з'явитись вікно "Зберегти обидва".
    // Тиснемо, поки воно з'являється (а може і не з'явитись жодного разу)
    for (let i = 0; i < filePaths.length; i++) {
      const keepBoth = await inAnyFrame(page, files.keepBoth, 3_000).catch(() => null);
      if (!keepBoth) break;
      await keepBoth.click().catch(() => {}); // вікно могло вже закритись
    }

    for (const [i, file] of filePaths.entries()) {
      step(`дочекатися завантаження ${i + 1}/${filePaths.length}: ${path.basename(file)}`);
      await inAnyFrame(page, scope => files.fileRow(scope, path.parse(file).name), 60_000);
    }
  });
}
