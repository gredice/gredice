import { expect, test } from './fixtures';

for (const width of [360, 1280]) {
    test.describe(`pricing examples at ${width}px`, () => {
        test.use({
            javaScriptEnabled: width !== 360,
            viewport: { width, height: 800 },
        });

        test('the initial page supports keyboard disclosure and never shows incomplete totals', async ({
            page,
            request,
        }) => {
            test.slow();
            const response = await page.goto('/cjenik', {
                waitUntil: 'domcontentloaded',
            });
            expect(response?.status()).toBe(200);
            await expect(page.locator('h1')).toHaveText(
                'Koliko košta vlastita gredica?',
            );
            const examples = page.locator('#primjeri');
            const disclosures = examples.locator('details');
            await expect(disclosures).toHaveCount(2);
            await expect(examples.locator('summary').first()).toBeInViewport();
            await expect(examples.locator('summary')).toHaveText([
                /Početna sadnja/,
                /Briga tijekom odabranog mjeseca/,
            ]);
            await expect(examples.locator('a[href="/dostava"]')).toBeVisible();
            await expect(page.locator('#suncokreti')).toContainText(
                'nadopunjuješ saldo',
            );
            await expect(page.locator('a[href="/planovi-sadnje"]')).toHaveCount(
                0,
            );

            // The isolated CI directory has no published snapshot. Exercise its
            // error state too, without accepting partial line items or zeroes.
            const csv = await request.get('/cjenik/cjenik.csv');
            expect([200, 503]).toContain(csv.status());
            for (const [index, unit] of [
                'po sadnji',
                'po radnji za gredicu',
            ].entries()) {
                const details = disclosures.nth(index);
                const summary = details.locator('summary');
                await summary.focus();
                await page.keyboard.press('Enter');
                await expect(details).toHaveAttribute('open', '');
                if (csv.ok()) {
                    await expect(examples.locator('time')).toHaveAttribute(
                        'datetime',
                        /^\d{4}-/,
                    );
                    await expect(details.locator('dt')).toHaveCount(
                        index === 0 ? 5 : 2,
                    );
                    const amounts = await details
                        .locator('dd')
                        .allTextContents();
                    const total = amounts.reduce(
                        (sum, text) => sum + Number(text.replace(/\D/g, '')),
                        0,
                    );
                    expect(total).toBeGreaterThan(0);
                    await expect(summary).toContainText(
                        `${(total / 100).toFixed(2).replace('.', ',')} €`,
                    );
                    await expect(details.locator('dt').first()).toContainText(
                        unit,
                    );
                } else {
                    await expect(details.locator('p')).toContainText(
                        /nije dostupan|nije dostupna/,
                    );
                    await expect(details.locator('dl')).toHaveCount(0);
                    await expect(summary).not.toContainText('€');
                }
                expect(
                    await page.evaluate(
                        () => document.documentElement.scrollWidth,
                    ),
                ).toBeLessThanOrEqual(width);
                await page.keyboard.press('Space');
                await expect(details).not.toHaveAttribute('open', '');
            }
        });
    });
}
