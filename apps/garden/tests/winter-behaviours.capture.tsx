import { winterActs } from '../../../packages/game/src/entities/winterRoutine';
import type { WinterSpecies } from '../../../packages/game/src/entities/winterWildlife';
import { WinterBehaviourFixture } from '../../../packages/game/tests/WinterBehaviourFixture';
import { expect, test } from './webglSnapshotTest';

// Answers to the player and to the time of day are not in the lists.
const answers: Partial<Record<WinterSpecies, string[]>> = {
    WinterFox: ['stretch'],
    WinterReindeer: ['bow'],
    WinterRoeDeer: ['bound'],
    WinterPenguin: ['wave'],
};
// These need a trunk to hold on to; the motion tests of the gardens show them.
const onTrunk = new Set(['drum']);

const zooms: Partial<Record<WinterSpecies, number>> = {
    WinterRoeDeer: 150,
    WinterReindeer: 150,
    WinterRobin: 420,
    WinterOwl: 360,
    WinterWoodpecker: 420,
};
const species: WinterSpecies[] = [
    'WinterFox',
    'WinterRoeDeer',
    'WinterReindeer',
    'WinterStoat',
    'WinterPenguin',
    'WinterRobin',
    'WinterOwl',
    'WinterWoodpecker',
];
for (const name of species)
    for (const behavior of [...winterActs[name], ...(answers[name] ?? [])]) {
        if (onTrunk.has(behavior)) continue;
        test(`${name} ${behavior}`, async ({ page, mount }, info) => {
            const errors: string[] = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const zoom = zooms[name] ?? 225;
            await page.setViewportSize({
                width: Math.ceil(zoom * 8.2) + 60,
                height: Math.ceil(zoom * 3.9) + 60,
            });
            const fixture = await mount(
                <WinterBehaviourFixture
                    species={name}
                    behavior={behavior}
                    zoom={zoom}
                    ice={behavior === 'slide' || behavior === 'spin'}
                />,
            );
            await expect(fixture).toHaveAttribute('data-ready', 'true');
            await fixture.locator('canvas').screenshot({
                path: info.outputPath(`${name}-${behavior}.png`),
            });
            expect(errors).toEqual([]);
        });
    }
