import { DeliveryAvailabilityChecker } from '../app/dostava/DeliveryAvailabilityChecker';
import { expect, test } from './component-fixtures';
import '../app/globals.css';

test('calculates paid delivery from the driving distance', async ({
    mount,
    page,
}) => {
    await page.route('**/api/public/delivery-quote', (route) =>
        route.fulfill({
            status: 200,
            json: {
                distanceKilometres: 20,
                formattedAddress: 'Testna ulica 1, Velika Gorica, Hrvatska',
                isAvailable: true,
                isFree: false,
                price: 4,
            },
        }),
    );
    await mount(<DeliveryAvailabilityChecker />);
    await page
        .getByLabel('Adresa dostave')
        .fill('Testna ulica 1, Velika Gorica');
    await page.getByRole('button', { name: 'Izračunaj' }).click();

    const result = page.getByRole('alert');
    await expect(result).toContainText('Dostava je dostupna.');
    await expect(result).toContainText('20,0 km');
    await expect(result).toContainText('4,00 €');
});

test('recognizes free delivery inside the City of Zagreb', async ({
    mount,
    page,
}) => {
    await page.route('**/api/public/delivery-quote', (route) =>
        route.fulfill({
            status: 200,
            json: {
                distanceKilometres: 5,
                formattedAddress: 'Testna ulica 1, Zagreb, Hrvatska',
                isAvailable: true,
                isFree: true,
                price: 0,
            },
        }),
    );
    await mount(<DeliveryAvailabilityChecker />);
    await page.getByLabel('Adresa dostave').fill('Testna ulica 1, Zagreb');
    await page.getByRole('button', { name: 'Izračunaj' }).click();

    const result = page.getByRole('alert');
    await expect(result).toContainText('Dostava je dostupna i besplatna.');
    await expect(result).toContainText('području Grada Zagreba');
});

test('reports addresses beyond the delivery area', async ({ mount, page }) => {
    await page.route('**/api/public/delivery-quote', (route) =>
        route.fulfill({
            status: 200,
            json: {
                distanceKilometres: 100.1,
                formattedAddress: 'Testna ulica 1, Pula, Hrvatska',
                isAvailable: false,
                isFree: false,
                price: 0,
            },
        }),
    );
    await mount(<DeliveryAvailabilityChecker />);
    await page.getByLabel('Adresa dostave').fill('Testna ulica 1, Pula');
    await page.getByRole('button', { name: 'Izračunaj' }).click();

    const result = page.getByRole('alert');
    await expect(result).toContainText('Dostava nije dostupna na ovu adresu.');
    await expect(result).toContainText('100,1 km');
    await expect(result).toContainText('Dostavljamo do 100 km');
});

test('preserves the address and announces a keyboard retry after an outage', async ({
    mount,
    page,
}) => {
    const retry = Promise.withResolvers<void>();
    const addresses: unknown[] = [];
    await page.route('**/api/public/delivery-quote', async (route) => {
        addresses.push(route.request().postDataJSON());
        if (addresses.length === 1) {
            return route.fulfill({ status: 503, json: {} });
        }
        await retry.promise;
        await route.fulfill({
            json: {
                distanceKilometres: 5,
                formattedAddress: 'Testna ulica 1, Zagreb, Hrvatska',
                isAvailable: true,
                isFree: true,
                price: 0,
            },
        });
    });
    await mount(<DeliveryAvailabilityChecker />);
    const address = 'Testna ulica 1, Zagreb';
    const input = page.getByLabel('Adresa dostave');
    const alert = page.getByRole('alert');
    await input.fill(address);
    await input.press('Enter');

    await expect(alert).toContainText('Trenutno ne možemo izračunati dostavu');
    await expect(input).toHaveValue(address);
    await expect(input).toHaveAccessibleDescription(/Trenutno ne možemo/);
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Pokušaj ponovno' }).press('Enter');
    try {
        await expect(page.getByRole('status')).toContainText('Provjeravam');
        await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true');
        await expect(input).toBeDisabled();
        await expect(page.getByRole('button')).toBeDisabled();
        await expect(alert).toHaveCount(0);
        await expect(input).toHaveAccessibleDescription('');
    } finally {
        retry.resolve();
    }

    await expect(alert).toContainText('Dostava je dostupna i besplatna.');
    await expect(input).toBeEnabled();
    await expect(input).toHaveValue(address);
    expect(addresses).toEqual([{ address }, { address }]);
});

test('asks for a usable address before requesting a quote', async ({
    mount,
    page,
}) => {
    let requests = 0;
    await page.route('**/api/public/delivery-quote', (route) => {
        requests++;
        return route.abort();
    });
    await mount(<DeliveryAvailabilityChecker />);
    const input = page.getByLabel('Adresa dostave');
    await input.fill('   1   ');
    await input.press('Enter');
    await expect(input).toHaveAccessibleDescription(
        'Upiši ulicu, kućni broj i grad.',
    );
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toBe(0);
});

test('asks the user to correct an unknown Croatian address', async ({
    mount,
    page,
}) => {
    await page.route('**/api/public/delivery-quote', (route) =>
        route.fulfill({
            status: 404,
            json: { error: 'Address not found.' },
        }),
    );
    await mount(<DeliveryAvailabilityChecker />);
    await page.getByLabel('Adresa dostave').fill('Nepoznata adresa 123');
    await page.getByRole('button', { name: 'Izračunaj' }).click();

    await expect(page.getByRole('alert')).toContainText(
        'Nismo pronašli tu adresu u Hrvatskoj',
    );
    const input = page.getByLabel('Adresa dostave');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription(/Nismo pronašli/);
    await input.fill('Testna ulica 1, Zagreb');
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription('');
    await expect(page.getByRole('alert')).toHaveCount(0);
});
