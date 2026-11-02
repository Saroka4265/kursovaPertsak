// Якщо щось не знайшлось, зберігаємо у файл список елементів сторінки (роль і назва).
// По ньому потім видно, як виправити selectors.ts. Cookies і паролів там немає.
import fs from 'fs';
import type { Page } from 'playwright';
import type { Log } from './connection';

export async function saveSnapshot(page: Page, file: string, log: Log): Promise<void> {
  try {
    const parts: string[] = [];
    for (const frame of page.frames()) {
      const snapshot = await frame.locator('body').ariaSnapshot({ timeout: 5_000 }).catch(() => '');
      if (snapshot) parts.push(`===== ${frame.url().slice(0, 120)} =====\n${snapshot}`);
    }
    fs.writeFileSync(file, parts.join('\n\n'), 'utf8');
    log(`Знімок сторінки збережено: ${file}`);
  } catch {
    // не вийшло, то й не треба
  }
}

// Виконує дії по кроках. Перед кожним кроком викликаємо step('назва'),
// і якщо щось впаде, в помилці буде видно, на якому кроці, а сторінка збережеться у debugFile
export async function runSteps(
  page: Page,
  debugFile: string,
  log: Log,
  actions: (step: (name: string) => void) => Promise<void>,
): Promise<void> {
  let current = '';
  try {
    await actions(name => (current = name));
  } catch (err) {
    await saveSnapshot(page, debugFile, log);
    const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new Error(`крок "${current}": ${msg}`);
  }
}
