import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import { Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import {
    contactShadowSnowCrest,
    resolveContactShadowLift,
} from '../../scene/contactShadowStyle';
import { snowPresets } from '../../snow/snowPresets';
import { isFenceTopologyBlockName } from '../fenceConnections';
import {
    createMulchPatchGeometry,
    getMulchPatchConnectionsFromMask,
    isolatedMulchPatchConnectionMask,
    mulchBlockNames,
} from '../raisedBed/mulchPatchGeometry';
import { getWalkwayVisualTopOffset } from '../walkwayPlacement';
import {
    contactShadowCubeSnowCrest,
    getContactShadowReceiverSnow,
    getContactShadowReceiverVisualTop,
    getMeasuredStaticContactShadowProfile,
    getStaticContactShadowProfile,
    isFlatTerrainSurfaceBlockName,
    isSlopedTerrainBlockName,
    isStaticContactShadowExcludedName,
    isWalkableCoverBlockName,
    noContactShadowReceiverSnow,
    raisedBedContactShadowName,
    resolveStaticContactShadowSpread,
    shadeContactShadowName,
    staticContactShadowFoliageScale,
} from './staticContactShadowProfiles';

const blockData = getLocalSandboxBlockData();

describe('static contact shadow profiles', () => {
    it('gives every standing catalogue block a measured blob', () => {
        const unmeasured = blockData
            .map((entry) => entry.information.name)
            .filter(
                (name) =>
                    !isStaticContactShadowExcludedName(name) &&
                    !isFenceTopologyBlockName(name) &&
                    name !== raisedBedContactShadowName &&
                    name !== shadeContactShadowName &&
                    getMeasuredStaticContactShadowProfile(name) === null,
            );

        assert.deepEqual(unmeasured, []);
    });

    it('keeps each blob near its footprint and soft', () => {
        for (const entry of blockData) {
            const name = entry.information.name;
            const profile = getStaticContactShadowProfile(name, entry);
            if (!profile) {
                continue;
            }
            const span = getGardenBlockSpan(entry, 0);
            for (const part of profile) {
                const spread = resolveStaticContactShadowSpread(part);
                assert.ok(part.halfWidth > 0 && part.halfDepth > 0, name);
                assert.ok(spread > 0 && spread <= 0.45, name);
                assert.ok(
                    (part.strength ?? 1) > 0 && (part.strength ?? 1) <= 1,
                    name,
                );
                // Cores follow the lower body; a few legacy models overhang
                // their tile by a little.
                assert.ok(
                    Math.abs(part.offsetX ?? 0) + part.halfWidth <=
                        span.width / 2 + 0.12,
                    `${name} is wider than its footprint`,
                );
                assert.ok(
                    Math.abs(part.offsetZ ?? 0) + part.halfDepth <=
                        span.depth / 2 + 0.12,
                    `${name} is deeper than its footprint`,
                );
            }
        }
    });

    it('skips terrain, flat ground cover and moving actors', () => {
        for (const name of [
            'Block_Grass',
            'Block_Water',
            'Block_Grass_Angle',
            'MulchWood',
            'StoneWalkway',
            'BeachTowelStriped',
            'Cow',
            'BeachBall',
        ]) {
            assert.equal(getStaticContactShadowProfile(name), null, name);
        }
    });

    it('grounds the autumn props and shades only the parts that touch', () => {
        for (const [name, parts] of Object.entries({
            AutumnGrassTuft: 1,
            AutumnLeafPileMound: 1,
            AutumnLeafPileCrescent: 3,
            WoodlandAcorns: 3,
            WoodlandConkers: 5,
        })) {
            const profile = getMeasuredStaticContactShadowProfile(name) ?? [];
            assert.equal(profile.length, parts, name);
            for (const part of profile)
                assert.ok(resolveStaticContactShadowSpread(part) > 0, name);
            if (name === 'AutumnGrassTuft')
                assert.ok((profile[0].strength ?? 1) < 0.6);
            if (parts === 1) continue;
            // The middle of the group lies in the open.
            for (const part of profile)
                assert.ok(
                    Math.hypot(part.offsetX ?? 0, part.offsetZ ?? 0) >
                        Math.max(part.halfWidth, part.halfDepth),
                    name,
                );
        }
    });

    it('shares one profile across colour variants', () => {
        assert.equal(
            getStaticContactShadowProfile('ArrowSignRedLeft'),
            getStaticContactShadowProfile('ArrowSignWoodDown'),
        );
        assert.equal(
            getStaticContactShadowProfile('GiftBox_RedWhite'),
            getStaticContactShadowProfile('GiftBox_GoldRed'),
        );
        assert.equal(
            getStaticContactShadowProfile('HarvestPumpkinSquatOrange'),
            getStaticContactShadowProfile('HarvestPumpkinSquatGreen'),
        );
    });

    it('sizes an unknown block from its hitbox', () => {
        const template = blockData.find(
            (entry) => entry.information.name === 'Bucket',
        );
        assert.ok(template);
        const [narrow] =
            getStaticContactShadowProfile('NewNarrowProp', {
                ...template,
                attributes: {
                    ...template.attributes,
                    hitboxDepth: 0.2,
                    hitboxWidth: 0.8,
                },
            }) ?? [];

        assert.ok(narrow);
        assert.ok(narrow.halfWidth > narrow.halfDepth);
        assert.ok(narrow.halfWidth < 0.4, 'shrunk to the lower body');
    });

    it('tells flat terrain from slopes', () => {
        assert.equal(isFlatTerrainSurfaceBlockName('Block_Grass'), true);
        assert.equal(
            isFlatTerrainSurfaceBlockName('Block_Stone_Stairs'),
            false,
        );
        assert.equal(isFlatTerrainSurfaceBlockName('Block_Water'), false);
        assert.equal(isSlopedTerrainBlockName('Block_Sand_Corner'), true);
        assert.equal(isSlopedTerrainBlockName('Block_Grass'), false);
        assert.equal(isSlopedTerrainBlockName('Block_Swamp_Water'), false);
    });

    it('knows the snow on every surface a blob can lie on', () => {
        const receivers = blockData
            .map((entry) => entry.information.name)
            .filter(
                (name) =>
                    isFlatTerrainSurfaceBlockName(name) ||
                    isWalkableCoverBlockName(name),
            );
        const withoutSnow = receivers.filter(
            (name) =>
                getContactShadowReceiverSnow(name) ===
                noContactShadowReceiverSnow,
        );

        assert.ok(receivers.length > 10);
        assert.deepEqual(withoutSnow, []);
        assert.deepEqual(getContactShadowReceiverSnow('Block_Grass'), {
            coverageMultiplier: snowPresets.grassFlat.coverageMultiplier,
            crest: contactShadowCubeSnowCrest,
            lift: 0.01,
            maxThickness: snowPresets.grassFlat.maxThickness,
        });
        assert.equal(
            getContactShadowReceiverSnow('Block_Stone').crest,
            contactShadowSnowCrest,
            'fine-grained drifts keep the default crest',
        );
        assert.equal(
            getContactShadowReceiverSnow('Block_Ground').maxThickness,
            0.22,
        );
        assert.equal(
            getContactShadowReceiverSnow('Bucket'),
            noContactShadowReceiverSnow,
        );
    });

    it('rises to the top of the even snow the ground cubes draw', () => {
        // The cubes draw their snow in their own material, at one even depth
        // across a top (weatherSurfaceMaterial.ts): the snow's amount times
        // its maxThickness, with no drifts. A blob at that crest lies on the
        // snow, neither buried in it nor floating over it.
        assert.equal(contactShadowCubeSnowCrest, 1);
        for (const name of [
            'Block_Grass',
            'Block_Sand',
            'Block_Dry_Ground',
            'Block_Snow',
            'Block_Snow_Falling',
        ]) {
            const receiver = getContactShadowReceiverSnow(name);
            assert.equal(receiver.crest, contactShadowCubeSnowCrest, name);
            for (const coverage of [0.3, 0.6, 1]) {
                const amount = Math.min(
                    1,
                    coverage * receiver.coverageMultiplier,
                );
                assert.ok(
                    resolveContactShadowLift(coverage, receiver) >=
                        receiver.lift + amount * receiver.maxThickness,
                    name,
                );
            }
        }
    });

    it('lies on the drawn top of mulch, and at the block height of walkways', () => {
        const geometry = createMulchPatchGeometry({
            connections: getMulchPatchConnectionsFromMask(
                isolatedMulchPatchConnectionMask,
            ),
        });
        geometry.computeBoundingBox();
        const mulchTop = geometry.boundingBox?.max.y ?? 0;
        geometry.dispose();
        const mulchHeight = 0.01;

        assert.ok(mulchTop > mulchHeight);
        for (const name of mulchBlockNames) {
            // The geometry stores float32 positions.
            assert.equal(
                Math.fround(getContactShadowReceiverVisualTop(name)),
                mulchTop,
                name,
            );
        }

        const walkwayHeight = 0.1;
        for (const name of ['StoneWalkway', 'WoodenWalkway']) {
            assert.equal(getContactShadowReceiverVisualTop(name), 0);
            for (const support of ['Block_Grass', 'Block_Water', 'Bucket']) {
                const walkway = { id: name, name, rotation: 0 };
                const stack = {
                    blocks: [
                        { id: support, name: support, rotation: 0 },
                        walkway,
                    ],
                    position: new Vector3(),
                };
                assert.ok(
                    getWalkwayVisualTopOffset(stack, walkway) <= walkwayHeight,
                    `${name} on ${support} draws above its block height`,
                );
            }
        }
    });

    it('fades crown pools with the canopy of deciduous trees and bushes only', () => {
        const crownOf = (name: string) =>
            getStaticContactShadowProfile(name)?.find((part) => part.foliage);

        assert.ok(crownOf('Tree'));
        assert.ok(crownOf('SeasonalMaple'));
        assert.ok(crownOf('Bush'));
        assert.equal(crownOf('PalmTree'), undefined, 'palms stay green');
        assert.equal(crownOf('Pine'), undefined, 'pines stay green');
        for (const name of ['Tree', 'SeasonalMaple', 'Bush']) {
            const contact = getStaticContactShadowProfile(name)?.[0];
            const crown = crownOf(name);
            assert.ok(contact && !contact.foliage, `${name} keeps its contact`);
            assert.ok(
                crown && contact.halfWidth < crown.halfWidth,
                `${name} contact sits inside its pool`,
            );
        }
        assert.equal(staticContactShadowFoliageScale.full, 1);
        assert.ok(
            staticContactShadowFoliageScale.thinning <
                staticContactShadowFoliageScale.full,
        );
        assert.ok(
            staticContactShadowFoliageScale.sparse <
                staticContactShadowFoliageScale.thinning,
        );
        assert.ok(staticContactShadowFoliageScale.sparse <= 0.2);
    });
});
