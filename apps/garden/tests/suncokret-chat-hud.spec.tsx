import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { settleMotion } from './motionTestSupport';
import { SuncokretChatHudStory } from './SuncokretChatHudStory';

const MOBILE_VIEWPORT = { width: 390, height: 844 };

const statusResponse = {
    enabled: true,
    debugEnabled: false,
    model: { id: 'openai/gpt-5.5', label: 'GPT-5.5' },
    limit: {
        retryAt: '2026-07-11T00:00:00.000Z',
        blockedReason: null,
        trialChatDaysUsed: 1,
        trialChatDaysLimit: 3,
    },
    usage: {
        day: { usedPercent: 12.5, remainingPercent: 87.5 },
        week: { usedPercent: 4, remainingPercent: 96 },
        liveOutputPercentPerToken: { day: 0.01, week: 0.002 },
    },
};

function uiMessageStream(chunks: Record<string, unknown>[], done = true) {
    const data = chunks
        .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
        .join('');
    return done ? `${data}data: [DONE]\n\n` : data;
}

function requestRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value))
        : null;
}

async function mockSuncokretRoutes(
    page: Page,
    status: typeof statusResponse = statusResponse,
    paginateConversations = false,
) {
    page.on('pageerror', (error) => console.error(error));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            console.error(message.text());
        }
    });
    await page.route('**/api/ai/suncokret/status**', (route) =>
        route.fulfill({ json: status }),
    );
    await page.route('**/api/ai/suncokret/models**', (route) =>
        route.fulfill({
            json: {
                models: [
                    { id: 'openai/gpt-5.5', label: 'GPT-5.5' },
                    { id: 'anthropic/claude-4', label: 'Claude 4' },
                ],
            },
        }),
    );
    await page.route('**/api/ai/suncokret/conversations?*', (route) => {
        const nextPage =
            new URL(route.request().url()).searchParams.get('cursor') ===
            'older';
        return route.fulfill({
            json: {
                nextCursor: paginateConversations && !nextPage ? 'older' : null,
                items: [
                    {
                        id: nextPage ? 'conversation-older' : 'conversation-1',
                        title: nextPage
                            ? 'Planiranje sjetve'
                            : 'Priprema vrta za kišu',
                        model: 'openai/gpt-5.5',
                        gardenId: 1,
                        raisedBedId: null,
                        createdAt: '2026-07-01T09:00:00.000Z',
                        lastMessageAt: '2026-07-01T09:05:00.000Z',
                    },
                ],
            },
        });
    });
    await page.route(
        '**/api/ai/suncokret/conversations/conversation-1?*',
        (route) =>
            route.fulfill({
                json: {
                    conversation: {
                        id: 'conversation-1',
                        title: 'Priprema vrta za kišu',
                        model: 'openai/gpt-5.5',
                        gardenId: 1,
                        raisedBedId: null,
                        createdAt: '2026-07-01T09:00:00.000Z',
                        lastMessageAt: '2026-07-01T09:05:00.000Z',
                        messages: [
                            {
                                id: 'user-history-1',
                                role: 'user',
                                parts: [
                                    {
                                        type: 'text',
                                        text: 'Kako pripremiti vrt za kišu?',
                                    },
                                ],
                            },
                            {
                                id: 'assistant-history-1',
                                role: 'assistant',
                                parts: [
                                    {
                                        type: 'tool-presentRecommendations',
                                        toolCallId: 'recommendations-1',
                                        state: 'output-available',
                                        input: {
                                            recommendations: [
                                                {
                                                    kind: 'operation',
                                                    operationId: 77,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                },
                                                {
                                                    kind: 'operation',
                                                    operationId: 569,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                    scheduledDate: '2026-08-12',
                                                },
                                                {
                                                    kind: 'sowing',
                                                    plantSortId: 102,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                    positionIndex: 0,
                                                },
                                            ],
                                        },
                                        output: {
                                            recommendations: [
                                                {
                                                    kind: 'operation',
                                                    operationId: 77,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                },
                                                {
                                                    kind: 'operation',
                                                    operationId: 569,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                    scheduledDate: '2026-08-12',
                                                },
                                                {
                                                    kind: 'sowing',
                                                    plantSortId: 102,
                                                    gardenId: 1,
                                                    raisedBedId: 11,
                                                    positionIndex: 0,
                                                },
                                            ],
                                        },
                                    },
                                    {
                                        type: 'text',
                                        text: [
                                            'Provjeri odvodnju i zaštiti osjetljive biljke.',
                                            'Prije kiše pregledaj rubove svake gredice, ukloni sve što usporava otjecanje vode i učvrsti više biljke koje bi vjetar mogao polegnuti.',
                                            'Nakon kiše pričekaj da se površina tla malo prosuši pa provjeri zadržava li se voda uz stabljike. Nemoj dodatno zalijevati dok je zemlja još vlažna.',
                                            'Predlažem i ove korake:',
                                        ].join('\n\n'),
                                    },
                                ],
                            },
                        ],
                    },
                },
            }),
    );
}

test('production chat hides developer controls and shows visual usage', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let modelRequests = 0;
    page.on('request', (request) => {
        if (request.url().includes('/api/ai/suncokret/models')) {
            modelRequests += 1;
        }
    });

    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();

    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toBeVisible();
    await expect(chat).toContainText('Razgovor za Aleksov vrt');
    await expect(chat).not.toContainText('12,5% iskorišteno');
    await page.getByRole('button', { name: /Preostala AI upotreba/ }).click();
    const usage = page.locator('[data-suncokret-usage]');
    await expect(usage).toContainText('Zadnja 24 sata');
    await expect(usage).toContainText('Ovaj tjedan');
    await expect(usage).toContainText('87,5% preostalo');
    await expect(usage).toContainText('96% preostalo');
    await expect(usage).not.toContainText('iskorišteno');
    const usagePopper = page.locator('[data-suncokret-usage-popper]');
    await expect(usagePopper).toHaveCSS('z-index', '70');
    await expect
        .poll(() =>
            usage.evaluate((element) => {
                const bounds = element.getBoundingClientRect();
                const topElement = document.elementFromPoint(
                    bounds.left + bounds.width / 2,
                    bounds.top + bounds.height / 2,
                );

                return topElement === element || element.contains(topElement);
            }),
        )
        .toBe(true);
    await expect(chat).not.toContainText('USD');
    await expect(chat).not.toContainText('token');
    await expect(chat).not.toContainText('AI vrtni pomoćnik');
    await expect(page.getByLabel('AI model')).toHaveCount(0);
    expect(modelRequests).toBe(0);
    // A cream game card with the thick bottom rim, opened from the
    // sunflower mascot medallion.
    await expect(chat).toHaveCSS('border-bottom-width', '6px');
    await expect(
        page.locator(
            '[data-suncokret-hud-trigger] [data-game-medallion][data-tone="sunflower"]',
        ),
    ).toBeVisible();
    await expect(
        page.locator('[data-suncokret-placement="anchored"]'),
    ).toBeVisible();
});

