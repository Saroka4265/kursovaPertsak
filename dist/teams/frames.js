"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inAnyFrame = inAnyFrame;
async function inAnyFrame(page, find, timeout) {
    const deadline = Date.now() + timeout;
    for (;;) {
        for (const frame of page.frames()) {
            const element = find(frame);
            if (await element.isVisible().catch(() => false))
                return element;
        }
        if (Date.now() > deadline)
            throw new Error(`елемент не з'явився за ${timeout / 1000} с`);
        await page.waitForTimeout(500);
    }
}
