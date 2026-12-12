import { expect, test } from '@playwright/experimental-ct-react';
import {
    emitQrDecodeError,
    emitQrScan,
    installCameraDouble,
} from './deliveryBrowserDoubles';
import { HarvestTraceScannerStory } from './HarvestTraceScannerStory';
import '../app/globals.css';

test('live camera scanning deduplicates rapid QR frames and keeps the polite scan log current', async ({
    mount,
    page,
}) => {
    await installCameraDouble(page);
    await mount(<HarvestTraceScannerStory />);

    const trigger = page.getByRole('button', { name: 'Skeniraj QR kodove' });
    await trigger.focus();
    await trigger.press('Enter');
    const scanner = page.getByRole('dialog', {
        name: 'Skeniranje tragova uroda',
    });
    await expect(scanner).toBeVisible();
    await expect(scanner.getByLabel('Ručni unos')).toBeFocused();
    await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();

    const tomato = 'https://www.gredice.com/trag/tomato-quality-4146';
    await Promise.all([
        emitQrScan(page, tomato),
        emitQrScan(page, tomato),
        emitQrScan(page, tomato),
    ]);
    await emitQrScan(page, '/trag/basil-quality-4146');

    await expect(page.getByTestId('scanner-calls')).toHaveText(
        `${tomato}|/trag/basil-quality-4146`,
    );
    await expect(scanner).toContainText('2 očitano');
    await expect(scanner).toContainText('3 odabrano');
    const scanLog = scanner.getByRole('log', {
        name: 'Posljednja očitanja',
    });
    await expect(scanLog).toHaveAttribute('aria-live', 'polite');
    await expect(scanLog).toContainText('Rajčica Roma');
    await expect(scanLog).toContainText('Bosiljak Genovese');
    await expect(page.locator('html')).toHaveAttribute(
        'data-camera-vibration-count',
        '2',
    );

    await scanner.getByRole('button', { name: 'Završi skeniranje' }).click();
    await expect(scanner).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute(
        'data-camera-track-stop-count',
        '1',
    );
});

test('camera and decoder failures retain keyboard-operable manual scanning and parent progress', async ({
    mount,
    page,
}) => {
    await installCameraDouble(page, { errorName: 'NotAllowedError' });
    await mount(<HarvestTraceScannerStory />);

    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    const scanner = page.getByRole('dialog', {
        name: 'Skeniranje tragova uroda',
    });
    await expect(scanner).toContainText('Dopusti pristup kameri');
    const input = scanner.getByLabel('Ručni unos');
    await input.fill('/trag/tomato-quality-4146');
    await input.press('Enter');
    await expect(scanner).toContainText('2 odabrano');
    await scanner.getByRole('button', { name: 'Završi skeniranje' }).click();

    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    await expect(scanner).toContainText('2 odabrano');
    await scanner.getByRole('button', { name: 'Završi skeniranje' }).click();

    await installCameraDouble(page);
    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();
    await emitQrDecodeError(page);
    await expect(scanner).toContainText('QR kod nije moguće očitati');
    await expect(input).toBeEnabled();
    await expect(page.locator('html')).toHaveAttribute(
        'data-camera-track-stop-count',
        '1',
    );
});

test('a granted stream that never plays times out without timing out permission or manual entry', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    await installCameraDouble(page, {
        deferFirstRequest: true,
        stallPlayback: true,
    });
    await mount(<HarvestTraceScannerStory />);
    const root = page.locator('html');
    const scanner = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    await expect(root).toHaveAttribute('data-camera-request-count', '1');
    await page.clock.fastForward(12_000);
    await expect(scanner).toContainText('Pokretanje kamere');
    await page.evaluate(() =>
        window.dispatchEvent(new Event('delivery-test-grant-camera')),
    );
    await expect(root).toHaveAttribute('data-camera-decode-count', '1');
    await page.clock.fastForward(10_001);
    await expect(scanner).toContainText('Prikaz kamere je prekinut');
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '1');
    const input = scanner.getByLabel('Ručni unos');
    await input.fill('/trag/tomato-quality-4146');
    await input.press('Enter');
    await expect(scanner).toContainText('2 odabrano');
});