test.describe('returning growers', () => {
    for (const { returnVisit, greeting, destination } of [
        {
            returnVisit: 'completed',
            greeting:
                /Zalijevanje je završeno · Sunčano Sunce.*Pogledaj gredicu/u,
            destination: 'Sunčano Sunce / 11 / 2 / diary',
        },
        {
            returnVisit: 'completed-bed',
            greeting:
                /Zalijevanje je završeno · Sunčano Sunce.*Pogledaj gredicu/u,
            destination: 'Sunčano Sunce / 11 / diary',
        },
        {
            returnVisit: 'harvest',
            greeting: /Sunčano Sunce · Spremno za berbu.*Otvori polje/u,
            destination: 'Sunčano Sunce / 11 / 2',
        },
        {
            returnVisit: 'scheduled',
            greeting:
                /Sunčano Sunce · Planirani posjet 3\. srpnja.*Pogledaj gredicu/u,
            destination: 'Sunčano Sunce / 11',
        },
    ] as const) {
        test(`opens the garden destination from the ${returnVisit} greeting`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize(MOBILE_VIEWPORT);
            await mockSuncokretRoutes(page);
            await page.route(
                '**/raised-bed-notifications/operation-done/dismiss',
                (route) => route.fulfill({ json: {} }),
            );
            await page.route('**/raised-bed-notifications', (route) =>
                route.fulfill({ json: { notifications: [] } }),
            );
            await mount(<SuncokretChatHudStory returnVisit={returnVisit} />);

            const button = page.getByRole('button', { name: greeting });
            await expect(button).toBeVisible();
            await button.click();
            await expect(page.getByLabel('Odredište posjeta')).toHaveText(
                destination,
            );
            await expect(page.getByRole('dialog')).toHaveCount(0);
        });
    }

    test('reads raised-bed notifications after dismissal without idle polling', async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        await mockSuncokretRoutes(page);
        let reads = 0;
        await page.route('**/raised-bed-notifications', (route) => {
            reads++;
            return route.fulfill({ json: { notifications: [] } });
        });
        await page.route(
            '**/raised-bed-notifications/operation-done/dismiss',
            (route) =>
                route.fulfill({
                    json: { dismissedNotificationIds: ['operation-done'] },
                }),
        );
        await mount(<SuncokretChatHudStory returnVisit="completed" />);
        const greeting = page.getByRole('button', {
            name: /Zalijevanje je završeno.*Pogledaj gredicu/u,
        });
        await expect(greeting).toBeVisible();
        await page.clock.fastForward(2 * 60_000);
        expect(reads).toBe(0);
        await greeting.click();
        await expect.poll(() => reads).toBe(1);
    });

    test('a quiet return keeps the garden open for play', async ({
        mount,
        page,
    }) => {
        await mockSuncokretRoutes(page);
        await mount(<SuncokretChatHudStory returnVisit="quiet" />);
        await expect(
            page.getByRole('button', { name: /U vrtu je mirno/u }),
        ).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByLabel('Odredište posjeta')).toBeEmpty();
    });
});

for (const { layout, viewport } of [
    { layout: 'stacked above', viewport: MOBILE_VIEWPORT },
    { layout: 'beside', viewport: { width: 1440, height: 900 } },
]) {
    test(`the greeting tail joins the rim and points at the sunflower ${layout} it`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mockSuncokretRoutes(page);
        await mount(<SuncokretChatHudStory />);

        const bubble = page.locator(
            '[data-suncokret-greeting] > button[aria-haspopup="dialog"]',
        );
        const tail = bubble.locator('> span[aria-hidden="true"]');
        const medallion = page.locator(
            '[data-suncokret-hud-trigger] [data-game-medallion]',
        );
        await expect(bubble).toBeVisible();
        await expect(tail).toHaveCount(1);

        const [bubbleBox, tailBox, medallionBox] = await Promise.all([
            bubble.boundingBox(),
            tail.boundingBox(),
            medallion.boundingBox(),
        ]);
        if (!bubbleBox || !tailBox || !medallionBox) {
            throw new Error('Expected the greeting, its tail and medallion');
        }
        // A square turned exactly 45deg, so both of its rimmed edges leave
        // the bubble's rim at the same angle.
        const turn = await tail.evaluate((node) => {
            const { a, b } = new DOMMatrix(getComputedStyle(node).transform);
            return (Math.atan2(b, a) * 180) / Math.PI;
        });
        expect(Math.abs((((turn % 90) + 90) % 90) - 45)).toBeLessThan(0.5);

        const tailX = tailBox.x + tailBox.width / 2;
        const tailY = tailBox.y + tailBox.height / 2;
        const medallionX = medallionBox.x + medallionBox.width / 2;
        const medallionY = medallionBox.y + medallionBox.height / 2;

        // The tail's centre sits in the rim it leaves, so its plain half
        // stays over the bubble, and it lines up with the sunflower.
        if (viewport.width < 1280) {
            const bottom = bubbleBox.y + bubbleBox.height;
            expect(tailY).toBeGreaterThanOrEqual(bottom - 6);
            expect(tailY).toBeLessThanOrEqual(bottom);
            expect(Math.abs(tailX - medallionX)).toBeLessThanOrEqual(1);
            expect(tailBox.y + tailBox.height).toBeLessThan(medallionBox.y);
        } else {
            const right = bubbleBox.x + bubbleBox.width;
            expect(tailX).toBeGreaterThanOrEqual(right - 3);
            expect(tailX).toBeLessThanOrEqual(right);
            expect(Math.abs(tailY - medallionY)).toBeLessThanOrEqual(1);
            expect(tailBox.x + tailBox.width).toBeLessThan(medallionBox.x);
        }
    });
}

test('the closed chat greets from a bubble that opens the chat once per session', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);

    const greeting = page.getByRole('button', {
        name: /Bok! Trebaš li pomoć u vrtu\?/,
    });
    await greeting.click();

    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toBeVisible();
    await expect(
        page.locator('[data-suncokret-placement="anchored"]'),
    ).toBeVisible();
    await expect(greeting).toHaveCount(0);

    const composer = chat.getByRole('textbox', { name: 'Pitaj Suncokret' });
    await composer.fill('Kako pripremiti vrt za kišu?');
    await chat.getByRole('button', { name: 'Zatvori' }).click();
    await expect(chat).toHaveCount(0);
    await expect(greeting).toHaveCount(0);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await expect(composer).toHaveValue('Kako pripremiti vrt za kišu?');
});

test('a greeting with news hops in place and keeps focus, and any later showing pops in at once', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);

    const greetingCard = page.locator('[data-suncokret-greeting]');
    const hello = page.getByRole('button', {
        name: /Bok! Trebaš li pomoć u vrtu\?/,
    });
    await expect(hello).toBeVisible();
    // The first greeting waits for the garden to settle.
    await expect(greetingCard).toHaveCSS('animation-delay', '0.6s');
    await greetingCard.evaluate((element) =>
        Promise.all(
            element.getAnimations().map((animation) => animation.finished),
        ),
    );
    await hello.focus();
    await greetingCard.evaluate((element) => {
        Reflect.set(window, '__firstGreeting', element);
    });

    await page.evaluate(() =>
        window.dispatchEvent(
            new CustomEvent('test-suncokret-harvest', { detail: true }),
        ),
    );
    const harvest = page.getByRole('button', { name: /berbu/ });
    await expect(harvest).toBeVisible();
    const news = await greetingCard.evaluate((element) => {
        const bubble = element.querySelector('button');
        return {
            sameCard: Reflect.get(window, '__firstGreeting') === element,
            bubbleFocused: document.activeElement === bubble,
            cardAnimations: element
                .getAnimations()
                .filter((animation) => animation.playState === 'running')
                .length,
            bubbleAnimations: (bubble?.getAnimations() ?? []).map(
                (animation) =>
                    animation instanceof CSSAnimation
                        ? animation.animationName
                        : '',
            ),
        };
    });
    expect(news).toEqual({
        sameCard: true,
        bubbleFocused: true,
        // The card does not pop again; the bubble hops.
        cardAnimations: 0,
        bubbleAnimations: [expect.stringContaining('game-hop')],
    });

    // Dismissed, then back to the first greeting: no wait this time.
    await page
        .getByRole('button', { name: 'Sakrij poruku Suncokreta' })
        .click();
    await expect(greetingCard).toHaveCount(0);
    await page.evaluate(() =>
        window.dispatchEvent(
            new CustomEvent('test-suncokret-harvest', { detail: false }),
        ),
    );
    await expect(hello).toBeVisible();
    await expect(greetingCard).toHaveCSS('animation-delay', '0s');
});

