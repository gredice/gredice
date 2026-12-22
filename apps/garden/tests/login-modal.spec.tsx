import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page, Route } from '@playwright/test';
import { LoginModalStory } from './LoginModalStory';
import { settleMotion } from './motionTestSupport';

type AuthResponse = {
    body: unknown;
    status: number;
};

type AuthApiOptions = {
    login?: AuthResponse;
    register?: AuthResponse;
};

async function fulfillJson(route: Route, response: AuthResponse) {
    await route.fulfill({
        body: JSON.stringify(response.body),
        contentType: 'application/json',
        status: response.status,
    });
}

async function mockAuthApi(page: Page, options: AuthApiOptions = {}) {
    const loginRequests: unknown[] = [];
    const registerRequests: unknown[] = [];

    await page.route('**/api/gredice/**', async (route) => {
        const request = route.request();
        const { pathname } = new URL(request.url());

        if (pathname.endsWith('/api/auth/last-login')) {
            await fulfillJson(route, { body: {}, status: 200 });
            return;
        }

        if (pathname.endsWith('/api/auth/login')) {
            loginRequests.push(request.postDataJSON());
            await fulfillJson(
                route,
                options.login ?? { body: {}, status: 200 },
            );
            return;
        }

        if (pathname.endsWith('/api/auth/register')) {
            registerRequests.push(request.postDataJSON());
            await fulfillJson(
                route,
                options.register ?? { body: {}, status: 201 },
            );
            return;
        }

        throw new Error(`Unexpected authentication request: ${pathname}`);
    });

    return { loginRequests, registerRequests };
}

async function inspectEnterAnimation(locator: Locator) {
    return locator.evaluate((element) => {
        if (!(element instanceof HTMLElement)) {
            throw new Error('Expected an HTML transition element');
        }

        const animation = element.getAnimations()[0];
        if (!animation) {
            throw new Error('Expected an active content transition');
        }

        animation.pause();
        animation.currentTime = 0;

        const timing = animation.effect?.getTiming();
        const duration = Number(timing?.duration ?? 0);
        const initialStyle = window.getComputedStyle(element);
        const initialTransform = initialStyle.transform;
        const initialTranslateY =
            initialTransform === 'none'
                ? 0
                : new DOMMatrix(initialTransform).m42;
        const initialOpacity = Number(initialStyle.opacity);

        animation.currentTime = duration;

        const finalStyle = window.getComputedStyle(element);
        const finalTransform = finalStyle.transform;
        const finalTranslateY =
            finalTransform === 'none' ? 0 : new DOMMatrix(finalTransform).m42;

        return {
            duration,
            easing: initialStyle.animationTimingFunction,
            finalOpacity: Number(finalStyle.opacity),
            finalTranslateY,
            initialOpacity,
            initialTranslateY,
        };
    });
}

async function inspectKeyboardFocus(locator: Locator) {
    return locator.evaluate((element) => {
        if (!(element instanceof HTMLElement)) {
            throw new Error('Expected an HTML focus target');
        }

        const clippingAncestors: string[] = [];
        let ancestor = element.parentElement;

        while (ancestor && ancestor.getAttribute('role') !== 'dialog') {
            const style = window.getComputedStyle(ancestor);
            if (
                style.overflowX === 'hidden' ||
                style.overflowX === 'clip' ||
                style.overflowY === 'hidden' ||
                style.overflowY === 'clip'
            ) {
                clippingAncestors.push(
                    ancestor.getAttribute('data-testid') ??
                        ancestor.className ??
                        ancestor.tagName,
                );
            }
            ancestor = ancestor.parentElement;
        }

        return {
            clippingAncestors,
            focused: document.activeElement === element,
        };
    });
}

function centerY(bounds: { height: number; y: number } | null) {
    if (!bounds) {
        throw new Error('Expected modal bounds');
    }

    return bounds.y + bounds.height / 2;
}

test.beforeEach(async ({ page }) => {
    await mockAuthApi(page);
});

