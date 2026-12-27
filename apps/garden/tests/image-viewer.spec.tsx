import { ImageViewer } from '@gredice/ui/ImageViewer';
import { expect, test } from '@playwright/experimental-ct-react';
import { settleMotion } from './motionTestSupport';

const photo = encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="4000"><rect width="3000" height="4000" fill="#4f7d45"/></svg>',
);

for (const viewport of [
    { width: 1440, height: 1232 },
    { width: 390, height: 640 },
]) {
    test(`large photo fits and keeps controls in view when zoomed at ${viewport.width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await mount(
            <ImageViewer
                src={`data:image/svg+xml,${photo}`}
                alt="Fotografiranje gredice"
            />,
        );
        await page.getByRole('button', { name: /Otvori sliku/ }).click();

        const dialog = page.getByRole('dialog', { name: 'Pregled slike' });
        const image = dialog.getByRole('img');
        const zoomIn = dialog.getByRole('button', { name: 'Uvećaj sliku' });
        const zoomOut = dialog.getByRole('button', { name: 'Smanji sliku' });
        await expect(image).toBeInViewport({ ratio: 0.999 });
        await expect(zoomOut).toBeDisabled();

        // Five steps take the desktop photo from its 30% fit to 280%.
        for (let i = 0; i < 5; i++) await zoomIn.click();
        const zoom = dialog.getByLabel(/Zumiranje/);
        const zoomBeforeWheel = (await zoom.textContent()) ?? '';
        await page.mouse.move(viewport.width / 2, viewport.height / 2);
        await page.mouse.wheel(0, -100);
        await expect(zoom).not.toHaveText(zoomBeforeWheel);
        await page.mouse.wheel(100, 100);
        await expect(zoom).toHaveText(zoomBeforeWheel);
        await settleMotion(dialog);
        await expect(zoomOut).toBeEnabled();
        await expect(image).not.toBeInViewport({ ratio: 0.999 });
        const download = dialog.getByRole('button', { name: 'Preuzmi sliku' });
        const close = dialog.getByRole('button', {
            name: 'Zatvori pregled slike',
        });
        for (const control of [zoom, zoomOut, zoomIn, download, close]) {
            await expect(control).toBeInViewport({ ratio: 1 });
        }
        expect(
            await dialog.evaluate((node) => ({
                width: node.scrollWidth,
                height: node.scrollHeight,
            })),
        ).toEqual(viewport);

        await page.mouse.down();
        await page.mouse.move(viewport.width / 2, viewport.height / 2 + 100);
        await page.mouse.up();
        await page.setViewportSize({ width: 844, height: 390 });
        await expect(image).toBeInViewport({ ratio: 0.999 });
        await zoomIn.click();
        await dialog
            .getByRole('button', { name: /Interaktivni pregled/ })
            .press('0');
        await expect(image).toBeInViewport({ ratio: 0.999 });
        await close.click();
        await expect(dialog).toBeHidden();
    });
}