test('back from the raised bed close-up, the first greeting does not wait again', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const greetingCard = page.locator('[data-suncokret-greeting]');
    await expect(
        page.getByRole('button', { name: /Bok! Trebaš li pomoć u vrtu\?/ }),
    ).toBeVisible();
    await expect(greetingCard).toHaveCSS('animation-delay', '0.6s');

    const closeup = (focused: boolean) =>
        page.evaluate(
            (detail) =>
                window.dispatchEvent(
                    new CustomEvent('test-suncokret-closeup', { detail }),
                ),
            focused,
        );
    await closeup(true);
    await expect(greetingCard).toHaveCount(0);
    await closeup(false);
    await expect(greetingCard).toBeVisible();
    await expect(greetingCard).toHaveCSS('animation-delay', '0s');
});

test('the first opening of the chat grows out of the medallion too', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    // The panel is loaded on demand and used to mount already open, so its
    // first opening skipped the entrance and the chat snapped in.
    await page.evaluate(() => {
        const started: string[] = [];
        Reflect.set(window, '__startedChat', started);
        function note(element: Element) {
            if (
                element instanceof HTMLElement &&
                element.dataset.suncokretPlacement === 'anchored' &&
                element.hasAttribute('data-starting-style')
            ) {
                started.push('anchored');
            }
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
    await mount(<SuncokretChatHudStory />);

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toBeVisible();
    const started = await page.evaluate(() =>
        Reflect.get(window, '__startedChat'),
    );
    expect(started).toContain('anchored');
    await expect(
        page.locator('[data-suncokret-placement="anchored"]'),
    ).toHaveCSS('scale', 'none');
});

test('on phones the chat grows out of the button that opened it', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);

    const medallion = page.getByRole('button', { name: 'Suncokret AI' });
    const box = await medallion.boundingBox();
    if (!box) throw new Error('The Suncokret medallion is not on screen.');
    await medallion.click();
    const placement = page.locator('[data-suncokret-placement="bottom-right"]');
    await expect(placement).toBeVisible();
    // The resolved transform origin, in page pixels, is the medallion's
    // middle: the card grows out of it, wherever the layout put it.
    const origin = await placement.evaluate((element) => {
        if (!(element instanceof HTMLElement)) return { x: NaN, y: NaN };
        // Unscaled, in case the pop is still running.
        const frame = { left: element.offsetLeft, top: element.offsetTop };
        const [x, y] = getComputedStyle(element)
            .transformOrigin.split(' ')
            .map((value) => Number.parseFloat(value));
        return { x: frame.left + (x ?? 0), y: frame.top + (y ?? 0) };
    });
    expect(Math.abs(origin.x - (box.x + box.width / 2))).toBeLessThanOrEqual(3);
    expect(Math.abs(origin.y - (box.y + box.height / 2))).toBeLessThanOrEqual(
        3,
    );
});

test('debug chat exposes the model picker', async ({ mount, page }) => {
    await mockSuncokretRoutes(page);
    let requestBody: Record<string, unknown> | null = null;
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        const payload: unknown = route.request().postDataJSON();
        requestBody = requestRecord(payload);
        await route.fulfill({
            status: 500,
            json: { error: 'Test request captured' },
        });
    });
    await mount(<SuncokretChatHudStory debug />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();

    await expect(page.getByLabel('AI model')).toBeVisible();
    await expect(page.getByLabel('AI model').locator('option')).toHaveCount(2);
    await page.getByLabel('AI model').selectOption('anthropic/claude-4');
    await page
        .getByRole('textbox', { name: 'Pitaj Suncokret' })
        .fill('Koji model odgovara?');
    await page.getByRole('button', { name: 'Pošalji' }).click();
    await expect.poll(() => requestBody?.modelId).toBe('anthropic/claude-4');
});

test('exhausted daily and weekly usage is red and blocks sending', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page, {
        ...statusResponse,
        usage: {
            ...statusResponse.usage,
            day: { usedPercent: 100, remainingPercent: 0 },
            week: { usedPercent: 100, remainingPercent: 0 },
        },
    });
    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();

    const usageButton = page.getByRole('button', {
        name: /Preostala AI upotreba: zadnja 24 sata 0%, ovaj tjedan 0%/,
    });
    await expect(usageButton).toHaveClass(/text-red-700/);
    await usageButton.click();
    await expect(
        page.locator('[data-suncokret-usage]').getByText('Iskorišteno'),
    ).toHaveCount(2);
    await expect(page.getByLabel('Pitaj Suncokret')).toBeDisabled();
});

test('chat lists, opens, and starts conversations', async ({ mount, page }) => {
    await mockSuncokretRoutes(page, statusResponse, true);
    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();

    await page.getByRole('button', { name: 'Prijašnji razgovori' }).click();
    await expect(page.locator('[data-suncokret-conversations]')).toContainText(
        'Priprema vrta za kišu',
    );
    const loadMore = page.getByRole('button', { name: 'Učitaj još razgovora' });
    await loadMore.click();
    const conversations = page.locator('[data-suncokret-conversations]');
    await expect(conversations).toContainText('Planiranje sjetve');
    await expect(conversations).toContainText('Priprema vrta za kišu');
    await expect(loadMore).toHaveCount(0);

    await page.getByRole('button', { name: /Priprema vrta za kišu/ }).click();
    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toContainText('Kako pripremiti vrt za kišu?');
    await expect(chat).toContainText(
        'Provjeri odvodnju i zaštiti osjetljive biljke.',
    );
    await expect(chat).toContainText('Priprema vrta za kišu');

    await page.getByRole('button', { name: 'Novi razgovor' }).click();
    await expect(chat).toContainText('Kako ti mogu pomoći?');
    await expect(chat).not.toContainText('Kako pripremiti vrt za kišu?');
});

test('saved AI recommendations open manual operation and sowing flows', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await page.route('**/api/outlet/offers**', (route) =>
        route.fulfill({ json: { items: [] } }),
    );
    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await page.getByRole('button', { name: 'Prijašnji razgovori' }).click();
    await page.getByRole('button', { name: /Priprema vrta za kišu/ }).click();

    const recommendations = page.getByRole('group', {
        name: 'Preporučene radnje i sijanja',
    });
    await expect(recommendations).toBeVisible();
    await recommendations
        .getByRole('button', { name: 'Zalijevanje gredice' })
        .click();
    await expect(
        page.getByRole('dialog', {
            name: 'Zakaži radnju: Zalijevanje gredice',
        }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Odustani' }).click();

    const resistanceRecommendation = recommendations.getByRole('button', {
        name: 'Jačanje otpornosti rajčice i patlidžana - polje 2',
    });
    await expect(resistanceRecommendation).toBeEnabled();
    await resistanceRecommendation.click();
    await expect(
        page.getByRole('dialog', {
            name: 'Zakaži radnju: Jačanje otpornosti rajčice i patlidžana',
        }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Odustani' }).click();

    await recommendations
        .getByRole('button', { name: 'Klasični bosiljak - polje 1' })
        .click();
    const sowingDialog = page.getByRole('dialog', {
        name: 'Sijanje biljke',
    });
    await expect(sowingDialog).toBeVisible();
    await expect(
        sowingDialog.getByText('Klasični bosiljak', { exact: true }),
    ).toBeVisible();
    await expect(
        sowingDialog.getByRole('button', { name: 'Dodaj u košaru' }),
    ).toBeEnabled();
});

test('saved AI recommendations follow the answer and stay visible at the end', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await page.getByRole('button', { name: 'Prijašnji razgovori' }).click();
    await page.getByRole('button', { name: /Priprema vrta za kišu/ }).click();

    const answer = page.getByText('Predlažem i ove korake:');
    const recommendations = page.getByRole('group', {
        name: 'Preporučene radnje i sijanja',
    });
    await expect(answer).toBeVisible();
    await expect(recommendations).toBeVisible();
    await expect
        .poll(async () => {
            const answerBox = await answer.boundingBox();
            const recommendationsBox = await recommendations.boundingBox();
            if (!answerBox || !recommendationsBox) {
                return false;
            }

            return answerBox.y + answerBox.height <= recommendationsBox.y;
        })
        .toBe(true);
    await expect(recommendations).toBeInViewport();
});

test('settings context replaces the raised-bed context in the header', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory settingsSection="igra" />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();

    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toContainText('Razgovor za postavke igre');
    await expect(chat).toContainText('Pomozi mi s ovom sekcijom');
});

test('context trigger opens weather suggestions anchored to the trigger', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(
        <SuncokretChatHudStory
            contextTarget={{
                conversationLabel: 'vremensku prognozu',
                gardenId: 1,
                positionIndex: null,
                raisedBedId: null,
                uiContext: { surface: 'weather', view: 'forecast' },
            }}
        />,
    );
    await page
        .getByRole('button', { name: 'Pitaj Suncokreta u kontekstu' })
        .click();

    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    await expect(chat).toContainText('Razgovor za vremensku prognozu');
    await expect(chat).toContainText('Pripremi vrt za prognozu');
    await expect(chat).toContainText('Odaberi najbolje dane za radove');
    await expect(
        page.locator('[data-suncokret-placement="anchored"]'),
    ).toBeVisible();

    const contextTrigger = page.getByRole('button', {
        name: 'Pitaj Suncokreta u kontekstu',
    });
    await expect
        .poll(async () => {
            const triggerBox = await contextTrigger.boundingBox();
            const chatBox = await chat.boundingBox();
            if (!triggerBox || !chatBox) {
                return Number.POSITIVE_INFINITY;
            }

            return Math.min(
                Math.abs(chatBox.x - (triggerBox.x + triggerBox.width)),
                Math.abs(triggerBox.x - (chatBox.x + chatBox.width)),
            );
        })
        .toBeLessThanOrEqual(16);
});

