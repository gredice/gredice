import { expect } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';

/** The version of the record that `playwright/recordServerMock.ts` starts with. */
export const loadedVersion = '2026-12-26T09:00:00.125Z';

export type Save = {
    name: string;
    values: Record<string, unknown>;
    version: string | null;
};

/** Sets or removes (`null`) what the server in `recordServerMock.ts` does. */
export function setServer(page: Page, values: Record<string, string | null>) {
    return page.evaluate((values) => {
        for (const [name, value] of Object.entries(values)) {
            if (value === null) {
                document.documentElement.removeAttribute(`data-${name}`);
            } else {
                document.documentElement.setAttribute(`data-${name}`, value);
            }
        }
    }, values);
}

export function savesOf(page: Page) {
    return page.evaluate<Save[]>(() =>
        JSON.parse(document.documentElement.dataset.saves ?? '[]'),
    );
}

/** Longer than an open editor waits before it saves by itself. */
export function waitPastAutosave(page: Page) {
    return page.waitForTimeout(1000);
}

/** Follows a menu link and gives the questions it met. */
export async function askedOnLeaving(
    page: Page,
    answer: 'stay' | 'leave' = 'stay',
) {
    const questions: string[] = [];
    page.once('dialog', async (dialog) => {
        questions.push(dialog.message());
        await (answer === 'stay' ? dialog.dismiss() : dialog.accept());
    });
    // An open panel can cover the link, as it covers the menu on a phone.
    await page
        .getByRole('link', { name: 'Zalihe', exact: true })
        .dispatchEvent('click');
    return questions;
}

/** Whether closing or reloading the tab at this moment asks first. */
export function asksOnClosing(page: Page) {
    return page.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
    });
}

/** In view and not behind something else, such as a panel on a phone. */
export async function expectOnTop(locator: Locator) {
    await expect(locator).toBeInViewport({ ratio: 1 });
    await expect
        .poll(() =>
            locator.evaluate((element) => {
                const { x, y, width, height } = element.getBoundingClientRect();
                return element.contains(
                    document.elementFromPoint(x + width / 2, y + height / 2),
                );
            }),
        )
        .toBe(true);
}
