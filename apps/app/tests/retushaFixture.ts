import { expect } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import type { EmbedImage } from '@retusha/embed';

// Exercise the real SDK, iframe and MessageChannel without a network dependency.
// The fixture supplies rendered files in reverse filmstrip order.
export async function retushaFixture(page: Page) {
    await page.route('https://retusha.com/embed**', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><body>Retusha</body>',
        }),
    );
    const frame = page.locator(
        'iframe[title="Retusha – uređivač fotografija"]',
    );
    return async () => {
        await expect(frame).toBeVisible();
        await expect(frame).toHaveAttribute('lang', 'hr');
        await expect(frame).toHaveAttribute('src', /[&#]locale=hr(?:&|$)/);
        await expect
            .poll(() => frame.boundingBox())
            .toEqual({
                x: 0,
                y: 0,
                ...page.viewportSize(),
            });
        const body = frame.contentFrame().getByText('Retusha');
        const session = await body.evaluateHandle(async () => {
            const parentOrigin = new URLSearchParams(
                location.hash.slice(1),
            ).get('parent');
            if (!parentOrigin) throw new Error('Missing host origin');
            const opened = new Promise<
                MessageEvent<{ images: EmbedImage[]; activeId: string }>
            >((resolve) => {
                window.addEventListener('message', (event) => {
                    if (
                        event.origin === parentOrigin &&
                        event.data.type === 'retusha:open:1'
                    )
                        resolve(event);
                });
            });
            window.parent.postMessage('retusha:ready:1', parentOrigin);
            const { data, ports } = await opened;
            ports[0].postMessage({ type: 'opened' });
            return { ...data, port: ports[0] };
        });
        const active = await session.evaluate(({ images, activeId }) => {
            const image = images.find((item) => item.id === activeId);
            return {
                id: activeId,
                name: image?.file.name,
                size: image?.file.size,
                adjustments: image?.adjustments,
            };
        });
        return {
            active,
            cancel: () =>
                session.evaluate(({ port }) =>
                    port.postMessage({ type: 'cancel' }),
                ),
            fail: () =>
                session.evaluate(({ port }) =>
                    port.postMessage({
                        type: 'error',
                        message: 'Cannot decode',
                    }),
                ),
            async apply(outputs: (Buffer | null)[], cutout?: Buffer) {
                await session.evaluate(
                    ({ images, port, activeId }, { files, copy }) => {
                        if (files.length !== images.length)
                            throw new Error('Unexpected image count');
                        const decode = (base64: string) =>
                            Uint8Array.from(atob(base64), (char) =>
                                char.charCodeAt(0),
                            );
                        const edits = images
                            .map(({ id, file }, index) => {
                                const bytes = files[index];
                                const type =
                                    file.type === 'image/jpeg'
                                        ? 'image/jpeg'
                                        : 'image/png';
                                const name = file.name.replace(
                                    /\.avif$/,
                                    '.png',
                                );
                                return {
                                    id,
                                    sourceId: null,
                                    file: bytes
                                        ? new File([decode(bytes)], name, {
                                              type,
                                          })
                                        : null,
                                    adjustments: {
                                        saturation: bytes ? -100 : 0,
                                    },
                                };
                            })
                            .reverse();
                        const extra = copy
                            ? [
                                  {
                                      id: 'copy',
                                      sourceId: activeId,
                                      original: new File(
                                          [decode(copy)],
                                          'cutout.png',
                                          { type: 'image/png' },
                                      ),
                                      file: null,
                                      adjustments: { saturation: 0 },
                                  },
                              ]
                            : [];
                        port.postMessage({
                            type: 'apply',
                            edits: [...extra, ...edits],
                        });
                    },
                    {
                        files: outputs.map((output) =>
                            output?.toString('base64'),
                        ),
                        copy: cutout?.toString('base64'),
                    },
                );
            },
        };
    };
}