test('raised-bed closeup uses the contextual trigger and anchored chat', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(
        <SuncokretChatHudStory
            focusedRaisedBed
            contextTarget={{
                conversationLabel: 'Sunčano Sunce',
                gardenId: 1,
                positionIndex: null,
                raisedBedId: 11,
                uiContext: { surface: 'raised-bed' },
            }}
        />,
    );

    await expect(page.locator('[data-suncokret-hud-trigger]')).toHaveCount(0);
    await page
        .getByRole('button', { name: 'Pitaj Suncokreta u kontekstu' })
        .click();
    await expect(
        page.locator('[data-suncokret-placement="anchored"]'),
    ).toBeVisible();
});

test('mobile chat stays above the field UI and can close independently', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mockSuncokretRoutes(page);
    await mount(
        <SuncokretChatHudStory
            focusedRaisedBed
            fieldUiTarget={{
                conversationLabel: 'Rajčica mini red cherry',
                gardenId: 1,
                positionIndex: 6,
                raisedBedId: 11,
                uiContext: {
                    surface: 'plant-details',
                    tab: 'lifecycle',
                },
            }}
        />,
    );

    const fieldUi = page.getByRole('dialog', { name: 'Kartica biljke' });
    await expect(fieldUi).toBeVisible();
    await page
        .getByRole('button', {
            name: 'Pitaj Suncokreta iz kartice biljke',
        })
        .click();

    const placement = page.locator('[data-suncokret-placement="bottom-left"]');
    const chat = page.getByRole('dialog', {
        name: 'Razgovor sa Suncokretom',
    });
    const closeButton = chat.getByRole('button', { name: 'Zatvori' });

    await expect(placement).toBeVisible();
    await expect(placement).toHaveCSS('z-index', '60');
    await expect
        .poll(() =>
            closeButton.evaluate((button) => {
                const bounds = button.getBoundingClientRect();
                const topElement = document.elementFromPoint(
                    bounds.left + bounds.width / 2,
                    bounds.top + bounds.height / 2,
                );

                return topElement === button || button.contains(topElement);
            }),
        )
        .toBe(true);

    await closeButton.click();
    await expect(chat).toHaveCount(0);
    await expect(fieldUi).toBeVisible();
});

test('context selected after chat initialization is sent with the request', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let requestBody: Record<string, unknown> | null = null;
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        const payload: unknown = route.request().postDataJSON();
        requestBody = requestRecord(payload);
        await route.fulfill({
            status: 500,
            json: { error: 'Test request captured' },
        });
    });

    await mount(
        <SuncokretChatHudStory
            contextTarget={{
                conversationLabel: 'Sunčano Sunce',
                gardenId: 1,
                positionIndex: null,
                raisedBedId: 11,
                uiContext: { surface: 'raised-bed' },
            }}
        />,
    );
    await page
        .getByRole('button', { name: 'Pitaj Suncokreta u kontekstu' })
        .click();
    await page
        .getByRole('textbox', { name: 'Pitaj Suncokret' })
        .fill('Što posaditi ovdje?');
    await page.getByRole('button', { name: 'Pošalji' }).click();

    await expect.poll(() => requestBody).not.toBeNull();
    expect(requestBody).toMatchObject({
        gardenId: 1,
        raisedBedId: 11,
        uiContext: { surface: 'raised-bed' },
    });
});

test('shows one thinking indicator while the reply is pending', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);

    const stream = await page.evaluateHandle(() => {
        const { readable, writable } = new TransformStream<Uint8Array>();
        const fetch = window.fetch;
        window.fetch = (input, init) =>
            typeof input === 'string' &&
            input.endsWith('/api/ai/suncokret/chat')
                ? Promise.resolve(
                      new Response(readable, {
                          headers: { 'content-type': 'text/event-stream' },
                      }),
                  )
                : fetch(input, init);
        return writable.getWriter();
    });
    const write = (data: string) =>
        stream.evaluate(
            (writer, data) => writer.write(new TextEncoder().encode(data)),
            data,
        );

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByRole('textbox').fill('Koje biljke čekaju berbu?');
    await chat.getByRole('button', { name: 'Pošalji' }).click();

    const status = chat.getByRole('status');
    await expect(status).toHaveText('Suncokret razmišlja...');

    await write(
        uiMessageStream(
            [
                { type: 'start', messageId: 'assistant-harvest' },
                {
                    type: 'tool-input-available',
                    toolCallId: 'harvest-fields',
                    toolName: 'getRaisedBedFields',
                    input: { raisedBedId: 11 },
                },
                {
                    type: 'tool-output-available',
                    toolCallId: 'harvest-fields',
                    output: { fields: [] },
                },
            ],
            false,
        ),
    );
    await expect(status).toHaveText('Suncokret slaže odgovor...');

    await write(
        uiMessageStream([
            { type: 'text-start', id: 'harvest-answer' },
            {
                type: 'text-delta',
                id: 'harvest-answer',
                delta: 'Nema biljaka spremnih za berbu.',
            },
            { type: 'text-end', id: 'harvest-answer' },
            { type: 'finish', finishReason: 'stop' },
        ]),
    );
    await stream.evaluate((writer) => writer.close());

    await expect(
        chat.getByText('Nema biljaka spremnih za berbu.'),
    ).toBeVisible();
    await expect(status).toHaveCount(0);
});

/** Answers the next chat request with a stream the test writes to. */
async function holdChatStream(page: Page) {
    const stream = await page.evaluateHandle(() => {
        const { readable, writable } = new TransformStream<Uint8Array>();
        const fetch = window.fetch;
        window.fetch = (input, init) =>
            typeof input === 'string' &&
            input.endsWith('/api/ai/suncokret/chat')
                ? Promise.resolve(
                      new Response(readable, {
                          headers: { 'content-type': 'text/event-stream' },
                      }),
                  )
                : fetch(input, init);
        return writable.getWriter();
    });
    return {
        write: (chunks: Record<string, unknown>[], done = false) =>
            stream.evaluate(
                (writer, data) => writer.write(new TextEncoder().encode(data)),
                uiMessageStream(chunks, done),
            ),
        close: () => stream.evaluate((writer) => writer.close()),
    };
}

/** Notes every fade in the chat, to read later which held what. */
async function recordAnswerMotion(page: Page) {
    await page.evaluate(() => {
        const fades: HTMLElement[] = [];
        const exits: string[] = [];
        Reflect.set(window, '__answerFades', fades);
        Reflect.set(window, '__fadeOuts', exits);
        document.addEventListener('animationstart', (event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;
            if (!target.closest('[data-suncokret-chat]')) return;
            if (event.animationName.includes('game-fade-in')) {
                fades.push(target);
            }
            if (event.animationName.includes('game-fade-out')) {
                // Where it leaves: inside an answer, or the separate row.
                const where = target.closest('[data-chat-message]')
                    ? 'message'
                    : 'row';
                exits.push(`${where}:${target.textContent ?? ''}`);
            }
        });
    });
}

