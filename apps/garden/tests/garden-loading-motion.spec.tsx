import { expect, test } from '@playwright/experimental-ct-react';
import { EmailSentCard } from '../app/prijava/EmailSentCard';
import { GardenRouteLoading } from '../components/game/GardenRouteLoading';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`the loader follows the scene's day-night switch with ${reducedMotion}`, async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion });
        const loader = await mount(<GardenRouteLoading />);
        const result = await loader.evaluate((sky) => {
            const readSky = () => getComputedStyle(sky).backgroundImage;
            const day = readSky();
            document.documentElement.classList.add('dark');
            const change = sky
                .getAnimations()
                .find(
                    (animation) =>
                        animation instanceof CSSTransition &&
                        animation.transitionProperty === '--game-sky-night',
                );
            if (change?.effect) {
                change.pause();
                change.currentTime =
                    Number(change.effect.getComputedTiming().duration) / 2;
            }
            const halfway = readSky();
            change?.finish();
            return { day, halfway, night: readSky() };
        });
        expect(result.day).not.toBe(result.night);
        expect(result.halfway).not.toBe(result.day);
        if (reducedMotion === 'reduce')
            expect(result.halfway).toBe(result.night);
        else expect(result.halfway).not.toBe(result.night);
    });

    test(`the envelope settles after the card with ${reducedMotion}`, async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion });
        const card = await mount(<EmailSentCard />);
        const landings = await card.evaluate((element) =>
            element.getAnimations({ subtree: true }).flatMap((animation) => {
                if (
                    !(animation instanceof CSSAnimation) ||
                    !animation.animationName.includes('game-rise')
                )
                    return [];
                return [animation.effect?.getComputedTiming().endTime];
            }),
        );
        if (reducedMotion === 'reduce') expect(landings).toEqual([]);
        else {
            expect(landings).toHaveLength(2);
            expect(landings[1]).toBeGreaterThan(Number(landings[0]));
        }
    });
}
