import { expect, test } from '@playwright/experimental-ct-react';
import type { CDPSession } from '@playwright/test';
import { GardenAvatarJoystickFixture } from './GardenAvatarJoystickFixture';

type TouchPoint = { id: number; x: number; y: number };

/**
 * Sends real multi-touch input, so each finger gets its own pointer. One
 * session carries the whole gesture: it remembers which fingers are down.
 */
async function touch(
    session: CDPSession,
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    touchPoints: TouchPoint[],
) {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints });
}

test('a second finger neither steers the joystick nor ends the first drag', async ({
    mount,
    page,
}) => {
    const component = await mount(<GardenAvatarJoystickFixture />);
    const joystick = component.getByRole('application', {
        name: 'Upravljač za hodanje',
    });
    const box = await joystick.boundingBox();
    if (!box) {
        throw new Error('Joystick has no box');
    }
    const centreX = box.x + box.width / 2;
    const centreY = box.y + box.height / 2;
    const knob = joystick.locator('[data-held]');
    const input = component.getByTestId('move-input');

    const session = await page.context().newCDPSession(page);
    // How the knob moves: at once while held, springing back once let go.
    const knobMotion = () =>
        knob.evaluate((element) => {
            const style = getComputedStyle(element);
            return `${style.transitionProperty} ${style.transitionDuration}`;
        });
    // The pointer that holds the knob, to take its capture away later.
    await joystick.evaluate((element) => {
        // The latest real finger down, which then holds the knob.
        element.addEventListener('pointerdown', (event) => {
            if (event instanceof PointerEvent && event.isTrusted) {
                Reflect.set(window, '__joystickPointer', event.pointerId);
            }
        });
    });
    const fingerA = { id: 1, x: centreX, y: centreY - 30 };
    const fingerB = { id: 2, x: centreX + 30, y: centreY };

    await touch(session, 'touchStart', [fingerA]);
    await expect(knob).toHaveAttribute('data-held', 'true');
    await expect(input).toHaveAttribute('data-forward', '0.71');
    expect(await knobMotion()).toMatch(/^none /u);

    // B lands and moves while A still holds the knob: it does not steer.
    await touch(session, 'touchStart', [fingerA, fingerB]);
    await touch(session, 'touchMove', [
        fingerA,
        { ...fingerB, y: centreY + 20 },
    ]);
    await expect(input).toHaveAttribute('data-right', '0.00');
    await expect(input).toHaveAttribute('data-forward', '0.71');
    await touch(session, 'touchEnd', []);
    await expect(knob).toHaveAttribute('data-held', 'false');

    // CDP cannot lift one finger of several, so B's tap here is a pointer
    // made in the page while A really holds the knob.
    await touch(session, 'touchStart', [fingerA]);
    await expect(knob).toHaveAttribute('data-held', 'true');
    const heldAfterSecondTap = await joystick.evaluate(
        async (element, point) => {
            const init = {
                bubbles: true,
                clientX: point.x,
                clientY: point.y,
                isPrimary: false,
                pointerId: 99,
                pointerType: 'touch',
            };
            element.dispatchEvent(new PointerEvent('pointerdown', init));
            element.dispatchEvent(new PointerEvent('pointerup', init));
            await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            return element
                .querySelector('[data-held]')
                ?.getAttribute('data-held');
        },
        fingerB,
    );
    expect(heldAfterSecondTap).toBe('true');
    await expect(input).toHaveAttribute('data-forward', '0.71');

    // A keeps steering without easing behind the finger.
    await touch(session, 'touchMove', [
        { ...fingerA, x: centreX - 30, y: centreY },
    ]);
    await expect(knob).toHaveAttribute('data-held', 'true');
    await expect(input).toHaveAttribute('data-right', '-0.71');

    // A lifts: the knob springs back and the walk stops.
    await touch(session, 'touchEnd', []);
    await expect(knob).toHaveAttribute('data-held', 'false');
    await expect(input).toHaveAttribute('data-forward', '0.00');
    await expect(input).toHaveAttribute('data-right', '0.00');
    expect(await knobMotion()).toMatch(/^transform\b.* 0\.18s$/u);

    // Losing the pointer (the browser takes it for a gesture) lets go too.
    await touch(session, 'touchStart', [fingerA]);
    await expect(knob).toHaveAttribute('data-held', 'true');
    // Chromium hands the capture over on the finger's first move.
    await touch(session, 'touchMove', [{ ...fingerA, x: centreX + 5 }]);
    await joystick.evaluate((element) => {
        const pointerId = Reflect.get(window, '__joystickPointer');
        if (typeof pointerId === 'number') {
            element.releasePointerCapture(pointerId);
        }
    });
    // The loss is delivered before the finger's next move, which then no
    // longer steers.
    await touch(session, 'touchMove', [{ ...fingerA, y: centreY + 30 }]);
    await expect(knob).toHaveAttribute('data-held', 'false');
    await expect(input).toHaveAttribute('data-forward', '0.00');
    await touch(session, 'touchEnd', []);
});