function readAnswerMotion(page: Page, answerStart: string) {
    return page.evaluate((answerStart) => {
        const fades: unknown = Reflect.get(window, '__answerFades');
        const exits: unknown = Reflect.get(window, '__fadeOuts');
        const answerFades = (Array.isArray(fades) ? fades : []).filter(
            (element): element is HTMLElement =>
                element instanceof HTMLElement &&
                (element.textContent ?? '').includes(answerStart),
        );
        const first = answerFades[0];
        const pillExits = (Array.isArray(exits) ? exits : []).filter(
            (text): text is string =>
                typeof text === 'string' && text.includes('razmišlja'),
        );
        return {
            fades: answerFades.length,
            pillExits: pillExits.length,
            pillExitsInMessage: pillExits.filter((text) =>
                text.startsWith('message:'),
            ).length,
            // The element that faded in is still the one holding the answer.
            sameElement: Boolean(first?.isConnected),
            text: first?.textContent ?? null,
        };
    }, answerStart);
}

test('a streamed answer fades in once, keeps its element as words arrive, and old text never fades again', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    await recordAnswerMotion(page);

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByRole('textbox').fill('Što danas?');
    await chat.getByRole('button', { name: 'Pošalji' }).click();
    const status = chat.getByRole('status');
    await expect(status).toHaveText('Suncokret razmišlja...');

    // The message arrives empty: the pill moves into it.
    await stream.write([
        { type: 'start', messageId: 'assistant-today' },
        { type: 'text-start', id: 'today' },
    ]);
    const answer = chat
        .locator('[data-chat-message][data-align="start"]')
        .last();
    await expect(answer.getByRole('status')).toHaveText(
        'Suncokret razmišlja...',
    );

    // Words arrive in separate deliveries, each shown as it comes.
    let soFar = '';
    for (const delta of ['Prvi', ' dio,', ' drugi', ' dio.']) {
        soFar += delta;
        await stream.write([{ type: 'text-delta', id: 'today', delta }]);
        await expect(answer.getByText(soFar, { exact: true })).toBeVisible();
    }
    await expect
        .poll(() => readAnswerMotion(page, 'Prvi'))
        .toEqual({
            fades: 1,
            pillExits: 1,
            pillExitsInMessage: 1,
            sameElement: true,
            text: 'Prvi dio, drugi dio.',
        });

    // Closed and opened again mid-stream, the answer is simply there.
    await chat.getByRole('button', { name: 'Zatvori' }).click();
    await expect(chat).toHaveCount(0);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await expect(chat.getByText('Prvi dio, drugi dio.')).toBeVisible();
    await stream.write([{ type: 'text-delta', id: 'today', delta: ' Kraj.' }]);
    await expect(chat.getByText('Prvi dio, drugi dio. Kraj.')).toBeVisible();
    await stream.write(
        [
            { type: 'text-end', id: 'today' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(status).toHaveCount(0);
    expect((await readAnswerMotion(page, 'Prvi')).fades).toBe(1);
});

/** Opens the chat and asks; Suncokret's reply shows it thinking. */
async function askAndWaitForThinking(page: Page) {
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByRole('textbox').fill('Što danas?');
    await chat.getByRole('button', { name: 'Pošalji' }).click();
    await expect(chat.getByRole('status')).toHaveText('Suncokret razmišlja...');
    // Suncokret's reply: from the first moment, it holds the pill.
    const reply = chat
        .locator('[data-chat-message][data-align="start"]')
        .last();
    await settleMotion(chat);
    return { chat, reply };
}

/** Notes the reply's own elements, to tell later whether it was remounted. */
async function rememberReplyNodes(page: Page) {
    await page.evaluate(() => {
        const replies = document.querySelectorAll(
            '[data-suncokret-chat] [data-chat-message][data-align="start"]',
        );
        const reply = replies[replies.length - 1];
        Reflect.set(window, '__replyNodes', [
            reply,
            reply?.querySelector('[data-chat-message-header]'),
            reply?.querySelector('[data-chat-message-header] > :first-child'),
            reply?.querySelector('[data-chat-bubble]'),
        ]);
    });
}

function readReplyNodes(page: Page) {
    return page.evaluate(() => {
        const replies = document.querySelectorAll(
            '[data-suncokret-chat] [data-chat-message][data-align="start"]',
        );
        const reply = replies[replies.length - 1];
        const now = [
            reply,
            reply?.querySelector('[data-chat-message-header]'),
            reply?.querySelector('[data-chat-message-header] > :first-child'),
            reply?.querySelector('[data-chat-bubble]'),
        ];
        const before: unknown = Reflect.get(window, '__replyNodes');
        const kept = Array.isArray(before)
            ? now.map((node, index) => Boolean(node) && node === before[index])
            : [];
        return {
            message: kept[0],
            header: kept[1],
            avatar: kept[2],
            bubble: kept[3],
        };
    });
}

/**
 * Samples every frame from now on: how visible each thinking pill is (told
 * apart by element), how visible the words starting with `answerStart`
 * are, and whether anything in the chat starts to rise in.
 */
async function recordHandOver(page: Page, answerStart: string) {
    await page.evaluate((answerStart) => {
        const chat = document.querySelector('[data-suncokret-chat]');
        if (!chat) throw new Error('The chat is not open.');
        const pillIds = new Map<Element, number>();
        const summary = {
            frames: 0,
            // Neither the pill nor the words can be seen.
            emptyFrames: 0,
            // The pill and the words both clearly show.
            overlapFrames: 0,
            mostPillsAtOnce: 0,
            pillElements: 0,
            riseIns: 0,
            wordsShown: false,
        };
        Reflect.set(window, '__handOver', summary);
        const opacity = (element: Element | null) => {
            let value = 1;
            for (let node = element; node; node = node.parentElement) {
                value *= Number(getComputedStyle(node).opacity);
            }
            return value;
        };
        const words = () => {
            const walker = document.createTreeWalker(
                chat,
                NodeFilter.SHOW_TEXT,
            );
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if ((node.textContent ?? '').includes(answerStart)) {
                    return opacity(node.parentElement);
                }
            }
            return 0;
        };
        chat.addEventListener('animationstart', (event) => {
            if (
                event instanceof AnimationEvent &&
                event.animationName.includes('game-rise-in')
            ) {
                summary.riseIns += 1;
            }
        });
        const sample = () => {
            const pills = [...chat.querySelectorAll('[role="status"]')].filter(
                (pill) => (pill.textContent ?? '').includes('razmišlja'),
            );
            for (const pill of pills) {
                if (!pillIds.has(pill)) pillIds.set(pill, pillIds.size);
            }
            const pill = Math.max(0, ...pills.map(opacity));
            const shown = words();
            summary.frames += 1;
            if (pill === 0 && shown === 0) summary.emptyFrames += 1;
            if (pill > 0.25 && shown > 0.25) summary.overlapFrames += 1;
            summary.mostPillsAtOnce = Math.max(
                summary.mostPillsAtOnce,
                pills.length,
            );
            summary.pillElements = pillIds.size;
            if (shown === 1 && pills.length === 0) summary.wordsShown = true;
            requestAnimationFrame(sample);
        };
        // The first look is now, while Suncokret still thinks.
        sample();
    }, answerStart);
}

function readHandOver(page: Page) {
    return page.evaluate((): unknown => Reflect.get(window, '__handOver'));
}

/** How long the words' fade-in waited, in ms. */
function wordsFadeDelay(page: Page, text: string) {
    return page.evaluate((text) => {
        const fades: unknown = Reflect.get(window, '__answerFades');
        const element = (Array.isArray(fades) ? fades : []).find(
            (fade): fade is HTMLElement =>
                fade instanceof HTMLElement &&
                (fade.textContent ?? '').includes(text),
        );
        if (!element) return null;
        const [first = ''] =
            getComputedStyle(element).animationDelay.split(',');
        return Math.round(Number.parseFloat(first) * 1000);
    }, text);
}

test('an answer arriving whole takes over the thinking reply in place', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    await recordAnswerMotion(page);
    const { chat, reply } = await askAndWaitForThinking(page);
    await rememberReplyNodes(page);
    await recordHandOver(page, 'Odmah');

    // The whole answer lands in the same update that ends the loading.
    await stream.write(
        [
            { type: 'start', messageId: 'assistant-now' },
            { type: 'text-start', id: 'now' },
            { type: 'text-delta', id: 'now', delta: 'Odmah odgovor.' },
            { type: 'text-end', id: 'now' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(reply.getByText('Odmah odgovor.')).toBeVisible();
    await expect(chat.getByRole('status')).toHaveCount(0);
    await settleMotion(chat);

    // The same avatar, header and bubble, which do not rise in again.
    expect(await readReplyNodes(page)).toEqual({
        message: true,
        header: true,
        avatar: true,
        bubble: true,
    });
    // One pill, which the words replace: never a frame with neither, nor
    // one with both.
    await expect
        .poll(() => readHandOver(page))
        .toMatchObject({
            emptyFrames: 0,
            overlapFrames: 0,
            mostPillsAtOnce: 1,
            pillElements: 1,
            riseIns: 0,
            wordsShown: true,
        });
    // The words wait for the pill's exit (140 ms), then fade in once.
    expect(await wordsFadeDelay(page, 'Odmah')).toBe(135);
    await expect
        .poll(() => readAnswerMotion(page, 'Odmah'))
        .toMatchObject({ fades: 1, pillExits: 1, pillExitsInMessage: 1 });

    // Closed and opened again, the answer is simply there: nothing replays.
    await chat.getByRole('button', { name: 'Zatvori' }).click();
    await expect(chat).toHaveCount(0);
    await page.evaluate(() => {
        const replays: string[] = [];
        Reflect.set(window, '__replays', replays);
        document.addEventListener('animationstart', (event) => {
            const target = event.target;
            if (
                target instanceof Element &&
                target.closest('[data-chat-message]')
            ) {
                replays.push(event.animationName);
            }
        });
    });
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await expect(reply.getByText('Odmah odgovor.')).toBeVisible();
    await settleMotion(chat);
    await expect(chat.getByRole('status')).toHaveCount(0);
    expect(
        await page.evaluate((): unknown => Reflect.get(window, '__replays')),
    ).toEqual([]);
});

test('streamed first words wait for the pill to leave; later words fade in at once', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    await recordAnswerMotion(page);
    const { chat, reply } = await askAndWaitForThinking(page);
    await rememberReplyNodes(page);
    await recordHandOver(page, 'Prvi');

    // The message arrives with its first words and keeps streaming.
    await stream.write([
        { type: 'start', messageId: 'assistant-stream' },
        { type: 'text-start', id: 'first' },
        { type: 'text-delta', id: 'first', delta: 'Prvi odlomak.' },
    ]);
    await expect(reply.getByText('Prvi odlomak.')).toBeVisible();
    await settleMotion(chat);
    expect(await readReplyNodes(page)).toEqual({
        message: true,
        header: true,
        avatar: true,
        bubble: true,
    });
    await expect
        .poll(() => readHandOver(page))
        .toMatchObject({
            emptyFrames: 0,
            overlapFrames: 0,
            mostPillsAtOnce: 1,
            pillElements: 1,
            riseIns: 0,
            wordsShown: true,
        });
    expect(await wordsFadeDelay(page, 'Prvi')).toBe(135);

    // A later paragraph has no pill to wait for.
    await stream.write([
        { type: 'text-end', id: 'first' },
        { type: 'text-start', id: 'second' },
        { type: 'text-delta', id: 'second', delta: 'Drugi odlomak.' },
    ]);
    await expect(reply.getByText('Drugi odlomak.')).toBeVisible();
    await expect.poll(() => wordsFadeDelay(page, 'Drugi')).toBe(0);
    // The first words keep the delay they started with.
    expect(await wordsFadeDelay(page, 'Prvi')).toBe(135);

    await stream.write(
        [
            { type: 'text-end', id: 'second' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(chat.getByRole('status')).toHaveCount(0);
    expect(await readReplyNodes(page)).toMatchObject({ message: true });
});

test('under reduced motion the first words do not wait for the pill', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    await recordAnswerMotion(page);
    const { chat, reply } = await askAndWaitForThinking(page);

    await stream.write(
        [
            { type: 'start', messageId: 'assistant-calm' },
            { type: 'text-start', id: 'calm' },
            { type: 'text-delta', id: 'calm', delta: 'Mirno odgovor.' },
            { type: 'text-end', id: 'calm' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(reply.getByText('Mirno odgovor.')).toBeVisible();
    expect(await wordsFadeDelay(page, 'Mirno')).toBe(0);
    await expect(chat.getByRole('status')).toHaveCount(0);
});

test('a reply that fails fades its thinking place away', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    const { chat, reply } = await askAndWaitForThinking(page);
    await reply.evaluate((element) => {
        const exits: string[] = [];
        Reflect.set(window, '__slotExits', exits);
        element.addEventListener('animationstart', (event) => {
            if (
                event instanceof AnimationEvent &&
                event.target === element &&
                event.animationName.includes('game-fade-out')
            ) {
                exits.push(event.animationName);
            }
        });
    });

    await stream.write(
        [
            {
                type: 'error',
                errorText: 'Suncokret trenutno ne može odgovoriti.',
            },
        ],
        true,
    );
    await expect(
        chat.getByText('Suncokret trenutno ne može odgovoriti.'),
    ).toBeVisible();
    // It leaves with a fade, and then it is gone, pill and all.
    await expect(
        chat.locator('[data-chat-message][data-align="start"]'),
    ).toHaveCount(0);
    await expect(chat.getByRole('status')).toHaveCount(0);
    expect(
        await page.evaluate((): unknown => Reflect.get(window, '__slotExits')),
    ).toHaveLength(1);
    await expect(chat.getByText('Što danas?')).toBeVisible();
});

test('a conversation opened after a live answer shows no entrance and no pill', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    const { chat, reply } = await askAndWaitForThinking(page);
    await stream.write(
        [
            { type: 'start', messageId: 'assistant-live' },
            { type: 'text-start', id: 'live' },
            { type: 'text-delta', id: 'live', delta: 'Živi odgovor.' },
            { type: 'text-end', id: 'live' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(reply.getByText('Živi odgovor.')).toBeVisible();
    await settleMotion(chat);

    await page.evaluate(() => {
        const entrances: string[] = [];
        Reflect.set(window, '__entrances', entrances);
        document.addEventListener('animationstart', (event) => {
            const target = event.target;
            if (
                target instanceof Element &&
                target.closest('[data-chat-message], [data-suncokret-fresh]')
            ) {
                entrances.push(event.animationName);
            }
        });
    });
    await chat.getByRole('button', { name: 'Prijašnji razgovori' }).click();
    await page.getByRole('button', { name: /Priprema vrta za kišu/ }).click();
    await expect(chat).toContainText(
        'Provjeri odvodnju i zaštiti osjetljive biljke.',
    );
    await settleMotion(chat);
    await expect(chat.getByRole('status')).toHaveCount(0);
    await expect(chat.locator('[data-suncokret-fresh]')).toHaveCount(0);
    expect(
        await page.evaluate((): unknown => Reflect.get(window, '__entrances')),
    ).toEqual([]);
});

test('an answer finishing in one delivery after an empty message fades its own pill out', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    await mount(<SuncokretChatHudStory />);
    const stream = await holdChatStream(page);
    await recordAnswerMotion(page);

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByRole('textbox').fill('Što danas?');
    await chat.getByRole('button', { name: 'Pošalji' }).click();

    // The empty answer shows the pill inside its bubble...
    await stream.write([
        { type: 'start', messageId: 'assistant-late' },
        { type: 'text-start', id: 'late' },
    ]);
    const answer = chat
        .locator('[data-chat-message][data-align="start"]')
        .last();
    await expect(answer.getByRole('status')).toHaveText(
        'Suncokret razmišlja...',
    );
    // ...then its words and the finish land together, as when they fall
    // in one throttle window: the pill fades with its words, not empty.
    await stream.write(
        [
            { type: 'text-delta', id: 'late', delta: 'Sve odjednom.' },
            { type: 'text-end', id: 'late' },
            { type: 'finish', finishReason: 'stop' },
        ],
        true,
    );
    await stream.close();
    await expect(
        answer.getByText('Sve odjednom.', { exact: true }),
    ).toBeVisible();
    await expect
        .poll(() => readAnswerMotion(page, 'Sve odjednom'))
        .toMatchObject({ pillExits: 1, pillExitsInMessage: 1 });
    await expect(chat.getByRole('status')).toHaveCount(0);
});

test('answering a tool approval keeps one spinner during the follow-up', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    const requestBodies: Record<string, unknown>[] = [];
    const followUp = Promise.withResolvers<void>();
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        const payload = route.request().postDataJSON() as Record<
            string,
            unknown
        >;
        requestBodies.push(payload);
        if (requestBodies.length === 2) await followUp.promise;

        const chunks =
            requestBodies.length === 1
                ? [
                      { type: 'start', messageId: 'assistant-approval' },
                      { type: 'start-step' },
                      {
                          type: 'tool-input-available',
                          toolCallId: 'cart-call-1',
                          toolName: 'addProductToCart',
                          input: {
                              productId: 'plant-sort-458',
                              quantity: 1,
                              gardenId: 1,
                              raisedBedId: 11,
                              positionIndex: 0,
                          },
                      },
                      {
                          type: 'tool-approval-request',
                          approvalId: 'approval-1',
                          toolCallId: 'cart-call-1',
                      },
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'tool-calls' },
                  ]
                : [
                      { type: 'start', messageId: 'assistant-result' },
                      { type: 'start-step' },
                      { type: 'text-start', id: 'text-1' },
                      {
                          type: 'text-delta',
                          id: 'text-1',
                          delta: 'Dodano u košaricu.',
                      },
                      { type: 'text-end', id: 'text-1' },
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'stop' },
                  ];

        await route.fulfill({
            body: uiMessageStream(chunks),
            headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
            },
        });
    });

    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await page.getByLabel('Pitaj Suncokret').fill('Dodaj bosiljak');
    await page.getByRole('button', { name: 'Pošalji' }).click();
    await page.getByRole('button', { name: 'Dopusti' }).click();

    try {
        await expect.poll(() => requestBodies.length).toBe(2);
        expect(JSON.stringify(requestBodies[1])).toContain(
            'approval-responded',
        );
        const status = page.getByRole('dialog').getByRole('status');
        await expect(status).toHaveCount(1);
        await expect(status.locator('svg')).toHaveClass(/animate-spin/);
    } finally {
        followUp.resolve();
    }
    await expect(page.getByText('Dodano u košaricu.')).toBeVisible();
});

test('a refused step pops its answer once, not again when the chat reopens', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let requests = 0;
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        requests += 1;
        const chunks =
            requests === 1
                ? [
                      { type: 'start', messageId: 'assistant-refused' },
                      { type: 'start-step' },
                      {
                          type: 'tool-input-available',
                          toolCallId: 'cart-call-2',
                          toolName: 'addProductToCart',
                          input: { productId: 'plant-sort-458', quantity: 1 },
                      },
                      {
                          type: 'tool-approval-request',
                          approvalId: 'approval-2',
                          toolCallId: 'cart-call-2',
                      },
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'tool-calls' },
                  ]
                : [
                      { type: 'start', messageId: 'assistant-refused' },
                      { type: 'finish', finishReason: 'stop' },
                  ];
        await route.fulfill({
            body: uiMessageStream(chunks),
            headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
            },
        });
    });
    await page.evaluate(() => {
        const pops: string[] = [];
        Reflect.set(window, '__answerPops', pops);
        document.addEventListener('animationstart', (event) => {
            const target = event.target;
            if (
                target instanceof HTMLElement &&
                target.getAttribute('role') === 'status' &&
                event.animationName.includes('game-pop')
            ) {
                pops.push(target.textContent ?? '');
            }
        });
    });
    const pops = () =>
        page.evaluate(() => {
            const list: unknown = Reflect.get(window, '__answerPops');
            return Array.isArray(list) ? list.map(String) : [];
        });

    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByLabel('Pitaj Suncokret').fill('Dodaj bosiljak');
    await chat.getByRole('button', { name: 'Pošalji' }).click();
    await chat.getByRole('button', { name: 'Odustani' }).click();
    await expect(chat.getByText('Potvrda je zabilježena.')).toBeVisible();
    await expect.poll(pops).toEqual(['Potvrda je zabilježena.']);

    // Reopened, the answer is simply there.
    await chat.getByRole('button', { name: 'Zatvori' }).click();
    await expect(chat).toHaveCount(0);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await expect(chat.getByText('Potvrda je zabilježena.')).toBeVisible();
    await page.waitForTimeout(200);
    expect(await pops()).toEqual(['Potvrda je zabilježena.']);
});