test('animates login providers into the email form and focuses email', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory />);

    const dialog = page.getByRole('dialog', { name: 'Prijava' });
    const content = page.getByTestId('auth-content-transition');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zatvori' })).toHaveCount(0);
    await expect(content).toHaveAttribute('data-auth-content', 'providers');
    await expect(page.getByRole('tab', { name: 'Prijava' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Registracija' })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Google' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Facebook' }),
    ).toBeVisible();
    expect(
        await content.evaluate((element) => element.getAnimations().length),
    ).toBe(0);

    await page.waitForTimeout(220);
    const modalCenterBefore = centerY(await dialog.boundingBox());

    const hero = dialog.locator('img').first();
    const heroRatio = await hero.evaluate((element) => {
        const { height, width } = element.getBoundingClientRect();
        return width / height;
    });
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    // Hold the form's entrance where it is, so it can be inspected after
    // the hero has been watched; then watch the hero while its row folds
    // away. It shrinks and fades whole; the row never squashes it flat.
    const folding = await content.evaluate(async (element) => {
        for (const animation of element.getAnimations()) animation.pause();
        const hero = document.querySelector('[role="dialog"] img');
        const frame = hero?.parentElement?.parentElement;
        const ratios: number[] = [];
        for (let frameIndex = 0; frameIndex < 30; frameIndex++) {
            const running = frame
                ?.getAnimations({ subtree: true })
                .some((animation) => animation.playState === 'running');
            if (!hero || !running) break;
            const { height, width } = hero.getBoundingClientRect();
            if (height > 0) ratios.push(width / height);
            await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        return ratios;
    });
    expect(folding.length).toBeGreaterThan(0);
    for (const ratio of folding) {
        expect(ratio).toBeCloseTo(heroRatio, 1);
    }

    await expect(content).toHaveAttribute('data-auth-content', 'email');
    await expect(page.getByRole('tab', { name: 'Prijava' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Registracija' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();
    // The form starts partly drawn, so the card is never blank between
    // the two steps.
    expect(await inspectEnterAnimation(content)).toMatchObject({
        duration: 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        finalOpacity: 1,
        finalTranslateY: 0,
        initialOpacity: 0.35,
        initialTranslateY: 8,
    });
    expect(centerY(await dialog.boundingBox())).toBeCloseTo(
        modalCenterBefore,
        0,
    );
});

/** Records the card's box on every frame until `readCardBoxes` is called. */
async function recordCardBoxes(page: Page) {
    await page.evaluate(() => {
        const boxes: { height: number; top: number }[] = [];
        Reflect.set(window, '__loginCardBoxes', boxes);
        Reflect.set(window, '__loginCardBoxesDone', false);
        const sample = () => {
            if (Reflect.get(window, '__loginCardBoxesDone')) return;
            const card = document.querySelector('[role="dialog"]');
            if (card) {
                const { height, top } = card.getBoundingClientRect();
                boxes.push({ height, top });
            }
            requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
    });
}

async function readCardBoxes(page: Page) {
    return page.evaluate(() => {
        Reflect.set(window, '__loginCardBoxesDone', true);
        const boxes: unknown = Reflect.get(window, '__loginCardBoxes');
        if (!Array.isArray(boxes)) return [];
        return boxes.flatMap((box: unknown) =>
            box &&
            typeof box === 'object' &&
            'height' in box &&
            'top' in box &&
            typeof box.height === 'number' &&
            typeof box.top === 'number'
                ? [{ height: box.height, top: box.top }]
                : [],
        );
    });
}

/** Whether the step is easing its height right now. */
async function stepHeightEases(content: Locator) {
    return content.evaluate((element) =>
        (element.parentElement?.getAnimations() ?? []).some(
            (animation) =>
                animation instanceof CSSAnimation &&
                animation.animationName.includes('game-step-height'),
        ),
    );
}

for (const { name, guest } of [
    { name: 'the sign-in card', guest: false },
    { name: 'the start screen', guest: true },
]) {
    test(`${name} takes the next step's height in one ease, without jumping`, async ({
        mount,
        page,
    }) => {
        await mount(<LoginModalStory guest={guest} />);

        const dialog = page.getByRole('dialog', {
            exact: true,
            name: 'Prijava',
        });
        const content = page.getByTestId('auth-content-transition');
        await expect(dialog).toBeVisible();
        await settleMotion(dialog);

        // The form is taller than the providers. The card is centred, so
        // taking that height at once would throw its top edge up, before
        // the folding hero brings it part of the way back.
        await recordCardBoxes(page);
        await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
        expect(await stepHeightEases(content)).toBe(true);
        await expect(content).toHaveAttribute('data-auth-content', 'email');
        await settleMotion(dialog);
        const forward = await readCardBoxes(page);
        const first = forward.at(0);
        const last = forward.at(-1);
        if (!first || !last) throw new Error('Expected recorded card boxes');
        expect(Math.abs(last.height - first.height)).toBeGreaterThan(4);
        for (const box of forward) {
            expect(box.top).toBeGreaterThanOrEqual(
                Math.min(first.top, last.top) - 2,
            );
            expect(box.top).toBeLessThanOrEqual(
                Math.max(first.top, last.top) + 2,
            );
        }
        // Settled, nothing clips the form any more.
        expect(await stepHeightEases(content)).toBe(false);

        // And back to the providers.
        await recordCardBoxes(page);
        await page
            .getByRole('button', { name: 'Natrag na druge načine prijave' })
            .click();
        expect(await stepHeightEases(content)).toBe(true);
        await expect(content).toHaveAttribute('data-auth-content', 'providers');
        await settleMotion(dialog);
        const back = await readCardBoxes(page);
        const backFirst = back.at(0);
        const backLast = back.at(-1);
        if (!backFirst || !backLast) {
            throw new Error('Expected recorded card boxes');
        }
        expect(backLast.height).toBeCloseTo(first.height, 0);
        for (const box of back) {
            expect(box.top).toBeGreaterThanOrEqual(
                Math.min(backFirst.top, backLast.top) - 2,
            );
            expect(box.top).toBeLessThanOrEqual(
                Math.max(backFirst.top, backLast.top) + 2,
            );
        }
    });
}

test('the hero fades out whole before its row folds', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory />);

    const dialog = page.getByRole('dialog', { exact: true, name: 'Prijava' });
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);
    // Every frame: how much of the hero its row still shows, and how
    // opaque the hero is by then.
    await page.evaluate(() => {
        const frames: { opacity: number; shown: number }[] = [];
        Reflect.set(window, '__loginHeroFrames', frames);
        const started = performance.now();
        const sample = () => {
            const hero = document.querySelector('[role="dialog"] img');
            const row = hero?.parentElement;
            const frame = row?.parentElement;
            if (hero && row && frame) {
                const heroBox = hero.getBoundingClientRect();
                const rowBox = row.getBoundingClientRect();
                const visible =
                    Math.min(heroBox.bottom, rowBox.bottom) -
                    Math.max(heroBox.top, rowBox.top);
                frames.push({
                    opacity:
                        Number(getComputedStyle(hero).opacity) *
                        Number(getComputedStyle(frame).opacity),
                    shown:
                        heroBox.height > 0
                            ? Math.max(0, visible) / heroBox.height
                            : 0,
                });
            }
            if (performance.now() - started < 1500) {
                requestAnimationFrame(sample);
            }
        };
        requestAnimationFrame(sample);
    });

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    await expect(page.getByLabel('Email')).toBeFocused();
    await settleMotion(dialog);

    const frames = await page.evaluate(() => {
        const list: unknown = Reflect.get(window, '__loginHeroFrames');
        if (!Array.isArray(list)) return [];
        return list.flatMap((frame: unknown) =>
            frame &&
            typeof frame === 'object' &&
            'opacity' in frame &&
            'shown' in frame &&
            typeof frame.opacity === 'number' &&
            typeof frame.shown === 'number'
                ? [{ opacity: frame.opacity, shown: frame.shown }]
                : [],
        );
    });
    // It was whole and solid, and it ends folded away.
    expect(frames.at(0)).toEqual({ opacity: 1, shown: 1 });
    expect(frames.at(-1)?.shown).toBeLessThan(0.05);
    // Wherever the row cuts into the hero, the hero has all but gone.
    for (const frame of frames) {
        if (frame.shown < 0.85) expect(frame.opacity).toBeLessThan(0.15);
    }
});

test('going back during the email step resumes from the visible height', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory />);
    await settleMotion(page.getByRole('dialog'));
    const content = page.getByTestId('auth-content-transition');
    const frame = content.locator('..');
    const start = await frame.evaluate((node) => node.clientHeight);
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    // Hold the frame mid-fold and wait for ResizeObserver to see that frame.
    const midway = await frame.evaluate(async (node) => {
        const height = node
            .getAnimations()
            .find(
                (animation) =>
                    animation instanceof CSSAnimation &&
                    animation.animationName.includes('game-step-height'),
            );
        if (!height?.effect) throw new Error('No step height animation');
        height.pause();
        const { duration, delay } = height.effect.getComputedTiming();
        height.currentTime = (delay ?? 0) + Number(duration) / 2;
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        return node.clientHeight;
    });
    expect(midway).toBeGreaterThan(start + 10);
    await page
        .getByRole('button', { name: 'Natrag na druge načine prijave' })
        .dispatchEvent('click');
    await expect(content).toHaveAttribute('data-auth-content', 'providers');
    const reversed = await frame.evaluate((node) => {
        const height = node.getAnimations()[0];
        const shown = node.clientHeight;
        height?.play();
        return shown;
    });
    expect(reversed).toBeCloseTo(midway, 0);
    await settleMotion(frame);
    expect(await frame.evaluate((node) => node.clientHeight)).toBe(start);
});

