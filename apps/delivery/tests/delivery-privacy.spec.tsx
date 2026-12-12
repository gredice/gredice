import { expect, test } from '@playwright/experimental-ct-react';
import DeliveryPrivacyPage from '../app/privatnost/page';
import { LoginPanel } from '../components/auth/LoginPanel';
import '../app/globals.css';

test('account help is available on sign-in without forwarding the pairing URL', async ({
    mount,
    page,
}) => {
    await page.route('**/api/gredice/api/auth/last-login', (route) =>
        route.fulfill({ json: { provider: null } }),
    );
    const component = await mount(
        <LoginPanel returnTarget="/prijava/android?state=PRIVATE_SENTINEL" />,
    );
    const link = component.getByRole('link', {
        name: 'Privatnost i brisanje računa',
    });
    await expect(link).toHaveAttribute('href', '/privatnost');
    await expect(link).toHaveAttribute('rel', 'noreferrer');
});

for (const width of [320, 768]) {
    test(`deletion instructions and policy fit at ${width}px`, async ({
        page,
        mount,
    }) => {
        await page.setViewportSize({ width, height: 700 });
        const component = await mount(<DeliveryPrivacyPage />);
        const email = component.getByRole('link', {
            name: 'kontakt@gredice.com',
        });
        await expect(email).toBeVisible();
        const href = await email.getAttribute('href');
        expect(href).toMatch(/^mailto:kontakt@gredice\.com\?subject=[^&]+$/);
        await expect(
            component.getByRole('link', {
                name: 'Politika privatnosti Gredica',
            }),
        ).toHaveAttribute(
            'href',
            'https://www.gredice.com/legalno/politika-privatnosti',
        );
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
    });
}