for (const interruption of ['ended', 'error']) {
    test(`camera ${interruption} stops live scanning and preserves manual entry`, async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        await installCameraDouble(page);
        await mount(<HarvestTraceScannerStory />);
        const scanner = page.getByRole('dialog');
        await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
        await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();
        await page.clock.fastForward(10_001);
        await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();
        const input = scanner.getByLabel('Ručni unos');
        await input.fill('/trag/basil-quality-4146');
        if (interruption === 'ended') {
            await page.evaluate(() =>
                window.dispatchEvent(new Event('delivery-test-camera-ended')),
            );
        } else {
            await scanner.locator('video').dispatchEvent('error');
        }
        await expect(scanner).toContainText('Prikaz kamere je prekinut');
        await expect(page.locator('html')).toHaveAttribute(
            'data-camera-track-stop-count',
            '1',
        );
        await emitQrScan(page, '/trag/tomato-quality-4146');
        await input.press('Enter');
        await expect(page.getByTestId('scanner-calls')).toHaveText(
            '/trag/basil-quality-4146',
        );
    });
}

test('a late permission grant cannot attach its camera to a reopened scanner', async ({
    mount,
    page,
}) => {
    await installCameraDouble(page, { deferFirstRequest: true });
    await mount(<HarvestTraceScannerStory />);
    const root = page.locator('html');
    const open = page.getByRole('button', { name: 'Skeniraj QR kodove' });
    const close = page.getByRole('button', { name: 'Završi skeniranje' });
    await open.click();
    await expect(root).toHaveAttribute('data-camera-request-count', '1');
    await close.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await open.click();
    await expect(page.getByText(/Kamera je aktivna/)).toBeVisible();
    await expect(root).toHaveAttribute('data-camera-request-count', '2');
    await page.evaluate(() =>
        window.dispatchEvent(new Event('delivery-test-grant-camera')),
    );
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '1');
    await expect(root).toHaveAttribute('data-camera-decode-count', '1');
    await emitQrScan(page, '/trag/tomato-quality-4146');
    await expect(page.getByTestId('scanner-calls')).toHaveText(
        '/trag/tomato-quality-4146',
    );
    await close.click();
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '2');
});

test('releases a camera granted after the scanner was unmounted', async ({
    mount,
    page,
}) => {
    await installCameraDouble(page, { deferFirstRequest: true });
    const component = await mount(<HarvestTraceScannerStory />);
    const root = page.locator('html');
    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    await expect(root).toHaveAttribute('data-camera-request-count', '1');
    await component.unmount();
    await page.evaluate(() =>
        window.dispatchEvent(new Event('delivery-test-grant-camera')),
    );
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '1');
    await expect(root).toHaveAttribute('data-camera-decode-count', '0');
});

test('pauses the camera in the background without losing scans or manual input', async ({
    mount,
    page,
}) => {
    await installCameraDouble(page);
    await mount(<HarvestTraceScannerStory />);
    const root = page.locator('html');
    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).click();
    const scanner = page.getByRole('dialog');
    const input = scanner.getByLabel('Ručni unos');
    const tomato = '/trag/tomato-quality-4146';
    const basil = '/trag/basil-quality-4146';
    await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();
    await emitQrScan(page, tomato);
    await expect(scanner).toContainText('1 očitano');
    await input.fill(basil);
    await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: 'hidden',
        });
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '1');
    await emitQrScan(page, basil);
    await expect(page.getByTestId('scanner-calls')).toHaveText(tomato);

    await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: 'visible',
        });
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pageshow'));
    });
    await expect(scanner.getByText(/Kamera je aktivna/)).toBeVisible();
    await expect(root).toHaveAttribute('data-camera-request-count', '2');
    await expect(input).toHaveValue(basil);
    await expect(scanner.getByRole('log')).toContainText('Rajčica Roma');
    await emitQrScan(page, tomato);
    await emitQrScan(page, basil);
    await expect(page.getByTestId('scanner-calls')).toHaveText(
        `${tomato}|${basil}`,
    );
    await expect(scanner).toContainText('2 očitano');
    await scanner.getByRole('button', { name: 'Završi skeniranje' }).click();
    await expect(root).toHaveAttribute('data-camera-track-stop-count', '2');
});
