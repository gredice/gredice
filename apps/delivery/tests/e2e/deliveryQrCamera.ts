import type { Page } from '@playwright/test';
import { BarcodeFormat, QRCodeWriter } from '@zxing/library';

// Supply a video track to the production scanner. ZXing still has to decode the frames.
export async function showQr(page: Page, path: string) {
    const bits = new QRCodeWriter().encode(
        `https://www.gredice.com${path}`,
        BarcodeFormat.QR_CODE,
        0,
        0,
        new Map(),
    );
    const rows = Array.from({ length: bits.getHeight() }, (_, y) =>
        Array.from({ length: bits.getWidth() }, (_, x) => bits.get(x, y)),
    );
    await page.evaluate((matrix) => {
        window.dispatchEvent(
            new CustomEvent('delivery-qr-frame', { detail: matrix }),
        );
    }, rows);
}

export async function installQrCamera(page: Page) {
    await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 400;
        const drawing = canvas.getContext('2d');
        if (!drawing) throw new Error('Missing canvas context');
        let frame: boolean[][] = [];
        window.addEventListener('delivery-qr-frame', (event) => {
            if (event instanceof CustomEvent) frame = event.detail;
        });
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: async () => {
                    const stream = canvas.captureStream(10);
                    const [track] = stream.getVideoTracks();
                    const render = () => {
                        if (track.readyState === 'ended') {
                            document.documentElement.dataset.videoTrack =
                                'ended';
                            return;
                        }
                        drawing.fillStyle = 'white';
                        drawing.fillRect(0, 0, 400, 400);
                        drawing.fillStyle = 'black';
                        const size = Math.floor(
                            400 / Math.max(1, frame.length),
                        );
                        for (const [y, row] of frame.entries()) {
                            for (const [x, black] of row.entries()) {
                                if (black)
                                    drawing.fillRect(
                                        x * size,
                                        y * size,
                                        size,
                                        size,
                                    );
                            }
                        }
                        requestAnimationFrame(render);
                    };
                    render();
                    return stream;
                },
            },
        });
    });
}
