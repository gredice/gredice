import type {
    ActorGroundingShadowRegistryEntry,
    ActorGroundingShadowSpecies,
} from '../entities/animals/actorGroundingShadowRegistry';
import type { EntityBlockInstanceIndex } from '../entities/entityBlockInstanceIndex';
import {
    isTerrainBlockName,
    isWalkableCoverBlockName,
} from '../entities/helpers/staticContactShadowProfiles';
import { snowBlockNames } from '../entities/magicSnowfallAreas';
import type { LocalSnowCoverField } from '../snow/localSnowCover';
import { snowCoverRules } from '../snow/snowCoverRules';
import type { GameState } from '../useGameState';
import { createFootstepCadence } from './footstepState';

type Position = { x: number; z: number };
type ContactState = Pick<
    GameState,
    'snowCoverage' | 'weatherVisualizationDisabled' | 'appBaseUrl' | 'audio'
>;
const walkingAnimals = new Set<ActorGroundingShadowSpecies>([
    'bird',
    'cat',
    'chicken',
    'cow',
    'dog',
    'goat',
    'hedgehog',
    'horse',
    'piglet',
    'rabbit',
    'sheep',
    'squirrel',
]);
const snowBlocks: ReadonlySet<string> = new Set(snowBlockNames);
const tile = ({ x, z }: Position) => `${Math.round(x)}:${Math.round(z)}`;

export function snowContactPath(variant: number) {
    return `/assets/sounds/snow-contact-v1-${variant + 1}.wav`;
}

/** Keep only exposed snow tiles. A prop above the floor doesn't replace it. */
function snowTiles(index: EntityBlockInstanceIndex) {
    const tiles = new Set<string>();
    for (const name of snowBlockNames) {
        for (const { stack, blockIndex } of index.blocksByName.get(name) ??
            []) {
            const above = stack.blocks[blockIndex + 1];
            if (
                above &&
                (isTerrainBlockName(above.name) ||
                    isWalkableCoverBlockName(above.name))
            )
                continue;
            tiles.add(tile(stack.position));
        }
    }
    return tiles;
}

type Walker = {
    x: number;
    z: number;
    distance: number;
    cadence: ReturnType<typeof createFootstepCadence>;
};

/** One per scene. Read the actual surface at contact time, independent of falling flakes. */
export function createSnowContacts(
    getState: () => ContactState,
    localSnow: Pick<LocalSnowCoverField, 'resolveCover'>,
) {
    const terrain = new Map<Set<string>, number>();
    const walkers = new WeakMap<object, Walker>();
    let lastWalkerStep = -Infinity;
    let blockVariant = 0;

    function covered(position: Position) {
        const state = getState();
        if (state.weatherVisualizationDisabled) return false;
        if (
            localSnow.resolveCover(position.x, position.z) >
            snowCoverRules.ramp[0]
        )
            return true;
        for (const [tiles, minCoverage] of terrain) {
            if (
                state.snowCoverage >= minCoverage ||
                (tiles.size && tiles.has(tile(position)))
            )
                return true;
        }
        return !terrain.size && state.snowCoverage > snowCoverRules.ramp[0];
    }

    // Other walkers share a quieter, rate-limited layer. The player has
    // their own gait clock so a herd can never steal a player footstep.
    function walk(
        actor: object,
        id: string,
        position: Position,
        time: number,
        grounded: boolean,
        y: number,
    ) {
        const { x, z } = position;
        if (!grounded || !covered(position)) {
            walkers.delete(actor);
            return;
        }
        let walker = walkers.get(actor);
        if (!walker) {
            walker = { x, z, distance: 0, cadence: createFootstepCadence(id) };
            walkers.set(actor, walker);
        }
        walker.distance += Math.hypot(x - walker.x, z - walker.z);
        walker.x = x;
        walker.z = z;
        const step = walker.cadence.update({
            x,
            y,
            z,
            grounded,
            time,
            distance: walker.distance,
        });
        if (!step || (time >= lastWalkerStep && time - lastWalkerStep < 0.35))
            return;
        const state = getState();
        if (state.audio.getState().isSuspended) return;
        lastWalkerStep = time;
        void state.audio.playOneShot(
            'ambient',
            state.appBaseUrl + snowContactPath(step.variant),
            {
                volume: step.volume * 0.5,
                queueWhenLocked: false,
                maxDelayMs: 100,
                silentFailure: true,
            },
        );
    }

    return {
        covered,
        register(index: EntityBlockInstanceIndex, minCoverage: number) {
            const tiles = snowTiles(index);
            terrain.set(tiles, minCoverage);
            return () => {
                terrain.delete(tiles);
            };
        },
        block(name: string, origin: Position, destination?: Position) {
            const state = getState();
            if (
                state.weatherVisualizationDisabled ||
                !(
                    snowBlocks.has(name) ||
                    covered(origin) ||
                    (destination && covered(destination))
                )
            )
                return;
            void state.audio.playOneShot(
                'effects',
                state.appBaseUrl + snowContactPath(blockVariant),
                {
                    volume: 0.32,
                    queueWhenLocked: false,
                    maxDelayMs: 100,
                    silentFailure: true,
                },
            );
            blockVariant = (blockVariant + 1) % 3;
        },
        animal(entry: ActorGroundingShadowRegistryEntry, time: number) {
            if (
                entry.kind === 'placement' ||
                !walkingAnimals.has(entry.species)
            )
                return;
            const { actorY, receiverY, visible } = entry.state;
            walk(
                entry,
                entry.id,
                entry.state,
                time,
                visible && Math.abs(actorY - receiverY) < 0.08,
                receiverY,
            );
        },
        walk,
    };
}
