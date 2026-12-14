import { type BufferGeometry, type Group, MathUtils, type Mesh } from 'three';
import type { Season } from '../scene/seasonState';
import { configureActorMeshShadows } from './animals/actorMeshShadows';
import { type WinterSpecies, winterAnimalGeometry } from './winterWildlife';

export type WinterMotion = {
    moving?: boolean;
    bound?: number;
    stride?: number;
    rest?: number;
    flight?: number;
    gaze?: number;
    climb?: boolean;
    dive?: number;
};

// Clone the transform hierarchy only. All material and vertex data stay shared
// except the stoat's warm coat. Rest transforms are in joint-local space.
export function createWinterRig(
    source: Group,
    species: WinterSpecies,
    season: Season,
    visitor = false,
) {
    const scene = source.clone(true);
    const owned: BufferGeometry[] = [];
    const parts = new Map<string, Mesh>();
    // Moving actors stay out of the event-refreshed directional shadow map,
    // which would keep their shadow at the pose it last drew. The grounding
    // shadow follows them instead, as it does for the other animals.
    const { primaryCasterCount } = configureActorMeshShadows(scene, (node) => {
        node.receiveShadow = true;
        if (visitor) node.raycast = () => null;
        const part = node.name.slice(species.length + 1);
        parts.set(part, node);
        if (!part.startsWith('Eye') && !part.startsWith('Glint')) {
            const geometry = winterAnimalGeometry(
                node.geometry,
                species,
                season,
            );
            if (geometry !== node.geometry) {
                owned.push(geometry);
                node.geometry = geometry;
            }
        }
    });
    function joint(name: string) {
        const node = parts.get(name);
        if (!node) throw new Error(`Missing ${species}_${name} joint`);
        return node;
    }
    const body = joint('Body'),
        head = joint('Head'),
        eyeL = joint('EyeL'),
        eyeR = joint('EyeR');
    // Each glint is a child of its eye, so it closes with it; a closed eye
    // shows no glint.
    const glintL = parts.get('GlintL'),
        glintR = parts.get('GlintR');
    const left = joint('LegFL'),
        right = joint('LegFR');
    const backL = parts.get('LegBL'),
        backR = parts.get('LegBR');
    const wingL = parts.get('WingL'),
        wingR = parts.get('WingR');
    const earL = parts.get('EarL'),
        earR = parts.get('EarR');
    const tail = parts.get('Tail');
    const rest = [...parts.values()].map((node) => ({
        node,
        position: node.position.clone(),
    }));
    function reset() {
        for (const { node, position } of rest) {
            node.rotation.set(0, 0, 0);
            node.scale.setScalar(1);
            node.position.copy(position);
        }
    }
    function pose(
        t: number,
        {
            moving,
            bound = 0,
            stride = 0,
            rest = 0,
            flight = 0,
            gaze,
            dive = 0,
            climb = false,
        }: WinterMotion,
    ) {
        reset();
        const fox = species === 'WinterFox';
        const owl = species === 'WinterOwl';
        const deer = species === 'WinterRoeDeer';
        const stoat = species === 'WinterStoat';
        const sleep = fox ? rest : 0;
        const blink = Math.max(
            0,
            1 - Math.abs((t % (owl ? 3.3 : 4.7)) - 2.4) / 0.115,
        );
        const closed = Math.max(sleep, blink);
        eyeL.scale.y = eyeR.scale.y = 1 - 0.94 * closed;
        if (glintL && glintR) glintL.visible = glintR.visible = closed < 0.5;
        const swing = moving ? Math.sin(stride) : 0;
        const sniff = Math.sin(3 * t) * 0.043;
        head.rotation.x = sniff;
        head.rotation.y = (moving ? 0.035 : 0.19) * Math.sin(1.7 * t);
        if (backL && backR && earL && earR) {
            const reach = deer || species === 'WinterReindeer' ? 0.36 : 0.52;
            const walk = reach * swing * (1 - bound);
            const fold = stoat ? rest : sleep;
            left.rotation.x = walk - 0.8 * bound + 1.1 * fold;
            right.rotation.x = -walk - 0.8 * bound + 1.1 * fold;
            backL.rotation.x = -walk + 0.78 * bound - 1.08 * fold;
            backR.rotation.x = walk + 0.78 * bound - 1.08 * fold;
            // A swinging leg shortens vertically. Lower the hips with the
            // planted diagonal pair and tuck the feet before settling.
            const strideDrop = stoat ? 0.007 : fox ? 0.012 : 0.016;
            body.position.y -= strideDrop * swing ** 2 * (1 - bound);
            // The stoat's short legs hardly shorten until they are well
            // folded, so its hips follow later than the fox's.
            body.position.y -= stoat ? 0.05 * fold ** 3 : 0.061 * fold ** 2;
            const lift = moving ? 0.04 * Math.cos(stride) : 0;
            left.position.y += Math.max(0, lift);
            backR.position.y += Math.max(0, lift);
            right.position.y += Math.max(0, -lift);
            backL.position.y += Math.max(0, -lift);
            const twitch = 0.25 * Math.max(0, Math.sin(t * 2.7)) ** 12;
            const alert = deer ? 0.49 * rest : -0.44 * sleep;
            earL.rotation.z = alert + twitch;
            earR.rotation.z = -alert - 0.1 * Math.sin(t * 2);
            if (tail) tail.rotation.y = 0.11 * Math.sin(t * (moving ? 6 : 2.2));
            if (fox && tail) {
                // Fold the paws, turn the cheek toward the white brush, then
                // bring the tip forward around the haunches to the muzzle.
                head.position.y -= 0.093 * sleep;
                head.position.z -= 0.032 * sleep;
                head.rotation.set(
                    0.19 * sleep + sniff,
                    1.37 * sleep + head.rotation.y * (1 - sleep),
                    0.14 * sleep,
                    'YXZ',
                );
                tail.rotation.set(
                    0,
                    -1.06 * sleep + tail.rotation.y * (1 - sleep),
                    -0.44 * sleep,
                    'YXZ',
                );
                tail.scale.x += 0.12 * sleep;
            } else if (deer) {
                head.rotation.x -= 0.19 * rest;
            } else if (stoat) {
                head.rotation.x += moving ? 0.13 : -0.17 + 0.43 * rest;
                head.position.y += moving ? -0.035 : 0.025 - 0.1 * rest;
                if (tail) tail.rotation.z = -0.35 * rest;
            } else {
                head.rotation.x += rest * (0.62 + 0.09 * Math.sin(t * 6));
                head.rotation.y *= 1 - rest;
            }
        }
        if (wingL && wingR) {
            const flutter = owl
                ? 1.32 + 0.18 * Math.sin(t * 6)
                : 1.18 + 0.64 * Math.sin(t * 18);
            wingL.rotation.z = flight * flutter + 0.12 * Math.abs(sniff);
            wingR.rotation.z = -wingL.rotation.z;
            left.rotation.x = right.rotation.x = flight * 0.91;
            if (owl) {
                head.rotation.y =
                    MathUtils.clamp(
                        gaze ?? 0.83 * Math.sin(t * 1.35),
                        -1.36,
                        1.36,
                    ) *
                    (1 - flight);
            } else if (species === 'WinterWoodpecker') {
                const tap = t % 2.6;
                const hit =
                    tap < 0.92 ? Math.sin((tap * Math.PI) / 0.305) ** 6 : 0;
                head.rotation.x = -0.42 + 0.53 * hit;
                head.rotation.y = 0;
                if (climb) {
                    head.position.z -= 0.04 * (1 - hit);
                    left.rotation.x = right.rotation.x = -0.6;
                    if (tail) tail.rotation.x = -1.12;
                }
            } else if (species === 'WinterPenguin') {
                wingL.rotation.z = 0.28 + 0.78 * dive + 0.16 * Math.sin(4 * t);
                wingR.rotation.z = -wingL.rotation.z;
                left.position.y +=
                    Math.max(0, Math.sin(t * 10)) * 0.038 * (1 - dive);
                right.position.y +=
                    Math.max(0, -Math.sin(t * 10)) * 0.038 * (1 - dive);
                head.rotation.x = 0;
                head.rotation.y *= 1 - dive;
            } else {
                head.rotation.z = 0.21 * Math.sin(t * 4.5) * (1 - flight);
                if (tail) tail.rotation.x = 0.17 * Math.sin(t * 5);
            }
        }
    }
    return {
        scene,
        primaryCasterCount,
        pose,
        reset,
        dispose: () => {
            for (const geometry of owned) geometry.dispose();
        },
    };
}