test("the card takes the next step's height at once under reduced motion", async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<LoginModalStory guest />);

    const dialog = page.getByRole('dialog', { exact: true, name: 'Prijava' });
    const content = page.getByTestId('auth-content-transition');
    await expect(dialog).toBeVisible();
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();

    await expect(content).toHaveAttribute('data-auth-content', 'email');
    expect(await stepHeightEases(content)).toBe(false);
    // The greeting line that offers the guest button is gone with it.
    await expect(
        dialog.getByText('Kreni odmah kao gost ili se prijavi u svoj vrt.'),
    ).toBeHidden();
});

test('keeps login and registration inside email and restores provider focus on back', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory />);

    const content = page.getByTestId('auth-content-transition');
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    await expect(page.getByLabel('Email')).toBeFocused();

    await page.getByRole('tab', { name: 'Registracija' }).click();

    await expect(content).toHaveAttribute('data-auth-content', 'email');
    await expect(page.getByLabel('Ponovi zaporku')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Registriraj se' }),
    ).toBeVisible();

    await page
        .getByRole('button', { name: 'Natrag na druge načine prijave' })
        .click();

    await expect(content).toHaveAttribute('data-auth-content', 'providers');
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Google' }),
    ).toBeVisible();
    expect(await inspectEnterAnimation(content)).toMatchObject({
        duration: 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        finalOpacity: 1,
        finalTranslateY: 0,
        initialOpacity: 0.35,
        initialTranslateY: -8,
    });

    const emailTrigger = page.getByRole('button', {
        name: 'Nastavi s emailom',
    });
    // The step is clipped only while it eases to its height, with room for
    // the focus ring. Settled, nothing clips the ring.
    await expect.poll(() => stepHeightEases(content)).toBe(false);
    const focusPresentation = await inspectKeyboardFocus(emailTrigger);
    expect(focusPresentation.focused).toBe(true);
    expect(focusPresentation.clippingAncestors).toEqual([]);
});

