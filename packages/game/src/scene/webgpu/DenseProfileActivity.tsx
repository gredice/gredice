import type { BlockData } from '@gredice/client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { createAnimalFlightObstacles } from '../../entities/animals/animalFlightSafety';
import { Bird, createBirdHabitats } from '../../entities/birds/Birds';
import {
    Butterfly,
    createButterflyHabitats,
} from '../../entities/butterflies/Butterflies';
import { createButterflySpawnDescriptor } from '../../entities/butterflies/butterflyBehavior';
import { useMeadowEnabled } from '../../entities/groundDecorations/useMeadowEnabled';
import {
    computePollinatorHabitatCenter,
    type PollinatorGarden,
} from '../../entities/pollinators/flowerTargets';
import { SeededRNG } from '../../generators/plant/lib/rng';
import { ParticleType, useParticles } from '../../particles/ParticleSystem';
import { useSceneRenderRequest, useSceneTimeInvalidation } from '../SceneTime';

import type { createProfileActivityClock } from './profileActivityClock';

const nearCenter = ({ x, z }: Vector3) => Math.abs(x) <= 2 && Math.abs(z) <= 2;

/** Retain the dense garden's terrain, authored props and obstacle geometry.
 * Start two resident birds on visible real ground perches and one visitor at
 * real ground flowers, exercising the normal actors, pose rigs and materials. */
export function denseProfileHabitats(
    garden: PollinatorGarden,
    blockData: BlockData[],
    groundDecorationDensity: number,
    meadow = false,
) {
    const residents = createBirdHabitats(garden.stacks, blockData);
    const grounds =
        residents[0]?.grounds.filter(({ position }) => nearCenter(position)) ??
        [];
    const birds = residents.slice(0, 2).flatMap((resident, index) => {
        const preferred = new Vector3(index ? 1 : -2, 0, index ? -2 : 0);
        const perch = grounds.toSorted(
            (a, b) =>
                a.position.distanceToSquared(preferred) -
                b.position.distanceToSquared(preferred),
        )[0];
        return perch
            ? [
                  {
                      ...resident,
                      home: perch,
                      grounds,
                      airAnchors: resident.airAnchors.filter(nearCenter),
                      circleAnchors: resident.circleAnchors.filter(
                          ({ position }) => nearCenter(position),
                      ),
                      trees: resident.trees.filter(({ position }) =>
                          nearCenter(position),
                      ),
                      entities: resident.entities.filter(({ position }) =>
                          nearCenter(position),
                      ),
                  },
              ]
            : [];
    });
    const flowers = createButterflyHabitats({
        blockData,
        garden,
        groundDecorationDensity,
        meadow,
    })
        .flatMap(({ targets }) => targets)
        .toSorted((a, b) => a.position.lengthSq() - b.position.lengthSq())
        .slice(0, 3);
    const id = 'dense-profile-flowers';
    const descriptor = createButterflySpawnDescriptor({
        bornAt: 0,
        gardenId: garden.id,
        habitatId: id,
        spawnSequence: 1,
        targetCount: flowers.length,
    });
    const butterfly = flowers.length
        ? {
              descriptor,
              habitat: {
                  id,
                  seed: descriptor.seed,
                  targets: flowers,
                  center: computePollinatorHabitatCenter(flowers),
              },
          }
        : null;
    return {
        birds,
        butterfly,
        obstacles: createAnimalFlightObstacles({
            blockData,
            stacks: garden.stacks,
        }),
    };
}

export default function DenseProfileActivity({
    clock,
    garden,
    blockData,
    groundDecorationDensity,
}: {
    clock: ReturnType<typeof createProfileActivityClock>;
    garden: PollinatorGarden;
    blockData: BlockData[];
    groundDecorationDensity: number;
}) {
    const meadow = useMeadowEnabled();
    const { birds, butterfly, obstacles } = useMemo(
        () =>
            denseProfileHabitats(
                garden,
                blockData,
                groundDecorationDensity,
                meadow,
            ),
        [garden, blockData, groundDecorationDensity, meadow],
    );
    const [visitorDeparted, setVisitorDeparted] = useState(false);
    const { spawn } = useParticles();
    const canvas = useThree((state) => state.gl.domElement);
    const requestRender = useSceneRenderRequest();
    useSceneTimeInvalidation(
        'profile-fauna-effects',
        clock.mode === 'live',
        60,
    );
    useEffect(() => {
        // This effect commits in the same Suspense boundary as all actor GLBs.
        canvas.dataset.gardenActivityReady = String(
            birds.length === 2 && Boolean(butterfly),
        );
        canvas.dataset.gardenActivityStep = '0';
        function advance(event: Event) {
            clock.request(
                event instanceof CustomEvent ? event.detail : undefined,
            );
            requestRender('profile-fauna-effects-step');
        }
        window.addEventListener('gredice:profile-activity-advance', advance);
        return () => {
            window.removeEventListener(
                'gredice:profile-activity-advance',
                advance,
            );
            delete canvas.dataset.gardenActivityReady;
            delete canvas.dataset.gardenActivityStep;
        };
    }, [birds, butterfly, canvas, clock, requestRender]);
    useFrame(
        () => {
            const step = clock.advance();
            if (!clock.frame.delta) return;
            canvas.dataset.gardenActivityStep = String(step);
            if ((step - 1) % 30 === 0) {
                const rng = new SeededRNG(`dense-profile-burst:${step}`);
                const random = () => rng.nextFloat();
                spawn(ParticleType.Leaf, new Vector3(-1, 0.63, -1), 12, random);
                spawn(ParticleType.Water, new Vector3(1, 0.63, -1), 12, random);
            }
            if (clock.pending()) requestRender('profile-fauna-effects-step');
        },
        { priority: 200 },
    );
    return (
        <>
            {birds.map((habitat) => (
                <Bird key={habitat.id} habitat={habitat} />
            ))}
            {butterfly && !visitorDeparted && (
                <Butterfly
                    {...butterfly}
                    activeConditions
                    habitatAvailable
                    obstacles={obstacles}
                    onDespawn={() => setVisitorDeparted(true)}
                />
            )}
        </>
    );
}