test('each step answered while in view pops its answer, even after an earlier one', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let requests = 0;
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        requests += 1;
        const step = (id: string) => [
            {
                type: 'tool-input-available',
                toolCallId: `cart-call-${id}`,
                toolName: 'addProductToCart',
                input: { productId: `plant-sort-${id}`, quantity: 1 },
            },
            {
                type: 'tool-approval-request',
                approvalId: `approval-${id}`,
                toolCallId: `cart-call-${id}`,
            },
        ];
        const chunks =
            requests === 1
                ? [
                      { type: 'start', messageId: 'assistant-two-steps' },
                      { type: 'start-step' },
                      ...step('a'),
                      ...step('b'),
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'tool-calls' },
                  ]
                : [
                      { type: 'start', messageId: 'assistant-two-steps' },
                      { type: 'finish', finishReason: 'stop' },
                  ];
        await route.fulfill({
            body: uiMessageStream(chunks),
            headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
            },
        });
    });
    await page.evaluate(() => {
        const pops: string[] = [];
        Reflect.set(window, '__answerPops', pops);
        document.addEventListener('animationstart', (event) => {
            const target = event.target;
            if (
                target instanceof HTMLElement &&
                target.getAttribute('role') === 'status' &&
                event.animationName.includes('game-pop')
            ) {
                pops.push(target.textContent ?? '');
            }
        });
    });
    const pops = () =>
        page.evaluate(() => {
            const list: unknown = Reflect.get(window, '__answerPops');
            return Array.isArray(list) ? list.length : 0;
        });

    await mount(<SuncokretChatHudStory />);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    const chat = page.getByRole('dialog', { name: 'Razgovor sa Suncokretom' });
    await chat.getByLabel('Pitaj Suncokret').fill('Dodaj dvije biljke');
    await chat.getByRole('button', { name: 'Pošalji' }).click();
    const refuse = chat.getByRole('button', { name: 'Odustani' });
    await expect(refuse).toHaveCount(2);
    await refuse.first().click();
    await expect.poll(pops).toBe(1);

    // Reopened with the first answer already there, the second still pops.
    await chat.getByRole('button', { name: 'Zatvori' }).click();
    await expect(chat).toHaveCount(0);
    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await expect(refuse).toHaveCount(1);
    await page.waitForTimeout(200);
    expect(await pops()).toBe(1);
    await refuse.click();
    await expect.poll(pops).toBe(2);
});

