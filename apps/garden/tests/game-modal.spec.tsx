import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import {
    GameModalInitialFocusFixture,
    GameModalMountedOpenFixture,
    GameModalTitleFixture,
} from './GameModalFixture';
import { settleMotion } from './motionTestSupport';

type Box = { bottom: number; left: number; right: number; top: number };

const themes = ['light', 'dark'] as const;

async function applyTheme(page: Page, theme: (typeof themes)[number]) {
    // Boxes are read at rest, without the open zoom or slide.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (theme === 'dark') {
        await page.evaluate(() =>
            document.documentElement.classList.add('dark'),
        );
    }
}

async function expectTheme(page: Page, theme: (typeof themes)[number]) {
    const html = page.locator('html');
    if (theme === 'dark') {
        await expect(html).toHaveClass(/\bdark\b/);
    } else {
        await expect(html).not.toHaveClass(/\bdark\b/);
    }
}

/** Waits until the dialog or sheet has finished opening. */
async function openedDialog(page: Page, name: string) {
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-starting-style');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    return dialog;
}

function intersects(a: Box, b: Box) {
    return (
        a.left < b.right &&
        b.left < a.right &&
        a.top < b.bottom &&
        b.top < a.bottom
    );
}

async function boxOf(locator: Locator): Promise<Box> {
    return locator.evaluate((element) => {
        const { bottom, left, right, top } = element.getBoundingClientRect();
        return { bottom, left, right, top };
    });
}

const focusLayouts = [
    { height: 900, kind: 'dialog', name: 'desktop', width: 1280 },
    { height: 740, kind: 'sheet', name: 'phone', width: 360 },
] as const;

for (const theme of themes) {
    for (const layout of focusLayouts) {
        test(`initialFocus moves focus to the named control of the ${layout.kind} on ${layout.name} in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({
                height: layout.height,
                width: layout.width,
            });
            const propWarnings: string[] = [];
            page.on('console', (message) => {
                if (/initialFocus/iu.test(message.text())) {
                    propWarnings.push(message.text());
                }
            });
            await applyTheme(page, theme);
            await mount(<GameModalInitialFocusFixture focusSave />);
            await expectTheme(page, theme);

            await page.getByRole('button', { name: 'Otvori bilješku' }).click();
            const dialog = await openedDialog(page, 'Bilješka o gredici');
            await expect(
                page.locator(
                    `[data-modal-backdrop="${layout.kind === 'sheet' ? 'mobile' : 'desktop'}"]`,
                ),
            ).toHaveCount(1);

            await expect(
                dialog.getByRole('button', { name: 'Spremi bilješku' }),
            ).toBeFocused();
            // The option is a prop of the popup, never a DOM attribute.
            await expect(dialog).not.toHaveAttribute('initialfocus');
            await expect(page.locator('[initialfocus]')).toHaveCount(0);
            expect(propWarnings).toEqual([]);
        });

        test(`without initialFocus the ${layout.kind} on ${layout.name} keeps its default focus in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({
                height: layout.height,
                width: layout.width,
            });
            await applyTheme(page, theme);
            await mount(<GameModalInitialFocusFixture focusSave={false} />);
            await expectTheme(page, theme);

            await page.getByRole('button', { name: 'Otvori bilješku' }).click();
            const dialog = await openedDialog(page, 'Bilješka o gredici');

            if (layout.kind === 'sheet') {
                // The sheet focuses itself, so no keyboard opens on phones.
                await expect(dialog).toBeFocused();
            } else {
                // The dialog focuses its first tabbable control.
                await expect(dialog.getByLabel('Bilješka')).toBeFocused();
            }
        });
    }
}

const titleLayouts = [
    { height: 720, name: 'phone', width: 320 },
    { height: 900, name: 'tablet', width: 768 },
    { height: 900, name: 'desktop', width: 1280 },
] as const;

const longTitles = [
    {
        name: 'long sentence',
        title: 'Povijest vlažnosti tla za podignutu gredicu broj dvanaest uz južnu ogradu',
    },
    {
        name: 'single long word',
        title: 'Prijestolonasljednikovičičinimamikroklimatskog',
    },
] as const;

