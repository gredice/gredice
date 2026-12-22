import { expect, test } from '@playwright/test';

test('redirects root to admin login page', async ({ request }) => {
    const response = await request.get('/', { maxRedirects: 0 });

    expect(response.status()).toBe(307);
    expect(response.headers().location).toBe('/admin');
});

test('shows login on admin page when signed out', async ({ page, request }) => {
    const response = await request.get('/admin', { maxRedirects: 0 });

    expect(response.status()).toBe(401);
    expect(response.headers().location).toBeUndefined();

    await page.goto('/admin');
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Google' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Nastavi sa Facebook' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();

    await expect(
        page.getByRole('button', { name: 'Prijavi se' }),
    ).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
});

for (const format of ['HTML', 'RSC']) {
    test(`keeps sensor data out of signed-out ${format} responses`, async ({
        request,
    }) => {
        const response = await request.get('/admin/sensors', {
            headers: format === 'RSC' ? { RSC: '1' } : { Accept: 'text/html' },
            // Next.js can redirect RSC requests to add its cache key.
            maxRedirects: format === 'RSC' ? 1 : 0,
        });

        const payload = await response.text();
        if (format === 'HTML') {
            expect(response.status()).toBe(401);
        } else {
            expect(response.headers()['content-type']).toContain(
                'text/x-component',
            );
            expect(payload.includes('NEXT_HTTP_ERROR_FALLBACK;401')).toBe(true);
        }

        // Check the whole stream, including data hidden by the login screen.
        for (const marker of [
            'sensorSignalcoId',
            'SensorServiceForm',
            'CreateSensorModal',
            'SensorMiniChart',
            'Nema senzora',
        ]) {
            expect(payload.includes(marker), marker).toBe(false);
        }
    });
}

test('renders logout outside the admin shell', async ({ request }) => {
    const response = await request.get('/logout', { maxRedirects: 0 });

    expect(response.status()).toBe(200);
    expect(response.headers().location).toBeUndefined();
});
