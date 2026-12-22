import { resolveFarmLayout } from '@gredice/storage/farmLayout';
import { expect, test } from '@playwright/experimental-ct-react';
import { FarmGardenGrid } from './FarmGardenGrid';
import { farmPlot } from './farmGardenModel';

test('farm grid exposes empty slots, surroundings and keyboard placement', async ({
    mount,
    page,
}) => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const picks: { x: number; y: number }[] = [];
    const grid = await mount(
        <FarmGardenGrid
            layout={layout}
            activeIds={scene.activeIds}
            cells={farmPlot(layout).cells}
            selected={undefined}
            onPick={(cell) => {
                picks.push(cell);
            }}
        />,
    );
    const first = grid.getByRole('button', { name: /Gredica 1 · prazna/ });
    const third = grid.getByRole('button', { name: /Gredica 3,/ });
    await expect(third).toBeVisible();
    await expect(grid.getByRole('button', { name: /Bunar/ })).toBeVisible();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => picks).toEqual([{ x: 2, y: 0 }]);
});
