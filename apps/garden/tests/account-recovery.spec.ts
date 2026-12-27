import { expect, type Locator, type Page, test } from '@playwright/test';
import { errorMessages } from '../misc/errorMessages';

const verificationEndpoint = '/api/auth/send-verify-email';
const passwordResetEndpoint = '/api/auth/send-change-password-email';
const rawUpstreamError = 'smtp-provider-secret-debug-detail';

type RecoveryApiBehavior = {
    abort?: boolean;
    endpoint: string;
    status: number;
    waitForResponse?: () => Promise<void>;
};

async function mockRecoveryApi(page: Page, behavior: RecoveryApiBehavior) {
    const requests: unknown[] = [];

    await page.route('**/api/gredice/**', async (route) => {
        const { pathname } = new URL(route.request().url());

        if (pathname.endsWith('/api/auth/current-claims')) {
            await route.fulfill({
                body: JSON.stringify({ error: 'Unauthorized' }),
                contentType: 'application/json',
                status: 401,
            });
            return;
        }

        if (pathname.endsWith(behavior.endpoint)) {
            requests.push(route.request().postDataJSON());
            await behavior.waitForResponse?.();
            if (behavior.abort) {
                await route.abort('failed');
                return;
            }

            await route.fulfill({
                body: JSON.stringify(
                    behavior.status === 200
                        ? { message: 'Email sent' }
                        : { error: rawUpstreamError },
                ),
                contentType: 'application/json',
                status: behavior.status,
            });
            return;
        }

        await route.fulfill({
            body: JSON.stringify({ error: 'Not found' }),
            contentType: 'application/json',
            status: 404,
        });
    });

    return requests;
}

async function expectNoHorizontalOverflow(page: Page) {
    const viewport = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
    }));

    expect(viewport.clientWidth).toBe(320);
    expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);
}

async function expectMinimumHeight(locator: Locator, minimum: number) {
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.height).toBeGreaterThanOrEqual(minimum);
}

