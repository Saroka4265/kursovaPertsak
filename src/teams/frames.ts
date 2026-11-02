// Частина Teams відкривається у вбудованих сторінках (iframe), наприклад вкладка "Общий доступ".
// Звичайний пошук їх не бачить, тому перебираємо всі фрейми.
import type { Page, Frame, Locator } from 'playwright';

export async function inAnyFrame(page: Page, find: (scope: Frame) => Locator, timeout: number): Promise<Locator> {
  const deadline = Date.now() + timeout;
  for (;;) {
    for (const frame of page.frames()) {
      const element = find(frame);
      if (await element.isVisible().catch(() => false)) return element;
    }
    if (Date.now() > deadline) throw new Error(`елемент не з'явився за ${timeout / 1000} с`);
    await page.waitForTimeout(500);
  }
}
