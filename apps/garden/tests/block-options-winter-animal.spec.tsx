import type { Page } from '@playwright/test';
import { blockEditingAnchorOffsetY } from '../../../packages/game/src/blockOptions/blockEditingTarget';
import { blockOptionsPopupGap } from '../../../packages/game/src/blockOptions/popupPosition';
import { getLocalSandboxBlockData } from '../../../packages/game/src/localSandboxBlockData';
import type {
    GardenStack,
    Stack,
} from '../../../packages/game/src/types/Stack';
import { BlockOptionsFixture } from '../../../packages/game/tests/BlockOptionsFixture';
import {
    blockOptionsFixtureGardenId,
    blockOptionsFixtureStageSizes,
    createBlockOptionsFixtureGarden,
} from '../../../packages/game/tests/blockOptionsFixtureData';
import {
    collectPageErrors,
    installBlockOptionsBackend,
} from './blockOptionsTestSupport';
import { expect, test } from './webglComponentTest';

// What an animal does follows from its block id. This fox first walks the three
// tiles to the far end of its strip and sleeps there for a quarter of a minute.
const foxId = 'winter-sleepy-fox';
const foxName = `WinterFox:${foxId}`;

type ScenePosition = Stack['position'];
type SceneProbe = {
    getObjectByName: (name: string) =>
        | {
              position: ScenePosition;
              getWorldPosition: (target: ScenePosition) => ScenePosition;
          }
        | undefined;
};

declare global {
    interface Window {
        __winterAnimalTestScenes?: SceneProbe[];
    }
}

function grass(x: number, z: number): GardenStack {
    return {
        position: { x, y: 0, z },
        blocks: [{ id: `grass-${x}-${z}`, name: 'Block_Grass', rotation: 0 }],
    };
}

async function observeScene(page: Page) {
    await page.evaluate(() => {
        const observer = new EventTarget();
        const scenes: SceneProbe[] = [];
        observer.addEventListener('observe', (event) => {
            if (
                event instanceof CustomEvent &&
                typeof event.detail === 'object' &&
                event.detail !== null &&
                Reflect.get(event.detail, 'isScene')
            )
                scenes.push(event.detail);
        });
        Reflect.set(window, '__THREE_DEVTOOLS__', observer);
        window.__winterAnimalTestScenes = scenes;
    });
}

function scenePosition(page: Page, name: string, pickHeight = 0) {
    return page.evaluate(
        ({ name, pickHeight }) => {
            const object = window.__winterAnimalTestScenes
                ?.map((scene) => scene.getObjectByName(name))
                .find(Boolean);
            if (!object) return null;
            const { x, y, z } = object.getWorldPosition(
                object.position.clone(),
            );
            const pointer = window.__blockOptionsProbe?.projectWorld(
                x,
                y + pickHeight,
                z,
            );
            return { x, y, z, pointer };
        },
        { name, pickHeight },
    );
}

function foxPosition(page: Page) {
    return scenePosition(page, foxName, 0.17);
}

function pickupBlockId(page: Page) {
    return page.evaluate(
        () => window.__blockOptionsProbe?.pickupBlockId ?? null,
    );
}

async function startKeyboardCarry(page: Page) {
    await page.waitForFunction(() => {
        const editing = window.__blockOptionsProbe?.blockEditing;
        return (
            editing?.mode === 'menu' &&
            performance.now() - editing.openedAt > 350
        );
    });
    await page.getByRole('button', { name: 'Pomakni' }).focus();
    await page.keyboard.press('Enter');
}

async function expectOverlayAtAnchor(page: Page, mode: 'menu' | 'carry') {
    await expect
        .poll(() =>
            page.evaluate(
                ({ mode, height, popupGap }) => {
                    const probe = window.__blockOptionsProbe;
                    const editing = probe?.blockEditing;
                    if (editing?.mode !== mode || !editing.visualAnchor)
                        return Infinity;
                    const { x, topY, z } = editing.visualAnchor;
                    const projected = probe?.projectWorld(x, topY + height, z);
                    const bubble = document.querySelector(
                        mode === 'menu'
                            ? '[data-block-options-popup]'
                            : '[data-block-move-carry-bubble]',
                    );
                    if (!bubble || !projected) return Infinity;
                    const box = bubble.getBoundingClientRect();
                    const style = getComputedStyle(bubble);
                    if (mode === 'menu') {
                        if (bubble.getAttribute('data-side') !== 'above')
                            return Infinity;
                        const tail = parseFloat(
                            style.getPropertyValue('--block-options-tail'),
                        );
                        return Math.hypot(
                            box.x + tail - projected.x,
                            box.bottom + popupGap - projected.y,
                        );
                    }
                    const shift =
                        parseFloat(
                            style.getPropertyValue('--block-move-carry-tail'),
                        ) || 0;
                    const rem = parseFloat(
                        getComputedStyle(document.documentElement).fontSize,
                    );
                    return Math.hypot(
                        box.x + box.width / 2 + shift - projected.x,
                        box.bottom + 0.875 * rem - projected.y,
                    );
                },
                {
                    mode,
                    height: blockEditingAnchorOffsetY,
                    popupGap: blockOptionsPopupGap,
                },
            ),
        )
        .toBeLessThan(2);
}

