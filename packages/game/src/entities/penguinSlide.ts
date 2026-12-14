import type { BlockData } from '@gredice/client';
import { isWinterIce } from '@gredice/js/winterCollection';
import { type Group, MathUtils } from 'three';
import type { Stack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';
import { createAnimalBlockedCells } from './animals/animalMovementTerrain';
import { penguinDiveFeetShift } from './winterRig';

export type PenguinRun = { turn: number; length: number; snowStart: boolean };

// Find the longest unobstructed straight run, preferring the placed heading
// for ties. An exposed, level ice surface is required at every landing.
export function penguinRun(
    stacks: Stack[],
    data: BlockData[] | null | undefined,
    home: Stack,
    rotation: number,
    lifted?: string,
): PenguinRun | undefined {
    const penguin = home.blocks.at(-1);
    const support = home.blocks.at(-2);
    if (
        !data ||
        !support ||
        penguin?.name !== 'WinterPenguin' ||
        home.blocks.some((block) => block.id === lifted)
    )
        return;
    const snowStart =
        support.name === 'Block_Snow' || support.name === 'Block_Snow_Falling';
    if (!snowStart && !isWinterIce(support.name)) return;
    const height = getStackHeight(data, home, penguin);
    const ice = new Set<string>();
    for (const stack of stacks) {
        const top = stack.blocks.at(-1);
        if (
            !top ||
            !isWinterIce(top.name) ||
            stack.blocks.some((block) => block.id === lifted)
        )
            continue;
        if (Math.abs(getStackHeight(data, stack) - height) < 0.001)
            ice.add(`${stack.position.x}:${stack.position.z}`);
    }
    for (const { x, z } of createAnimalBlockedCells(stacks, {
        blockData: data,
    }))
        ice.delete(`${x}:${z}`);
    let best: PenguinRun | undefined;
    for (const turn of [0, 1, -1, 2]) {
        const yaw = ((rotation + turn) * Math.PI) / 2;
        const dx = Math.round(Math.sin(yaw));
        const dz = Math.round(Math.cos(yaw));
        let { x, z } = home.position;
        let length = 0;
        while (ice.has(`${x + dx}:${z + dz}`)) {
            length++;
            x += dx;
            z += dz;
        }
        // From a snow bank there must be two ice tiles beyond it.
        if (length > (best?.length ?? Number(snowStart)))
            best = { length, turn, snowStart };
    }
    return best;
}

export function slidePenguin(actor: Group, run: PenguinRun, age: number) {
    const duration = 1.3 + run.length * 0.65;
    const leg = duration + 1.25;
    const outbound = age % (2 * leg) < leg;
    const t = age % leg;
    const progress = MathUtils.smoothstep(t, 0, duration);
    const distance = run.length * (outbound ? progress : 1 - progress);
    const turn = MathUtils.smoothstep(t, duration + 0.25, duration + 1);
    const yaw = (run.turn * Math.PI) / 2;
    const dive = MathUtils.smoothstep(
        Math.min(distance - (run.snowStart ? 0.5 : 0), run.length - distance),
        0,
        0.41,
    );
    const pitch = dive * 1.22;
    const sway = 0.15 * Math.sin(10 * age) * (1 - dive);
    // Rotate about the body centre, lifting just enough for the front of the
    // webbed feet (two points of their outline, which the rig trails back as
    // it dives) and the breast to clear the surface; the rig lifts the head
    // clear of it. Both ends are upright before turning. The points are
    // (forward, height) on the model:
    // assets/scripts/party_animals/winterpenguin.py.
    const z = distance - (outbound ? 1 : -1) * 0.31 * Math.sin(pitch);
    const feet = penguinDiveFeetShift * dive;
    const y = Math.max(
        (0.124 - feet) * Math.sin(pitch),
        (0.139 - feet) * Math.sin(pitch) - 0.015 * Math.cos(pitch),
        0.143 * Math.sin(pitch) - 0.151 * Math.cos(pitch),
        0,
    );
    actor.rotation.set(
        pitch,
        yaw + Math.PI * (Number(!outbound) + turn),
        sway,
        'YXZ',
    );
    actor.position.set(
        Math.sin(yaw) * z,
        y + 0.09 * Math.abs(sway),
        Math.cos(yaw) * z,
    );
    return { dive, moving: t < duration };
}