async function measureHeader(dialog: Locator) {
    const heading = dialog.locator('h2:not(.sr-only)');
    await expect(heading).toBeVisible();
    const title = await heading.evaluate((element) => {
        const style = getComputedStyle(element);
        const range = document.createRange();
        range.selectNodeContents(element);
        const lineRects = Array.from(range.getClientRects()).filter(
            (rect) => rect.width > 0,
        );
        const lineTops = new Set(lineRects.map((rect) => Math.round(rect.top)));
        // A line's glyph box is taller than its line box when the font's
        // ascent and descent add up to more than the line height (Noto
        // Sans at 24/32 px), so trim that overshoot and compare the line
        // boxes with the heading.
        const lineHeight = Number.parseFloat(style.lineHeight);
        const overshoot = (rect: DOMRect) =>
            Number.isFinite(lineHeight)
                ? Math.max(0, (rect.height - lineHeight) / 2)
                : 0;
        const glyphs = range.getBoundingClientRect();
        const firstLine = lineRects[0];
        const lastLine = lineRects[lineRects.length - 1];
        const text = {
            bottom: lastLine
                ? lastLine.bottom - overshoot(lastLine)
                : glyphs.bottom,
            left: glyphs.left,
            right: glyphs.right,
            top: firstLine ? firstLine.top + overshoot(firstLine) : glyphs.top,
        };
        // Words split across lines, which only a word too long for the
        // column should be.
        const splitWords: string[] = [];
        const textNode = element.firstChild;
        for (const word of (element.textContent ?? '').matchAll(/\S+/gu)) {
            if (!textNode || word.index === undefined) {
                break;
            }
            const wordRange = document.createRange();
            wordRange.setStart(textNode, word.index);
            wordRange.setEnd(textNode, word.index + word[0].length);
            const wordLineTops = new Set(
                Array.from(wordRange.getClientRects())
                    .filter((rect) => rect.width > 0)
                    .map((rect) => Math.round(rect.top)),
            );
            if (wordLineTops.size > 1) {
                splitWords.push(word[0]);
            }
        }
        // Ancestors up to the popup that clip their content and do not
        // hold the whole text, e.g. a fixed-height header.
        const clippingAncestors: string[] = [];
        const popup = element.closest('[role="dialog"]');
        for (
            let parent = element.parentElement;
            parent && popup?.contains(parent);
            parent = parent.parentElement
        ) {
            const parentStyle = getComputedStyle(parent);
            if (
                parentStyle.overflowX === 'visible' &&
                parentStyle.overflowY === 'visible'
            ) {
                continue;
            }
            const box = parent.getBoundingClientRect();
            if (
                text.top < box.top - 0.5 ||
                text.bottom > box.bottom + 0.5 ||
                text.left < box.left - 0.5 ||
                text.right > box.right + 0.5
            ) {
                clippingAncestors.push(parent.className);
            }
        }
        return {
            clientHeight: element.clientHeight,
            clientWidth: element.clientWidth,
            clippingAncestors,
            lineClamp: style.getPropertyValue('-webkit-line-clamp'),
            lines: lineTops.size,
            scrollHeight: element.scrollHeight,
            scrollWidth: element.scrollWidth,
            splitWords,
            text: {
                bottom: text.bottom,
                left: text.left,
                right: text.right,
                top: text.top,
            },
            textContent: element.textContent,
            textOverflow: style.textOverflow,
            whiteSpace: style.whiteSpace,
        };
    });
    const overflow = await dialog.evaluate((element) => {
        const content = element.querySelector('[data-modal-scroll-content]');
        return {
            content: content
                ? content.scrollWidth - content.clientWidth
                : undefined,
            popup: element.scrollWidth - element.clientWidth,
        };
    });
    const corners = [
        ...(await dialog.getByRole('button', { name: 'Zatvori' }).all()),
        ...(await dialog.locator('[data-game-modal-help]').all()),
    ];

    return {
        cornerBoxes: await Promise.all(corners.map((corner) => boxOf(corner))),
        description: await boxOf(dialog.getByText('Zadnjih sedam dana')),
        heading: await boxOf(heading),
        medallion: await boxOf(dialog.locator('[data-game-medallion]')),
        overflow,
        popup: await boxOf(dialog),
        title,
    };
}