async function expectMarkerAtCell(
    page: Page,
    marker: 'Blocked' | 'Recycler',
    x: number,
    z: number,
) {
    await expect
        .poll(
            async () => {
                const position = await scenePosition(
                    page,
                    `Interaction:Pickup${marker}:${foxId}`,
                );
                return position
                    ? Math.hypot(position.x - x, position.z - z)
                    : Infinity;
            },
            { timeout: 8000 },
        )
        .toBeLessThan(0.03);
}

// The winter animals are as alive in a player's garden as in the sandbox.
for (const [place, localSandbox] of [
    ['the garden of a player', false],
    ['the local sandbox', true],
] as const) {
    test(`a fox away from home lifts and opens its menu where it stands in ${place}, then carries to a new cell`, async ({
        page,
        mount,
    }) => {
        const home = grass(-2, 0);
        const destination = grass(0, 2);
        const fox = { id: foxId, name: 'WinterFox', rotation: 1 };
        const blocked = grass(-1, 2);
        blocked.blocks.push({ id: 'blocked-cell', name: 'Bush', rotation: 0 });
        const recycler = grass(1, 2);
        recycler.blocks.push({
            id: 'recycler-cell',
            name: 'BeachBall',
            rotation: 0,
        });
        const terrain = [
            home,
            grass(-1, 0),
            grass(0, 0),
            grass(1, 0),
            destination,
            blocked,
            recycler,
        ];
        const stacksWithFoxAt = (cell: GardenStack) =>
            terrain.map((stack) =>
                stack === cell
                    ? { ...stack, blocks: [...stack.blocks, fox] }
                    : stack,
            );
        const stacks = stacksWithFoxAt(home);
        const blockData = getLocalSandboxBlockData().map((entry) =>
            entry.information.name === 'BeachBall'
                ? {
                      ...entry,
                      functions: { ...entry.functions, recycler: true },
                  }
                : entry,
        );
        const errors = collectPageErrors(page);
        await observeScene(page);
        const backend = await installBlockOptionsBackend(page, {
            garden: createBlockOptionsFixtureGarden({
                sandbox: localSandbox,
                stacks,
            }),
        });
        // The player garden refetches after the move. Serve the saved position
        // so the test can still observe it after the optimistic update ends.
        const stacksPath = `/api/gardens/${blockOptionsFixtureGardenId}/stacks`;
        backend.setWriteResponder((write) => {
            if (write.method === 'PATCH' && write.path === stacksPath) {
                backend.setGarden(
                    createBlockOptionsFixtureGarden({
                        stacks: stacksWithFoxAt(destination),
                    }),
                );
            }
            return undefined;
        });
        await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
        await mount(
            <BlockOptionsFixture
                localSandbox={localSandbox}
                sandbox={localSandbox}
                stacks={stacks}
                blockData={blockData}
                hud={false}
            />,
        );

        await expect
            .poll(() => foxPosition(page), { timeout: 8000 })
            .not.toBeNull();
        await expect
            .poll(async () => (await foxPosition(page))?.x ?? -2)
            .toBeCloseTo(1, 2);
        const atRest = await foxPosition(page);
        if (!atRest?.pointer)
            throw new Error('The rendered fox could not be projected');
        await page.mouse.move(atRest.pointer.x, atRest.pointer.y);
        await page.mouse.down();
        await expect.poll(() => pickupBlockId(page)).toBe(foxId);
        expect((await foxPosition(page))?.x).toBeCloseTo(1, 2);
        await page.mouse.up();

        const menuAnchor = () =>
            page.evaluate(() => {
                const editing = window.__blockOptionsProbe?.blockEditing;
                return editing?.mode === 'menu'
                    ? editing.visualAnchor?.x
                    : null;
            });
        await expect.poll(menuAnchor).toBeCloseTo(1, 2);
        await expectOverlayAtAnchor(page, 'menu');
        await startKeyboardCarry(page);
        const carryAnchor = () =>
            page.evaluate(() => {
                const editing = window.__blockOptionsProbe?.blockEditing;
                return editing?.mode === 'carry'
                    ? [editing.visualAnchor?.x, editing.visualAnchor?.z]
                    : null;
            });
        await expect.poll(carryAnchor).toEqual([expect.closeTo(1, 2), 0]);
        await expectOverlayAtAnchor(page, 'carry');

        const candidatePoint = async (x: number, name: string) => {
            const block = blockData.find(
                (entry) => entry.information.name === name,
            );
            if (!block) throw new Error(`Missing catalogue data for ${name}`);
            const point = await page.evaluate(
                ({ x, y }) => window.__blockOptionsProbe?.projectWorld(x, y, 2),
                { x, y: 0.5 + block.attributes.height },
            );
            if (!point) throw new Error(`Could not project ${name}`);
            return point;
        };
        const blockedPoint = await candidatePoint(-1, 'Bush');
        await page.mouse.move(blockedPoint.x, blockedPoint.y);
        await expect.poll(carryAnchor, { timeout: 8000 }).toEqual([-1, 2]);
        await expectMarkerAtCell(page, 'Blocked', -1, 2);
        const recyclerPoint = await candidatePoint(1, 'BeachBall');
        await page.mouse.move(recyclerPoint.x, recyclerPoint.y);
        await expect.poll(carryAnchor, { timeout: 8000 }).toEqual([1, 2]);
        await expectMarkerAtCell(page, 'Recycler', 1, 2);

        const drop = await page.evaluate(() =>
            window.__blockOptionsProbe?.projectWorld(0, 0.4, 2),
        );
        if (!drop) throw new Error('The destination could not be projected');
        await page.mouse.move(drop.x, drop.y);
        await expect.poll(carryAnchor).toEqual([0, 2]);
        await expectOverlayAtAnchor(page, 'carry');
        await page.mouse.click(drop.x, drop.y);
        if (!localSandbox) {
            await expect
                .poll(() => backend.writes)
                .toMatchObject([
                    {
                        method: 'PATCH',
                        path: stacksPath,
                        body: [
                            { op: 'test', path: '/-2/0/1', value: foxId },
                            { op: 'move', from: '/-2/0/1', path: '/0/2/-' },
                        ],
                    },
                ]);
        }
        await expect
            .poll(() =>
                page.evaluate(
                    (id) =>
                        window.__blockOptionsProbe?.garden?.blocks.find(
                            (block) => block.id === id,
                        ),
                    foxId,
                ),
            )
            .toMatchObject({ x: 0, z: 2 });
        expect(errors).toEqual([]);
    });
}