test('keeps a registration default hidden until email is selected', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory defaultTab="register" />);

    await expect(page.getByRole('tab', { name: 'Registracija' })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Google' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();

    await expect(
        page.getByRole('tab', { name: 'Registracija' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Ponovi zaporku')).toBeVisible();
});

test('preserves login submission and error feedback', async ({
    mount,
    page,
}) => {
    await page.unrouteAll({ behavior: 'wait' });
    const recorded = await mockAuthApi(page, {
        login: {
            body: { errorCode: 'invalid_credentials', leftAttempts: 2 },
            status: 401,
        },
    });
    await mount(<LoginModalStory />);

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    await page.getByLabel('Email').fill('vrtlar@example.com');
    await page.getByLabel('Zaporka').fill('pogresna-zaporka');
    await page.getByRole('button', { name: 'Prijava' }).click();

    await expect(
        page.getByText('Prijava nije uspjela. Preostalo pokušaja: 2.'),
    ).toBeVisible();
    expect(recorded.loginRequests).toEqual([
        { email: 'vrtlar@example.com', password: 'pogresna-zaporka' },
    ]);
});

test('allows an email login retry after a network error', async ({
    mount,
    page,
}) => {
    const retry = Promise.withResolvers<void>();
    let attempts = 0;
    await page.route('**/api/auth/login', async (route) => {
        attempts++;
        if (attempts === 1) return route.abort('failed');
        await retry.promise;
        await fulfillJson(route, {
            body: { errorCode: 'invalid_credentials', leftAttempts: 2 },
            status: 401,
        });
    });
    await mount(<LoginModalStory />);
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    const email = page.getByLabel('Email');
    const password = page.getByLabel('Zaporka');
    const submit = page.getByRole('button', { name: /Prijava/ });
    const alert = page.getByRole('tabpanel').getByRole('alert');
    await email.fill('vrtlar@example.com');
    await password.fill('pogresna-zaporka');
    await submit.click();
    await expect(alert).toContainText('Prijava nije uspjela. Pokušaj ponovno.');
    await expect(submit).toBeEnabled();
    await expect(password).toHaveValue('pogresna-zaporka');

    await password.press('Enter');
    await expect(submit).toBeDisabled();
    await expect(email).toBeDisabled();
    await expect(password).toBeDisabled();
    await expect(alert).toHaveCount(0);
    retry.resolve();
    await expect(alert).toContainText('Preostalo pokušaja: 2.');
    expect(attempts).toBe(2);
});

test('preserves registration submission and error feedback', async ({
    mount,
    page,
}) => {
    await page.unrouteAll({ behavior: 'wait' });
    const recorded = await mockAuthApi(page, {
        register: { body: {}, status: 500 },
    });
    await mount(<LoginModalStory />);

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    const registrationTab = page.getByRole('tab', { name: 'Registracija' });
    await registrationTab.click();
    await expect(registrationTab).toHaveAttribute('aria-selected', 'true');

    const registrationPanel = page.getByRole('tabpanel');
    const registrationButton = registrationPanel.getByRole('button', {
        name: 'Registriraj se',
    });
    const registrationEmail = registrationPanel.getByLabel('Email');
    const registrationPassword = registrationPanel.getByLabel('Zaporka', {
        exact: true,
    });
    const registrationRepeatPassword =
        registrationPanel.getByLabel('Ponovi zaporku');
    await expect(registrationEmail).toBeFocused();
    await registrationEmail.fill('nova@example.com');
    await registrationPassword.fill('sigurna-zaporka');
    await registrationRepeatPassword.fill('sigurna-zaporka');
    await expect(registrationEmail).toHaveValue('nova@example.com');
    await expect(registrationPassword).toHaveValue('sigurna-zaporka');
    await expect(registrationRepeatPassword).toHaveValue('sigurna-zaporka');
    await expect(registrationButton).toBeEnabled();
    await registrationButton.click();

    await expect(
        page.getByText('Registracija nije uspjela. Pokušaj ponovno.'),
    ).toBeVisible();
    expect(recorded.registerRequests).toEqual([
        { email: 'nova@example.com', password: 'sigurna-zaporka' },
    ]);
    await expect(page.getByTestId('last-router-push')).toHaveText('none');
});

test('uses opacity-only 120 ms transitions with reduced motion in both directions', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<LoginModalStory />);

    const content = page.getByTestId('auth-content-transition');
    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();

    expect(await inspectEnterAnimation(content)).toMatchObject({
        duration: 120,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        finalOpacity: 1,
        finalTranslateY: 0,
        initialOpacity: 0.35,
        initialTranslateY: 0,
    });

    await page
        .getByRole('button', { name: 'Natrag na druge načine prijave' })
        .click();

    await expect(content).toHaveAttribute('data-auth-content', 'providers');
    expect(await inspectEnterAnimation(content)).toMatchObject({
        duration: 120,
        initialOpacity: 0.35,
        initialTranslateY: 0,
    });
});

