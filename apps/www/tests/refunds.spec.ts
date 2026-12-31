import { expect, test } from './fixtures';

test('refund shortcuts distinguish automatic credit from support requests on mobile', async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/povrati-i-povrat-novca');
    const main = page.getByRole('main');
    await main
        .getByRole('link', { name: 'Biljka nije proklijala' })
        .press('Enter');
    await expect(page).toHaveURL(/#nije-proklijala$/u);
    const automatic = main.getByRole('region', {
        name: 'Puni povrat za biljku koja nije proklijala',
    });
    await expect(automatic.getByRole('heading')).toBeInViewport({ ratio: 1 });
    await expect(automatic).toContainText('najmanje 15 dana od sijanja');
    await expect(automatic).toContainText(
        'automatski u suncokretima, bez zahtjeva podršci',
    );

    await main.getByRole('link', { name: 'Ostale reklamacije' }).press('Enter');
    await expect(page).toHaveURL(/#reklamacije$/u);
    const request = main.getByRole('region', { name: 'Kako zatražiti povrat' });
    await expect(request.getByRole('heading', { level: 2 })).toBeInViewport({
        ratio: 1,
    });
    await expect(request).toContainText('Unutar 30 dana od kupnje');
    await expect(
        request.getByRole('link', { name: 'Kontakt' }),
    ).toHaveAttribute('href', '/kontakt');
});
