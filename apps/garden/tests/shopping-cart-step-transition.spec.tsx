import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';
import { ShoppingCartStepTransitionStory } from './ShoppingCartStepTransitionStory';

async function getAnimationDetails(locator: Locator) {
    return locator.evaluate((node) =>
        node.getAnimations().flatMap((animation) => {
            if (
                !(animation instanceof CSSAnimation) ||
                !(animation.effect instanceof KeyframeEffect)
            )
                return [];
            const first = animation.effect.getKeyframes()[0];
            return [
                {
                    name: animation.animationName,
                    opacity: first.opacity,
                    startX: first.transform
                        ? new DOMMatrix(String(first.transform)).m41
                        : null,
                },
            ];
        }),
    );
}

test.describe('shopping cart step transition', () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
    });

    test('keeps the initial cart content settled', async ({ mount, page }) => {
        await mount(<ShoppingCartStepTransitionStory />);

        const transition = page.locator('[data-shopping-cart-step="cart"]');
        expect(await getAnimationDetails(transition)).toEqual([]);

        const frame = page.locator('[data-shopping-cart-step-frame]');
        // The cart's scroll area extends half a rem beyond each edge.
        const margin = await frame.evaluate((node) =>
            Number.parseFloat(getComputedStyle(node).overflowClipMargin),
        );
        expect(margin).toBeGreaterThanOrEqual(8);

        await page.getByRole('button', { name: 'Ažuriraj košaricu' }).click();
        await expect(page.getByLabel('Broj ažuriranja košarice')).toHaveText(
            '1',
        );
        expect(await getAnimationDetails(transition)).toEqual([]);
    });

    test('uses the forward checkout motion without delaying controls', async ({
        mount,
        page,
    }) => {
        await mount(<ShoppingCartStepTransitionStory />);

        await page.getByRole('button', { name: 'Dostava' }).click();

        const transition = page.locator('[data-shopping-cart-step="delivery"]');
        await expect(transition).toHaveAttribute(
            'data-motion-direction',
            'forward',
        );
        expect(await getAnimationDetails(transition)).toEqual([
            {
                name: expect.stringContaining('game-swap'),
                opacity: '0',
                startX: 20,
            },
        ]);

        expect(
            await getAnimationDetails(
                page.locator('[data-shopping-cart-step-frame]'),
            ),
        ).toMatchObject([
            { name: expect.stringContaining('game-step-height') },
        ]);
        const proceed = page.getByRole('button', { name: 'Nastavi' });
        await proceed.focus();
        await expect(proceed).toBeFocused();
        await proceed.click();

        const harvestTransition = page.locator(
            '[data-shopping-cart-step="harvest"]',
        );
        await expect(harvestTransition).toHaveAttribute(
            'data-motion-direction',
            'forward',
        );
        await page
            .getByRole('button', { name: 'Potvrdi datume' })
            .dispatchEvent('click');
        await expect(page.getByLabel('Broj nastavaka')).toHaveText('1');
    });

    test('uses the reverse motion when returning to the cart', async ({
        mount,
        page,
    }) => {
        await mount(<ShoppingCartStepTransitionStory />);
        await page.getByRole('button', { name: 'Dostava' }).click();
        await page.getByRole('button', { name: 'Natrag' }).click();

        const transition = page.locator('[data-shopping-cart-step="cart"]');
        await expect(transition).toHaveAttribute(
            'data-motion-direction',
            'backward',
        );
        expect(await getAnimationDetails(transition)).toEqual([
            {
                name: expect.stringContaining('game-swap'),
                opacity: '0',
                startX: -20,
            },
        ]);
    });

    test('uses an opacity-only transition for reduced motion', async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mount(<ShoppingCartStepTransitionStory />);

        await page.getByRole('button', { name: 'Dostava' }).click();

        const transition = page.locator('[data-shopping-cart-step="delivery"]');
        expect(await getAnimationDetails(transition)).toEqual([
            {
                name: expect.stringContaining('game-fade-in'),
                opacity: '0',
                startX: null,
            },
        ]);
        expect(
            await getAnimationDetails(
                page.locator('[data-shopping-cart-step-frame]'),
            ),
        ).toEqual([]);
    });

    test('uses the reverse motion when returning from harvest to delivery', async ({
        mount,
        page,
    }) => {
        await mount(<ShoppingCartStepTransitionStory />);
        await page.getByRole('button', { name: 'Dostava' }).click();
        await page.getByRole('button', { name: 'Nastavi' }).click();
        await page.getByRole('button', { name: 'Natrag na dostavu' }).click();

        await expect(
            page.locator('[data-shopping-cart-step="delivery"]'),
        ).toHaveAttribute('data-motion-direction', 'backward');
    });
});
