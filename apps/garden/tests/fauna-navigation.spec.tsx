import { FaunaNavigationFixture } from '../../../packages/game/tests/FaunaNavigationFixture';
import { expect, test } from './webglComponentTest';

test('a cat reroutes around a fence placed ahead of its accepted route', async ({
    mount,
}) => {
    const fixture = await mount(<FaunaNavigationFixture />);
    const cat = fixture.getByTestId('cat-navigation');
    const catX = async () => Number(await cat.getAttribute('data-cat-x'));

    await expect(cat).toHaveAttribute('data-cat-x', '0');
    await fixture.getByRole('button', { name: 'Seek cover' }).click();
    await expect.poll(catX, { intervals: [25] }).toBeGreaterThan(0.1);
    await fixture.getByRole('button', { name: 'Add fence' }).click();
    await expect(cat).toHaveAttribute('data-fence-placed', 'true');
    expect(await catX()).toBeLessThan(1.5);

    await expect(cat).toHaveAttribute('data-used-detour', 'true');
    await expect.poll(catX).toBeGreaterThan(3.5);
    await expect(cat).not.toHaveAttribute('data-crossed-fence', 'true');
});

test('a terrain edit cannot restart an older cat route after a newer command', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        let holdNextReply = false;
        let releaseReply: (() => void) | undefined;
        let catRequests = 0;
        const isCatWorker = new WeakSet<Worker>();
        const { postMessage } = Worker.prototype;
        const handler = Object.getOwnPropertyDescriptor(
            Worker.prototype,
            'onmessage',
        );
        window.addEventListener('wait-for-cat-route', () => {
            holdNextReply = true;
        });
        window.addEventListener('finish-cat-route', () => releaseReply?.());
        Object.defineProperty(Worker.prototype, 'onmessage', {
            ...handler,
            set(this: Worker, listener: Worker['onmessage']) {
                handler?.set?.call(this, (event: MessageEvent) => {
                    if (holdNextReply && isCatWorker.has(this)) {
                        holdNextReply = false;
                        releaseReply = () => listener?.call(this, event);
                        document.documentElement.dataset.catReplyHeld = 'true';
                    } else {
                        listener?.call(this, event);
                    }
                });
            },
        });
        Object.defineProperty(Worker.prototype, 'postMessage', {
            value(this: Worker, message: unknown, ...args: unknown[]) {
                if (
                    message &&
                    typeof message === 'object' &&
                    'operation' in message &&
                    message.operation === 'cat'
                ) {
                    isCatWorker.add(this);
                    document.documentElement.dataset.catRequests = String(
                        ++catRequests,
                    );
                }
                Reflect.apply(postMessage, this, [message, ...args]);
            },
        });
    });

    const fixture = await mount(<FaunaNavigationFixture />);
    const cat = fixture.getByTestId('cat-navigation');
    const catX = async () => Number(await cat.getAttribute('data-cat-x'));
    const sampleTime = async () =>
        Number(await cat.getAttribute('data-cat-updated-at'));
    const html = page.locator('html');

    await expect(cat).toHaveAttribute('data-cat-x', '0');
    await fixture.getByRole('button', { name: 'Seek cover' }).click();
    await expect.poll(catX, { intervals: [25] }).toBeGreaterThan(0.35);
    await page.evaluate(() =>
        window.dispatchEvent(new Event('wait-for-cat-route')),
    );
    await fixture.getByRole('button', { name: 'Return to pillow' }).click();
    await expect(html).toHaveAttribute('data-cat-reply-held', 'true');
    await fixture.getByRole('button', { name: 'Add fence' }).click();
    await expect(cat).toHaveAttribute('data-fence-placed', 'true');

    const before = await sampleTime();
    const heldX = await catX();
    await page.evaluate(() =>
        window.dispatchEvent(new Event('finish-cat-route')),
    );
    await expect.poll(sampleTime).toBeGreaterThan(before + 0.5);
    await expect(html).toHaveAttribute('data-cat-requests', '2');
    expect(Math.abs((await catX()) - heldX)).toBeLessThan(0.3);
});