test('completed AI cart actions refresh the active shopping-cart query', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let cartReads = 0;
    let chatRequests = 0;
    await page.route('**/api/test/suncokret-shopping-cart', async (route) => {
        cartReads += 1;
        await route.fulfill({ body: cartReads.toString() });
    });
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        chatRequests += 1;
        const chunks =
            chatRequests === 1
                ? [
                      { type: 'start', messageId: 'assistant-cart-approval' },
                      { type: 'start-step' },
                      {
                          type: 'tool-input-available',
                          toolCallId: 'cart-call-1',
                          toolName: 'addProductToCart',
                          input: {
                              productId: 'plant-sort-458',
                              quantity: 1,
                          },
                      },
                      {
                          type: 'tool-approval-request',
                          approvalId: 'approval-cart-1',
                          toolCallId: 'cart-call-1',
                      },
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'tool-calls' },
                  ]
                : [
                      { type: 'start', messageId: 'assistant-cart-result' },
                      { type: 'start-step' },
                      {
                          type: 'tool-output-available',
                          toolCallId: 'cart-call-1',
                          output: { cartItemId: 42 },
                      },
                      { type: 'text-start', id: 'text-cart-result' },
                      {
                          type: 'text-delta',
                          id: 'text-cart-result',
                          delta: 'Dodano u košaricu.',
                      },
                      { type: 'text-end', id: 'text-cart-result' },
                      { type: 'finish-step' },
                      { type: 'finish', finishReason: 'stop' },
                  ];
        await route.fulfill({
            body: uiMessageStream(chunks),
            headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
            },
        });
    });

    await mount(<SuncokretChatHudStory observeShoppingCart />);
    await expect(page.getByLabel('Verzija košarice')).toHaveText('1');

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await page.getByLabel('Pitaj Suncokret').fill('Dodaj bosiljak');
    await page.getByRole('button', { name: 'Pošalji' }).click();
    await expect(page.getByRole('button', { name: 'Dopusti' })).toBeVisible();
    await expect(page.getByLabel('Verzija košarice')).toHaveText('1');
    expect(cartReads).toBe(1);

    await page.getByRole('button', { name: 'Dopusti' }).click();

    await expect(page.getByLabel('Verzija košarice')).toHaveText('2');
    expect(chatRequests).toBe(2);
    expect(cartReads).toBe(2);
});

