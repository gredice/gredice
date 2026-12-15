import type { BlockData } from '@gredice/client';
import { getWinterItem } from '@gredice/js/winterCollection';
import { useMemo } from 'react';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { isBirdNight } from './birds/birdBehavior';
import { WinterAnimalMesh } from './WinterAnimal';
import { createWinterFlight } from './winterFlight';
import { isWinterDawn, planWinterVisit } from './winterWalk';
import { winterFlightObstacles, winterPerches } from './winterWildlife';

// A shared visitor slot favours a dawn encounter by the pines. Fences extend
// a route but never attract a bird alone. Placed actors own their own visits.
// Guests come only to a garden with a piece of the winter collection in it:
// pines are common, and no garden changes before its owner decorates it.
export function WinterVisitors({
    stacks,
    blockData,
}: {
    stacks: Stack[];
    blockData: BlockData[];
}) {
    const night = useGameState((state) => isBirdNight(state.timeOfDay));
    const dawn = useGameState((state) => isWinterDawn(state.timeOfDay));
    const world = useGameState((state) => state.faunaWorld);
    const lifted = useGameState((state) => state.pickupBlock?.id);
    const species = night ? 'WinterOwl' : 'WinterRobin';
    const id = `winter-visitor:${species}`;
    const visit = useMemo(() => {
        if (
            !stacks.some(({ blocks }) =>
                blocks.some(({ name }) => getWinterItem(name)),
            )
        )
            return;
        const present = new Set(
            stacks.map((stack) => stack.blocks.at(-1)?.name),
        );
        if (
            dawn &&
            !present.has('WinterRoeDeer') &&
            (present.has('Pine') || present.has('PineAdvent'))
        ) {
            const walk = planWinterVisit(stacks, blockData, lifted);
            if (walk) return { walk };
        }
        if (present.has(species)) return;
        const perches = winterPerches(
            stacks,
            blockData,
            night,
            species,
            lifted,
        );
        if (!perches.some((perch) => perch.primary)) return;
        return {
            flight: createWinterFlight(
                perches,
                winterFlightObstacles(stacks, blockData),
                world,
                id,
            ),
        };
    }, [stacks, blockData, dawn, night, species, lifted, world, id]);
    if (!visit) return null;
    if (visit.walk)
        return (
            <WinterAnimalMesh
                key="deer"
                id="winter-visitor:WinterRoeDeer"
                species="WinterRoeDeer"
                walk={visit.walk}
                home={visit.walk.points[0]}
                visitor
            />
        );
    return (
        <WinterAnimalMesh
            key={id}
            id={id}
            species={species}
            flight={visit.flight}
            visitor
        />
    );
}
