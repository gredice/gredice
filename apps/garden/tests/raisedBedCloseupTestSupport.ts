import { expect } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { settleMotion } from './motionTestSupport';
import { raisedBedCloseupFixtureImageOrigin } from './raisedBedCloseupFixtureData';

const plantPictures: Record<string, string> = {
    artichoke: '🌵',
    basil: '🌿',
    broccoli: '🥦',
    cabbage: '🥬',
    carrot: '🥕',
    garlic: '🧄',
    onion: '🧅',
    sage: '🍃',
};

const emptyPicture =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';

function plantPicture(url: string) {
    const name = /\/plants\/([a-z]+)\.svg/u.exec(url)?.[1] ?? '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text x="32" y="50" font-size="48" text-anchor="middle">${plantPictures[name] ?? '🌱'}</text></svg>`;
}

/**
 * Waits until the close-up has finished arriving: the fields pop in, the
 * title slides down and the action bar rises when it opens, so their boxes
 * settle only after those entrances.
 */
export async function waitForRaisedBedCloseupEntrance(page: Page) {
    await settleMotion(page.locator('[data-raised-bed-closeup-hud]'));
}

/**
 * Serves the fixture's plant pictures and answers every other request to
 * the garden API with "not found", so the close-up never reaches a server.
 */
export async function routeRaisedBedCloseupRequests(page: Page) {
    await page.route('**/api/**', (route) =>
        route.fulfill({ json: { error: 'not found' }, status: 404 }),
    );
    await page.route(`${raisedBedCloseupFixtureImageOrigin}/**`, (route) =>
        route.fulfill({
            body: plantPicture(route.request().url()),
            contentType: 'image/svg+xml',
        }),
    );
    await page.route('**/_next/image**', (route) => {
        const requestUrl = new URL(route.request().url());
        const source = requestUrl.searchParams.get('url') ?? '';
        if (source.startsWith(raisedBedCloseupFixtureImageOrigin)) {
            return route.fulfill({
                body: plantPicture(source),
                contentType: 'image/svg+xml',
            });
        }
        if (source.startsWith('/')) {
            // A bundled picture: the component-test server has no image
            // optimizer, so serve the file itself.
            return route.continue({
                url: new URL(source, requestUrl.origin).toString(),
            });
        }
        // Catalogue pictures live on the public site; the close-up hides
        // the tray that shows them.
        return route.fulfill({
            body: emptyPicture,
            contentType: 'image/svg+xml',
        });
    });
}

/**
 * Waits until the camera has stopped over the bed and the close-up HUD,
 * which fades in after it, is fully shown.
 */
export async function waitForRaisedBedCloseup(page: Page) {
    await expect(
        page.locator('[data-closeup-camera-settled="true"]'),
    ).toBeAttached({ timeout: 60_000 });
    await expect(page.locator('[data-raised-bed-field-grid]')).toHaveCSS(
        'opacity',
        '1',
    );
    await expect
        .poll(
            () =>
                page.evaluate(() => {
                    const grid = document.querySelector(
                        '[data-raised-bed-field-grid]',
                    );
                    return grid?.checkVisibility({ opacityProperty: true })
                        ? Number(
                              getComputedStyle(grid.parentElement ?? grid)
                                  .opacity,
                          )
                        : 0;
                }),
            { timeout: 30_000 },
        )
        .toBe(1);
}

export type CloseupBox = {
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    /** The HUD card the piece sits in, if any. */
    card: string | null;
    /** A tap on its middle reaches it: nothing else is drawn over it. */
    reachable: boolean;
};

export type CloseupBoxes = {
    /** The cream cards: the title, the action bar and quick sowing. */
    cards: CloseupBox[];
    /** Everything that can be tapped, other than the fields. */
    controls: CloseupBox[];
    tiles: CloseupBox[];
    viewport: { width: number; height: number };
};

/**
 * The boxes of the close-up's field tiles, of every HUD control that is
 * shown and can be tapped, and of the cards they sit in, in viewport
 * pixels.
 */