test('completed AI cart actions refresh after a later stream error', async ({
    mount,
    page,
}) => {
    await mockSuncokretRoutes(page);
    let cartReads = 0;
    await page.route('**/api/test/suncokret-shopping-cart', async (route) => {
        cartReads += 1;
        await route.fulfill({ body: cartReads.toString() });
    });
    await page.route('**/api/ai/suncokret/chat', async (route) => {
        await route.fulfill({
            body: uiMessageStream([
                { type: 'start', messageId: 'assistant-cart-error' },
                { type: 'start-step' },
                {
                    type: 'tool-input-available',
                    toolCallId: 'cart-call-error',
                    toolName: 'addProductToCart',
                    input: {
                        productId: 'plant-sort-458',
                        quantity: 1,
                    },
                },
                {
                    type: 'tool-output-available',
                    toolCallId: 'cart-call-error',
                    output: { cartItemId: 43 },
                },
                {
                    type: 'error',
                    errorText:
                        'Model follow-up failed after the tool completed',
                },
            ]),
            headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
            },
        });
    });

    await mount(<SuncokretChatHudStory observeShoppingCart />);
    await expect(page.getByLabel('Verzija košarice')).toHaveText('1');

    await page.getByRole('button', { name: 'Suncokret AI' }).click();
    await page.getByLabel('Pitaj Suncokret').fill('Dodaj bosiljak');
    await page.getByRole('button', { name: 'Pošalji' }).click();

    await expect(page.getByLabel('Verzija košarice')).toHaveText('2');
    expect(cartReads).toBe(2);
});

async function dismissControlsHelp(page: Page) {
    await page.evaluate(() => {
        const seen = { dismissedAt: Date.now(), seenVersion: 3 };
        window.localStorage.setItem(
            'game-controls-tooltip-v1',
            JSON.stringify({ mobile: seen, tablet: seen, desktop: seen }),
        );
    });
}

test.describe('bottom-left button row', () => {
    test('folds behind a gear on phones while Suncokret makes way', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(MOBILE_VIEWPORT);
        await dismissControlsHelp(page);
        await mockSuncokretRoutes(page);
        await mount(<SuncokretChatHudStory controlsDock />);

        const sunflower = page.getByRole('button', { name: 'Suncokret AI' });
        const rotate = page.getByRole('button', { name: 'Okreni lijevo' });
        await expect(sunflower).toBeVisible();
        await expect(rotate).toBeHidden();

        await page.getByRole('button', { name: 'Prikaži gumbe' }).click();
        const gear = page.getByRole('button', { name: 'Sakrij gumbe' });
        await expect(gear).toHaveAttribute('aria-expanded', 'true');
        await expect(rotate).toBeVisible();
        await expect(sunflower).toBeHidden();

        // Once settled, the row stands on the gear's baseline, on screen.
        const gearBox = await gear.boundingBox();
        if (!gearBox) throw new Error('Missing gear bounds');
        const controls = page.locator(
            '[data-hud-controls-group] [data-hud-control]',
        );
        await expect(controls).toHaveCount(6);
        await expect
            .poll(() =>
                controls.evaluateAll((nodes) => [
                    ...new Set(
                        nodes.map((node) =>
                            Math.round(node.getBoundingClientRect().bottom),
                        ),
                    ),
                ]),
            )
            .toEqual([Math.round(gearBox.y + gearBox.height)]);
        const rightEdges = await controls.evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().right),
        );
        for (const right of rightEdges) {
            expect(right).toBeLessThanOrEqual(MOBILE_VIEWPORT.width);
        }

        await gear.click();
        await expect(
            page.getByRole('button', { name: 'Prikaži gumbe' }),
        ).toHaveAttribute('aria-expanded', 'false');
        await expect(rotate).toBeHidden();
        await expect(sunflower).toBeVisible();
    });

    test('stays out for the controls help and folding it closes the help', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(MOBILE_VIEWPORT);
        await mockSuncokretRoutes(page);
        await mount(<SuncokretChatHudStory controlsDock />);

        // The help opens by itself for a new player, pointing at its button.
        const help = page.locator('[data-controls-tooltip-hud="open"]');
        const helpButton = page.getByRole('button', {
            name: 'Sakrij kontrole',
        });
        await expect(help).toBeVisible();
        await expect(helpButton).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Sakrij gumbe' }),
        ).toHaveAttribute('aria-expanded', 'true');
        await expect(
            page.getByRole('button', { name: 'Suncokret AI' }),
        ).toBeHidden();

        const tail = page.locator('[data-controls-tooltip-tail]');
        const [tailBox, buttonBox] = await Promise.all([
            tail.boundingBox(),
            helpButton.boundingBox(),
        ]);
        if (!tailBox || !buttonBox) throw new Error('Missing help bounds');
        expect(
            Math.abs(
                tailBox.x +
                    tailBox.width / 2 -
                    (buttonBox.x + buttonBox.width / 2),
            ),
        ).toBeLessThanOrEqual(1.5);

        await page.getByRole('button', { name: 'Sakrij gumbe' }).click();
        await expect(help).toHaveCount(0);
        await expect(
            page.getByRole('button', { name: 'Prikaži gumbe' }),
        ).toHaveAttribute('aria-expanded', 'false');
        await expect(
            page.getByRole('button', { name: 'Okreni lijevo' }),
        ).toBeHidden();
        await expect(
            page.getByRole('button', { name: 'Suncokret AI' }),
        ).toBeVisible();
    });

    test('shows the whole row and no gear from tablets up', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 820, height: 1180 });
        await dismissControlsHelp(page);
        await mockSuncokretRoutes(page);
        await mount(<SuncokretChatHudStory controlsDock />);

        await expect(
            page.getByRole('button', { name: 'Okreni lijevo' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Što je novo' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Prikaži gumbe' }),
        ).toBeHidden();
        await expect(
            page.getByRole('button', { name: 'Suncokret AI' }),
        ).toBeVisible();
    });
});