type Header = Awaited<ReturnType<typeof measureHeader>>;

/**
 * The whole title shows: no ellipsis or line clamp, nothing clipped
 * sideways or below, and every line of text inside the heading box, so
 * the line count is a count of visible lines.
 */
function expectWholeTitle(header: Header, title: string) {
    expect(header.title.textContent).toBe(title);
    expect(header.title.textOverflow).not.toBe('ellipsis');
    expect(header.title.whiteSpace).not.toBe('nowrap');
    expect(header.title.lineClamp).toBe('none');
    expect(header.title.scrollWidth).toBeLessThanOrEqual(
        header.title.clientWidth,
    );
    expect(header.title.scrollHeight).toBeLessThanOrEqual(
        header.title.clientHeight,
    );
    expect(header.title.text.left).toBeGreaterThanOrEqual(
        header.heading.left - 0.5,
    );
    expect(header.title.text.right).toBeLessThanOrEqual(
        header.heading.right + 0.5,
    );
    expect(header.title.text.top).toBeGreaterThanOrEqual(
        header.heading.top - 0.5,
    );
    expect(header.title.text.bottom).toBeLessThanOrEqual(
        header.heading.bottom + 0.5,
    );
    expect(header.title.clippingAncestors).toEqual([]);
}

for (const theme of themes) {
    for (const layout of titleLayouts) {
        for (const withHelp of [false, true]) {
            const helpName = withHelp ? 'with help' : 'without help';

            for (const { name, title } of longTitles) {
                test(`a ${name} title wraps in full beside the corner medallions on ${layout.name} ${helpName} in the ${theme} theme`, async ({
                    mount,
                    page,
                }) => {
                    await page.setViewportSize({
                        height: layout.height,
                        width: layout.width,
                    });
                    await applyTheme(page, theme);
                    await mount(
                        <GameModalTitleFixture
                            title={title}
                            withHelp={withHelp}
                        />,
                    );
                    await expectTheme(page, theme);

                    const dialog = await openedDialog(page, title);
                    const header = await measureHeader(dialog);
                    const isPhone = layout.width < 768;
                    // The desktop dialog has the close medallion, and the
                    // help medallion when there is help; the phone sheet
                    // only the help medallion.
                    expect(header.cornerBoxes).toHaveLength(
                        (isPhone ? 0 : 1) + (withHelp ? 1 : 0),
                    );

                    // The whole title shows, on more than one line, and
                    // only a word too long for the column breaks.
                    expectWholeTitle(header, title);
                    expect(header.title.lines).toBeGreaterThan(1);
                    if (name === 'long sentence') {
                        expect(header.title.splitWords).toEqual([]);
                    }

                    // Neither the title nor its text runs under a corner
                    // medallion.
                    for (const corner of header.cornerBoxes) {
                        expect(intersects(header.heading, corner)).toBe(false);
                        expect(intersects(header.title.text, corner)).toBe(
                            false,
                        );
                    }

                    // The heading sits beside the icon medallion and above
                    // the description.
                    expect(header.medallion.right).toBeLessThanOrEqual(
                        header.heading.left,
                    );
                    expect(header.description.top).toBeGreaterThanOrEqual(
                        header.heading.bottom - 0.5,
                    );
                    expect(header.heading.right).toBeLessThanOrEqual(
                        header.popup.right,
                    );

                    // The card does not scroll sideways.
                    expect(header.overflow.popup).toBeLessThanOrEqual(0);
                    if (header.overflow.content !== undefined) {
                        expect(header.overflow.content).toBeLessThanOrEqual(0);
                    }
                });
            }

            test(`a short title stays on one line on ${layout.name} ${helpName} in the ${theme} theme`, async ({
                mount,
                page,
            }) => {
                await page.setViewportSize({
                    height: layout.height,
                    width: layout.width,
                });
                await applyTheme(page, theme);
                await mount(
                    <GameModalTitleFixture
                        title="Vlažnost tla"
                        withHelp={withHelp}
                    />,
                );
                await expectTheme(page, theme);

                const dialog = await openedDialog(page, 'Vlažnost tla');
                const header = await measureHeader(dialog);

                expectWholeTitle(header, 'Vlažnost tla');
                expect(header.title.lines).toBe(1);
                for (const corner of header.cornerBoxes) {
                    expect(intersects(header.heading, corner)).toBe(false);
                }
                expect(header.overflow.popup).toBeLessThanOrEqual(0);
            });
        }

        const { title } = longTitles[0];
        test(`a long title and a header action share the header without breaking words on ${layout.name} with help in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({
                height: layout.height,
                width: layout.width,
            });
            await applyTheme(page, theme);
            await mount(
                <GameModalTitleFixture title={title} withAction withHelp />,
            );
            await expectTheme(page, theme);

            const dialog = await openedDialog(page, title);
            const header = await measureHeader(dialog);
            const action = await boxOf(
                dialog.getByRole('button', { name: 'Osvježi' }),
            );

            expectWholeTitle(header, title);
            expect(header.title.lines).toBeGreaterThan(1);
            expect(header.title.splitWords).toEqual([]);

            // On phones the action drops below the title and description;
            // wider, it stays to the right of the title. Either way it is
            // clear of the icon medallion and the corner medallions, inside
            // the card.
            if (layout.width < 768) {
                expect(action.top).toBeGreaterThanOrEqual(
                    header.description.bottom - 0.5,
                );
            } else {
                expect(action.left).toBeGreaterThanOrEqual(
                    header.heading.right,
                );
            }
            for (const box of [
                header.heading,
                header.title.text,
                header.medallion,
                ...header.cornerBoxes,
            ]) {
                expect(intersects(action, box)).toBe(false);
            }
            expect(action.right).toBeLessThanOrEqual(header.popup.right);
            expect(header.overflow.popup).toBeLessThanOrEqual(0);
            if (header.overflow.content !== undefined) {
                expect(header.overflow.content).toBeLessThanOrEqual(0);
            }
        });
    }
}

const mountedOpenLayouts = [
    { frameless: false, height: 900, name: 'desktop', width: 1280 },
    { frameless: true, height: 900, name: 'desktop', width: 1280 },
    { frameless: true, height: 740, name: 'phone', width: 360 },
] as const;

for (const layout of mountedOpenLayouts) {
    const kind = layout.frameless ? 'frameless dialog' : 'dialog';
    test(`a ${kind} that mounts open still plays its entrance on ${layout.name}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({
            height: layout.height,
            width: layout.width,
        });
        // Record every element that is given its starting style, from
        // before the modal mounts.
        await page.evaluate(() => {
            const started = new Set<string>();
            Reflect.set(window, '__startedModalParts', started);
            function note(element: Element) {
                if (
                    !(element instanceof HTMLElement) ||
                    !element.hasAttribute('data-starting-style')
                ) {
                    return;
                }
                if (element.dataset.modalSurface) {
                    started.add(element.dataset.modalSurface);
                }
                if (element.dataset.modalBackdrop) started.add('backdrop');
            }
            new MutationObserver((records) => {
                for (const record of records) {
                    if (record.target instanceof Element) note(record.target);
                    for (const node of record.addedNodes) {
                        if (!(node instanceof Element)) continue;
                        note(node);
                        for (const element of node.querySelectorAll(
                            '[data-starting-style]',
                        )) {
                            note(element);
                        }
                    }
                }
            }).observe(document.body, {
                attributeFilter: ['data-starting-style'],
                attributes: true,
                childList: true,
                subtree: true,
            });
        });
        await mount(
            <GameModalMountedOpenFixture frameless={layout.frameless} />,
        );

        const dialog = await openedDialog(page, 'Poklon iz vrta');
        const started = await page.evaluate(() => {
            const parts = Reflect.get(window, '__startedModalParts');
            return parts instanceof Set ? [...parts].sort() : [];
        });
        // The card and the dim behind it both start from their starting
        // style, so they grow and fade in instead of being there at once.
        expect(started).toEqual(['backdrop', 'dialog']);
        await settleMotion(dialog);
        await expect(dialog).toHaveCSS('opacity', '1');
        await expect(dialog).toHaveCSS('scale', 'none');
    });
}