export async function readRaisedBedCloseupBoxes(
    page: Page,
): Promise<CloseupBoxes> {
    return page.evaluate(() => {
        const cardSelectors: Record<string, string> = {
            'action bar': '[data-raised-bed-action-bar]',
            'quick sowing': '[data-quick-sowing-recommendations]',
            title: '[data-raised-bed-title-cluster]',
        };

        function isShown(element: Element) {
            if (!(element instanceof HTMLElement)) return false;
            if (element.closest('[inert]')) return false;
            // Also false under a hidden or transparent ancestor.
            return element.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
            });
        }

        function cardOf(element: Element) {
            for (const [name, selector] of Object.entries(cardSelectors)) {
                if (element.closest(selector)) return name;
            }
            return null;
        }

        function toBox(element: Element, name: string) {
            const rect = element.getBoundingClientRect();
            const hit = document.elementFromPoint(
                rect.x + rect.width / 2,
                rect.y + rect.height / 2,
            );
            return {
                card: cardOf(element),
                height: rect.height,
                name,
                reachable: hit !== null && element.contains(hit),
                width: rect.width,
                x: rect.x,
                y: rect.y,
            };
        }

        const label = (element: Element) =>
            element.getAttribute('aria-label') ??
            element.getAttribute('title') ??
            element.textContent?.trim() ??
            element.tagName.toLowerCase();

        const controlSelector = [
            '[data-raised-bed-closeup-hud] button',
            'button[title="Pitaj Suncokreta o ovoj gredici"]',
            '[data-raised-bed-title-cluster] button',
            '[data-raised-bed-action-bar] button',
            '[data-quick-sowing-recommendations] button',
            '[data-game-hud-top-left] button',
            '[data-game-hud-top-left] a',
            '[data-game-hud-top-right] button',
            '[data-game-hud-top-right] a',
        ].join(', ');
        const controls = Array.from(
            new Set(document.querySelectorAll(controlSelector)),
        )
            // The fields and the badges on them are not HUD controls.
            .filter(
                (element) => !element.closest('[data-raised-bed-field-grid]'),
            )
            .filter(isShown)
            .map((element) => toBox(element, label(element)))
            .filter((box) => box.width > 0 && box.height > 0);
        const layerControls = Array.from(
            document.querySelectorAll('[data-raised-bed-layer-control]'),
        )
            .filter(isShown)
            .map((element) => toBox(element, label(element)));

        return {
            cards: Object.entries(cardSelectors).flatMap(([name, selector]) =>
                Array.from(document.querySelectorAll(selector))
                    .filter(isShown)
                    .map((element) => toBox(element, name)),
            ),
            controls: [...controls, ...layerControls],
            tiles: Array.from(
                document.querySelectorAll(
                    '[data-raised-bed-field-grid] [data-field-appearance]',
                ),
            )
                .filter(isShown)
                .map((element) =>
                    toBox(
                        element,
                        `field ${
                            element.querySelector(
                                '[data-raised-bed-field-position-label]',
                            )?.textContent ?? '?'
                        }`,
                    ),
                ),
            viewport: { height: window.innerHeight, width: window.innerWidth },
        };
    });
}

function boxesOverlap(a: CloseupBox, b: CloseupBox, tolerance = 0.5) {
    return (
        a.x + a.width - tolerance > b.x &&
        b.x + b.width - tolerance > a.x &&
        a.y + a.height - tolerance > b.y &&
        b.y + b.height - tolerance > a.y
    );
}

/**
 * What is wrong with a close-up layout, as readable lines: pieces that
 * cover each other, run off the screen or cannot be tapped. Empty when
 * every field and control is clear.
 */
export function findRaisedBedCloseupLayoutProblems({
    cards,
    controls,
    tiles,
    viewport,
}: CloseupBoxes) {
    const problems: string[] = [];
    const overlaps = (first: CloseupBox[], second: CloseupBox[]) => {
        for (const a of first) {
            for (const b of second) {
                if (a === b || !boxesOverlap(a, b)) continue;
                // A control sits in its own card.
                if (a.card === b.name || b.card === a.name) continue;
                problems.push(`${a.name} covers ${b.name}`);
            }
        }
    };
    overlaps([...cards, ...controls], tiles);
    overlaps(cards, controls);
    for (const [index, card] of cards.entries()) {
        overlaps([card], cards.slice(index + 1));
    }
    for (const [index, control] of controls.entries()) {
        overlaps([control], controls.slice(index + 1));
    }

    for (const box of [...cards, ...controls, ...tiles]) {
        if (
            box.x < -0.5 ||
            box.y < -0.5 ||
            box.x + box.width > viewport.width + 0.5 ||
            box.y + box.height > viewport.height + 0.5
        ) {
            problems.push(`${box.name} runs off the screen`);
        }
    }
    for (const box of [...controls, ...tiles]) {
        if (!box.reachable) {
            problems.push(`${box.name} cannot be tapped`);
        }
    }

    return problems;
}

/** How the close-up is framed, from the fixture's probe. */
export async function readRaisedBedCloseupFrame(page: Page) {
    return page.locator('[data-closeup-frame-scale]').evaluate((probe) => {
        const read = (name: string) => {
            const value = probe.getAttribute(name);
            return value === null ? null : Number(value);
        };
        return {
            bedOffsetX: read('data-closeup-bed-offset-x'),
            bedOffsetY: read('data-closeup-bed-offset-y'),
            cameraZoom: read('data-closeup-camera-zoom'),
            offsetX: read('data-closeup-frame-offset-x'),
            offsetY: read('data-closeup-frame-offset-y'),
            scale: read('data-closeup-frame-scale'),
        };
    });
}