test('supports a controlled dismissible mode without changing the legacy default', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory controlled dismissible />);

    await page.getByRole('button', { name: 'Zatvori' }).click();

    await expect(page.getByRole('dialog', { name: 'Prijava' })).toBeHidden();
    await expect(page.getByTestId('login-modal-open-state')).toHaveText(
        'closed',
    );
    await expect(page.getByTestId('login-modal-open-change-count')).toHaveText(
        '1',
    );
    await expect(page.locator('a[href="https://www.gredice.com"]')).toHaveCount(
        0,
    );
});

test('closes controlled mode and reports successful password authentication once', async ({
    mount,
    page,
}) => {
    await page.unrouteAll({ behavior: 'wait' });
    const recorded = await mockAuthApi(page);
    await mount(<LoginModalStory controlled dismissible />);

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    await page.getByLabel('Email').fill('vrtlar@example.com');
    await page.getByLabel('Zaporka').fill('sigurna-zaporka');
    await page.getByRole('button', { name: 'Prijava' }).click();

    await expect(page.getByTestId('login-modal-open-state')).toHaveText(
        'closed',
    );
    await expect(page.getByTestId('login-modal-open-change-count')).toHaveText(
        '1',
    );
    await expect(
        page.getByTestId('login-modal-authenticated-count'),
    ).toHaveText('1');
    expect(recorded.loginRequests).toEqual([
        { email: 'vrtlar@example.com', password: 'sigurna-zaporka' },
    ]);
});