test.describe('Garden account recovery', () => {
    for (const [label, separator] of [
        ['fragment', '#'],
        ['legacy query', '?'],
    ]) {
        test(`consumes a verification ${label} once and clears credentials after interruption`, async ({
            page,
        }) => {
            const requests = await mockRecoveryApi(page, {
                abort: true,
                endpoint: '/api/auth/verify-email',
                status: 0,
            });
            const request = page.waitForRequest((req) =>
                req.url().endsWith('/api/auth/verify-email'),
            );
            const path = '/prijava/potvrda-emaila';
            await page.goto(`${path}${separator}token=test-verification`);
            expect(await (await request).headerValue('referer')).toBeNull();
            await expect(page).toHaveURL(path);
            await expect(
                page.getByText(
                    'Neuspješna potvrda email adrese. Pokušaj ponovno.',
                ),
            ).toBeVisible();
            expect(requests).toEqual([{ token: 'test-verification' }]);
        });
    }

    test('returns to the garden without passing the verification token in request URLs', async ({
        page,
    }) => {
        const requests = await mockRecoveryApi(page, {
            endpoint: '/api/auth/verify-email',
            status: 200,
        });
        const token = 'private-verification-token';
        const leaked: string[] = [];
        page.on('request', (request) => {
            if (
                request.url().includes(token) ||
                request.headers().referer?.includes(token)
            ) {
                leaked.push(request.method());
            }
        });
        await page.goto(`/prijava/potvrda-emaila#token=${token}`);
        await expect(page).toHaveURL('/');
        expect(requests).toEqual([{ token }]);
        expect(leaked).toEqual([]);
    });

    test('explains how to replace a verification link issued before account binding', async ({
        page,
    }) => {
        await mockRecoveryApi(page, {
            endpoint: '/api/auth/verify-email',
            status: 400,
        });
        await page.goto('/prijava/potvrda-emaila#token=old');
        await expect(
            page.getByText(/Prijavi se emailom i zaporkom/),
        ).toBeVisible();
        await expect(page).toHaveURL('/prijava/potvrda-emaila');
    });

    test('offers a new link when an old password reset expires', async ({
        page,
    }) => {
        await mockRecoveryApi(page, {
            endpoint: '/api/auth/change-password',
            status: 400,
        });
        await page.goto('/prijava/promjena-zaporke#token=old');
        await page.locator('#password').fill('example one');
        await page.locator('#confirmPassword').fill('example one');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(
            page.getByRole('link', { name: 'Zatraži novu poveznicu' }),
        ).toHaveAttribute('href', '/prijava/zaboravljena-zaporka');
        await expect(page).toHaveURL('/prijava/promjena-zaporke');
    });

    test('clears ambiguous links without verifying either credential', async ({
        page,
    }) => {
        const requests = await mockRecoveryApi(page, {
            endpoint: '/api/auth/verify-email',
            status: 200,
        });
        const path = '/prijava/potvrda-emaila';
        await page.goto(`${path}?token=first#token=second`);
        await expect(
            page.getByText('Nedostaje poveznica za potvrdu email adrese.'),
        ).toBeVisible();
        await expect(page).toHaveURL(path);
        expect(requests).toEqual([]);
    });

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
    });

    test('resends verification email and shows the correct mobile confirmation', async ({
        page,
    }) => {
        const requests = await mockRecoveryApi(page, {
            endpoint: verificationEndpoint,
            status: 200,
        });

        await page.goto(
            '/prijava/potvrda-emaila/posalji#email=farmer%2Btest%40example.com',
        );

        const resendButton = page.getByRole('button', {
            name: 'Pošalji ponovno',
        });
        await expect(page).toHaveURL('/prijava/potvrda-emaila/posalji');
        await expectMinimumHeight(resendButton, 44);
        await expectNoHorizontalOverflow(page);
        await resendButton.click();

        await expect(page).toHaveURL('/prijava/potvrda-emaila/poslano');
        await expect(
            page.getByText('Provjeri svoj email za potvrdu email adrese'),
        ).toBeVisible();
        await expect(page.getByText(/promjene zaporke/u)).toHaveCount(0);
        await expectMinimumHeight(
            page.getByRole('link', { name: 'Povratak' }),
            44,
        );
        await expectNoHorizontalOverflow(page);
        expect(requests).toEqual([{ email: 'farmer+test@example.com' }]);
    });

    test('keeps verification failures bounded and retryable', async ({
        page,
    }) => {
        await mockRecoveryApi(page, {
            endpoint: verificationEndpoint,
            status: 500,
        });

        await page.goto(
            '/prijava/potvrda-emaila/posalji?email=farmer%40example.com',
        );
        const resendButton = page.getByRole('button', {
            name: 'Pošalji ponovno',
        });
        await resendButton.click();

        await expect(
            page.getByText(errorMessages.verificationEmail, { exact: true }),
        ).toBeVisible();
        await expect(page.getByText(rawUpstreamError)).toHaveCount(0);
        await expect(page).toHaveURL(/\/prijava\/potvrda-emaila\/posalji/u);
        await expect(resendButton).toBeEnabled();
        await expectNoHorizontalOverflow(page);
    });

    test('turns verification transport failures into the same bounded error', async ({
        page,
    }) => {
        await mockRecoveryApi(page, {
            abort: true,
            endpoint: verificationEndpoint,
            status: 0,
        });

        await page.goto(
            '/prijava/potvrda-emaila/posalji?email=farmer%40example.com',
        );
        const resendButton = page.getByRole('button', {
            name: 'Pošalji ponovno',
        });
        await resendButton.click();

        await expect(
            page.getByText(errorMessages.verificationEmail, { exact: true }),
        ).toBeVisible();
        await expect(resendButton).toBeEnabled();
    });

    test('submits password recovery with mobile-safe input and controls', async ({
        page,
    }) => {
        const requests = await mockRecoveryApi(page, {
            endpoint: passwordResetEndpoint,
            status: 200,
        });

        await page.goto(
            '/prijava/zaboravljena-zaporka?email=farmer%40example.com',
        );

        const emailInput = page.getByLabel('Email');
        const submitButton = page.getByRole('button', {
            name: 'Pošalji email',
        });
        const inputFontSize = await emailInput.evaluate((input) =>
            Number.parseFloat(getComputedStyle(input).fontSize),
        );
        const inputControlHeight = await emailInput.evaluate(
            (input) => input.parentElement?.getBoundingClientRect().height ?? 0,
        );

        expect(inputFontSize).toBeGreaterThanOrEqual(16);
        expect(inputControlHeight).toBeGreaterThanOrEqual(44);
        await expectMinimumHeight(submitButton, 44);
        await expectNoHorizontalOverflow(page);
        await submitButton.click();

        await expect(page).toHaveURL('/prijava/zaboravljena-zaporka/poslano');
        await expect(
            page.getByText('Provjeri svoj email za nastavak promjene zaporke'),
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);
        expect(requests).toEqual([{ email: 'farmer@example.com' }]);
    });

    test('shows a bounded password recovery error without leaking response details', async ({
        page,
    }) => {
        const behavior: RecoveryApiBehavior = {
            endpoint: passwordResetEndpoint,
            status: 404,
        };
        const requests = await mockRecoveryApi(page, behavior);

        await page.goto(
            '/prijava/zaboravljena-zaporka?email=farmer%40example.com',
        );
        const submitButton = page.getByRole('button', {
            name: 'Pošalji email',
        });
        await submitButton.click();

        await expect(
            page.getByRole('alert').filter({
                hasText: errorMessages.forgotPasswordEmail,
            }),
        ).toBeVisible();
        await expect(page.getByText(rawUpstreamError)).toHaveCount(0);
        await expect(page).toHaveURL(/\/prijava\/zaboravljena-zaporka/u);
        await expect(submitButton).toBeEnabled();
        await expectNoHorizontalOverflow(page);
        const email = page.getByLabel('Email');
        await expect(email).toHaveAccessibleDescription(
            errorMessages.forgotPasswordEmail,
        );
        await expect(email).toHaveValue('farmer@example.com');

        const retry = Promise.withResolvers<void>();
        behavior.status = 200;
        behavior.waitForResponse = () => retry.promise;
        await email.press('Enter');
        await expect(email).toBeDisabled();
        await expect(
            page.getByRole('button', { name: /Slanje emaila/ }),
        ).toBeDisabled();
        await expect(page.locator('form').getByRole('alert')).toHaveCount(0);
        retry.resolve();
        await expect(page).toHaveURL('/prijava/zaboravljena-zaporka/poslano');
        expect(requests).toEqual([
            { email: 'farmer@example.com' },
            { email: 'farmer@example.com' },
        ]);
    });

    test('validates matching passwords and recovers from transport failures', async ({
        page,
    }) => {
        const behavior: RecoveryApiBehavior = {
            endpoint: '/api/auth/change-password',
            abort: true,
            status: 200,
        };
        const requests = await mockRecoveryApi(page, behavior);
        await page.goto('/prijava/promjena-zaporke#token=fixture');
        await expect(page).toHaveURL('/prijava/promjena-zaporke');
        const password = page.getByLabel('Nova zaporka');
        const confirmation = page.getByLabel('Potvrda nove zaporke');
        const save = page.getByRole('button', { name: 'Spremi' });
        const alert = page.locator('form').getByRole('alert');
        await password.fill('example one');
        await confirmation.fill('example two');
        await save.click();
        await expect(alert).toHaveText(errorMessages.passwordsDontMatch);
        await expect(confirmation).toHaveAccessibleDescription(
            errorMessages.passwordsDontMatch,
        );
        expect(requests).toHaveLength(0);

        await confirmation.fill('example one');
        await expect(alert).toHaveCount(0);
        await save.click();
        await expect(alert).toHaveText(errorMessages.changePassword);
        await expect(password).toHaveValue('example one');
        await expect(confirmation).toHaveValue('example one');
        const retry = Promise.withResolvers<void>();
        behavior.abort = false;
        behavior.waitForResponse = () => retry.promise;
        await confirmation.press('Enter');
        await expect(password).toBeDisabled();
        await expect(confirmation).toBeDisabled();
        await expect(
            page.getByRole('button', { name: /Spremanje zaporke/ }),
        ).toBeDisabled();
        await expect(alert).toHaveCount(0);
        retry.resolve();
        await expect(page).toHaveURL('/prijava/promjena-zaporke/uspijeh');
        expect(requests).toEqual([
            { password: 'example one', token: 'fixture' },
            { password: 'example one', token: 'fixture' },
        ]);
    });
});