test('a carried robin frees the only perch for a second robin and returns home on cancellation', async ({
    page,
    mount,
}) => {
    const birds = [grass(-2, 0), grass(2, 0)];
    const ids = ['winter-robin-left', 'winter-robin-right'];
    const feeder = grass(0, 1);
    feeder.blocks.push({ id: 'only-perch', name: 'BirdFeeder', rotation: 0 });
    const stacks = [...birds, feeder];
    for (const [index, home] of birds.entries())
        home.blocks.push({ id: ids[index], name: 'WinterRobin', rotation: 0 });
    const errors = collectPageErrors(page);
    await observeScene(page);
    await installBlockOptionsBackend(page, {
        garden: createBlockOptionsFixtureGarden({ stacks }),
    });
    await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
    await mount(
        <BlockOptionsFixture
            stacks={stacks}
            blockData={getLocalSandboxBlockData()}
            hud={false}
        />,
    );

    const perchedBird = async () => {
        const actors = await Promise.all(
            ids.map((id) => scenePosition(page, `WinterRobin:${id}`, 0.12)),
        );
        return actors.findIndex(
            (actor) =>
                actor &&
                Math.hypot(actor.x, actor.z - 1.306) < 0.01 &&
                actor.y > 1.2,
        );
    };
    await expect.poll(perchedBird).toBeGreaterThanOrEqual(0);
    const perched = await perchedBird();
    const id = ids[perched];
    const robin = await scenePosition(page, `WinterRobin:${id}`, 0.12);
    if (!robin?.pointer)
        throw new Error('The perched robin could not be projected');
    await page.mouse.move(robin.pointer.x, robin.pointer.y);
    await page.mouse.down();
    await expect.poll(() => pickupBlockId(page)).toBe(id);
    await page.mouse.up();
    await startKeyboardCarry(page);
    await expect.poll(() => pickupBlockId(page)).toBe(id);
    await expectOverlayAtAnchor(page, 'carry');
    await expect.poll(perchedBird).toBe(1 - perched);

    await page.keyboard.press('Escape');
    await expect.poll(() => pickupBlockId(page)).toBeNull();
    await expect
        .poll(async () => (await scenePosition(page, `WinterRobin:${id}`))?.x)
        .toBeCloseTo(birds[perched].position.x, 2);
    expect(await perchedBird()).toBe(1 - perched);
    expect(errors).toEqual([]);
});