test('greets a guest on the start screen and keeps the guest button out of the email form', async ({
    mount,
    page,
}) => {
    await mount(<LoginModalStory guest />);

    await expect(
        page.getByRole('dialog', { exact: true, name: 'Prijava' }),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Tvoj vrt te čeka' }),
    ).toBeVisible();
    const guestButton = page.getByRole('button', {
        exact: true,
        name: 'Nastavi kao gost',
    });
    await guestButton.click();
    await expect(page.getByTestId('login-modal-guest-count')).toHaveText('1');

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();

    await expect(guestButton).toHaveCount(0);
    // Phones zoom into fields with text smaller than 16 px.
    const emailFontSize = await page
        .getByLabel('Email')
        .evaluate((element) =>
            Number.parseFloat(window.getComputedStyle(element).fontSize),
        );
    expect(emailFontSize).toBeGreaterThanOrEqual(16);
});

for (const [name, viewport] of Object.entries({
    desktop: { height: 720, width: 1280 },
    phone: { height: 844, width: 390 },
})) {
    test(`keeps the gredice.com banner above the backdrop and clear of the card on ${name}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await mount(<LoginModalStory guest />);

        const dialog = page.getByRole('dialog', { name: 'Prijava' });
        const banner = page.locator('a[href="https://www.gredice.com"]');
        await expect(dialog).toBeVisible();
        await expect(banner).toBeVisible();
        await banner.evaluate((element) =>
            Promise.all(
                element.getAnimations().map((animation) => animation.finished),
            ),
        );

        // Nothing covers the banner, so a press reaches its link.
        const reachesBanner = await banner.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const topElement = document.elementFromPoint(
                bounds.x + bounds.width / 2,
                bounds.y + bounds.height / 2,
            );
            return topElement !== null && element.contains(topElement);
        });
        expect(reachesBanner).toBe(true);

        // The tallest view, registration, still starts below the banner.
        await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
        await page.getByRole('tab', { name: 'Registracija' }).click();
        await expect(page.getByLabel('Ponovi zaporku')).toBeVisible();
        await expect
            .poll(async () => {
                const bannerBounds = await banner.boundingBox();
                const dialogBounds = await dialog.boundingBox();
                if (!bannerBounds || !dialogBounds) {
                    return Number.NEGATIVE_INFINITY;
                }
                return dialogBounds.y - (bannerBounds.y + bannerBounds.height);
            })
            .toBeGreaterThanOrEqual(8);
    });
}

for (const provider of ['google', 'facebook'] as const) {
    test(`starts ${provider} OAuth with a provider-matched Outlet continuation`, async ({
        mount,
        page,
    }) => {
        let requestedUrl: string | undefined;
        const gardenOrigin = new URL(page.url()).origin;
        await page.route(`**/api/auth/${provider}**`, async (route) => {
            requestedUrl = route.request().url();
            await route.abort('aborted');
        });
        await mount(
            <LoginModalStory
                controlled
                dismissible
                returnTo="/outlet?rezervacija=1&ponuda=302"
            />,
        );

        await page
            .getByRole('button', {
                name: `Nastavi sa ${provider === 'google' ? 'Google' : 'Facebook'}`,
            })
            .click();
        await expect.poll(() => requestedUrl).not.toBeUndefined();

        const authUrl = new URL(requestedUrl ?? 'https://invalid.local');
        const callbackUrl = new URL(
            authUrl.searchParams.get('redirect') ?? 'https://invalid.local',
        );
        expect(authUrl.pathname).toBe(`/api/auth/${provider}`);
        expect(callbackUrl.origin).toBe(gardenOrigin);
        expect(callbackUrl.pathname).toBe(
            `/prijava/${provider}-prijava/povratak`,
        );
        expect(callbackUrl.searchParams.getAll('returnTo')).toEqual([
            '/outlet?ponuda=302&rezervacija=1',
        ]);
        expect(callbackUrl.hash).toBe('');
    });
}
