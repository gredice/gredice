import * as THREE from 'three';
import { cropLeafPalette } from '../lib/cropPalette';
import type { PlantDefinition } from '../lib/plant-definitions';
import { getNominalMaturePlantHeight } from '../lib/plantNominalHeight';
import type {
    PlantLodSummary,
    PlantRenderData,
    PlantStemSegment,
} from '../lib/plantRenderData';
import { SeededRNG } from '../lib/rng';
import { resolveVegetableColor } from '../lib/vegetableRenderMetadata';
import { createDeadPlantPose } from './deadPlantPose';
import type {
    DevelopmentalPlantGraph,
    PlantOrgan,
    PlantOrganTransform,
    PlantVector3,
} from './developmentalPlantGraph';
import { restLivingFruit } from './restingProduce';

interface BuildDevelopmentalPlantRenderDataOptions {
    flowerGrowth: number;
    fruitGrowth: number;
    graph: DevelopmentalPlantGraph;
    plantDefinition: PlantDefinition;
    renderDetailedGeometry: boolean;
    showFlowers?: boolean;
    showLeaves?: boolean;
    showProduce?: boolean;
}

const STEM_UP = new THREE.Vector3(0, 1, 0);
/** Share of a storage root's radius that shows as its shoulder. */
const ROOT_VISIBLE_RADIUS_FRACTION = 0.6;
const MIN_VISIBLE_SCALE = 0.001;

interface OrganAttachment {
    current: THREE.Vector3;
    mature: THREE.Vector3;
}

function toVector3(value: PlantVector3) {
    return new THREE.Vector3(value[0], value[1], value[2]);
}

function toMatrix(
    transform: PlantOrganTransform,
    position: THREE.Vector3,
    scaleMultiplier = 1,
) {
    return new THREE.Matrix4().compose(
        position,
        new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
                transform.rotationRadians[0],
                transform.rotationRadians[1],
                transform.rotationRadians[2],
                'YXZ',
            ),
        ),
        new THREE.Vector3(
            transform.scale[0] * scaleMultiplier,
            transform.scale[1] * scaleMultiplier,
            transform.scale[2] * scaleMultiplier,
        ),
    );
}

function toStemSegment(
    start: THREE.Vector3,
    end: THREE.Vector3,
    startRadius: number,
    endRadius: number,
): PlantStemSegment | null {
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length <= MIN_VISIBLE_SCALE) {
        return null;
    }

    const quaternion = new THREE.Quaternion().setFromUnitVectors(
        STEM_UP,
        direction.normalize(),
    );

    return {
        endRadius,
        matrix: new THREE.Matrix4().compose(
            start,
            quaternion,
            new THREE.Vector3(1, length, 1),
        ),
        startRadius,
    };
}

function getParentOffset(
    organ: PlantOrgan,
    attachmentByOrganId: Map<string, OrganAttachment>,
) {
    if (!organ.parentId) {
        return new THREE.Vector3();
    }

    const parentAttachment = attachmentByOrganId.get(organ.parentId);
    if (!parentAttachment) {
        throw new TypeError(
            `Plant organ ${organ.id} cannot render before its parent ${organ.parentId}`,
        );
    }

    return parentAttachment.current.clone().sub(parentAttachment.mature);
}

function rememberTranslatedAttachment(
    organId: string,
    maturePosition: PlantVector3,
    parentOffset: THREE.Vector3,
    attachmentByOrganId: Map<string, OrganAttachment>,
) {
    const mature = toVector3(maturePosition);
    const current = mature.clone().add(parentOffset);
    attachmentByOrganId.set(organId, { current, mature });
    return current;
}

function getTransformRadius(transform: PlantOrganTransform) {
    return Math.max(transform.scale[0], transform.scale[1], transform.scale[2]);
}

export function buildDevelopmentalPlantRenderData({
    flowerGrowth,
    fruitGrowth,
    graph,
    plantDefinition,
    renderDetailedGeometry,
    showFlowers = true,
    showLeaves = true,
    showProduce = true,
}: BuildDevelopmentalPlantRenderDataOptions): PlantRenderData {
    if (graph.plantKey !== plantDefinition.key) {
        throw new TypeError(
            `Plant ${plantDefinition.name} cannot render a ${graph.plantKey} graph`,
        );
    }

    const stemSegments: PlantStemSegment[] = [];
    const leaves: THREE.Matrix4[] = [];
    const leafColors: THREE.Color[] = [];
    const flowers: THREE.Matrix4[] = [];
    const thorns: THREE.Matrix4[] = [];
    const vegetables: PlantRenderData['vegetables'] = [];
    const attachmentByOrganId = new Map<string, OrganAttachment>();
    const deadPose =
        plantDefinition.condition === 'dead'
            ? createDeadPlantPose(graph, plantDefinition)
            : null;
    const baseLeafColor = new THREE.Color(plantDefinition.leaf.color);
    const highlightLeafColor = new THREE.Color(cropLeafPalette.highlight);
    const senescentLeafColor = new THREE.Color(cropLeafPalette.senescent);
    const nominalMatureHeight = Math.max(
        getNominalMaturePlantHeight(plantDefinition),
        0.01,
    );
    const dominantColor = new THREE.Color(plantDefinition.stem.color);
    let maxHeight = 0.12;
    let maxHorizontalReach = 0.06;
    let maxStemRadius = plantDefinition.stem.minRadius;
    let foliageSamples = 0;
    let foliageSumY = 0;
    let accentSamples = 0;
    let accentSumY = 0;
    const accentColorSum = new THREE.Color(0, 0, 0);
    let accentColorWeight = 0;
    let accentRadiusSquareSum = 0;

    const trackAccentColor = (color: THREE.Color, radius: number) => {
        const weight = Math.max(radius * radius, Number.EPSILON);
        accentColorSum.r += color.r * weight;
        accentColorSum.g += color.g * weight;
        accentColorSum.b += color.b * weight;
        accentColorWeight += weight;
    };

    const trackPosition = (position: THREE.Vector3, radius = 0) => {
        maxHeight = Math.max(maxHeight, position.y + radius);
        maxHorizontalReach = Math.max(
            maxHorizontalReach,
            Math.hypot(position.x, position.z) + radius,
        );
    };

    for (const organ of graph.organs) {
        const parentOffset = getParentOffset(organ, attachmentByOrganId);
        switch (organ.type) {
            case 'internode':
            case 'branch':
            case 'petiole':
            case 'runner':
            case 'tendril': {
                const visibleGrowth = organ.developmentStage * organ.health;
                const matureStart = toVector3(organ.start);
                const livingStart = matureStart.clone().add(parentOffset);
                const growth = toVector3(organ.end)
                    .sub(matureStart)
                    .multiplyScalar(visibleGrowth);
                const placed = deadPose
                    ? deadPose.poseSegment(organ, livingStart, growth)
                    : {
                          end: livingStart.clone().add(growth),
                          radiusScale: 1,
                          start: livingStart,
                      };
                attachmentByOrganId.set(organ.id, {
                    current: placed?.end ?? livingStart,
                    mature: toVector3(organ.end),
                });
                if (!placed) {
                    break;
                }

                const { end, radiusScale, start } = placed;
                const startRadius = organ.startRadius * radiusScale;
                const endRadius = organ.endRadius * radiusScale;
                trackPosition(start, startRadius);
                trackPosition(end, endRadius);
                maxStemRadius = Math.max(maxStemRadius, startRadius, endRadius);
                if (!renderDetailedGeometry) {
                    break;
                }

                const segment = toStemSegment(
                    start,
                    end,
                    startRadius * visibleGrowth,
                    endRadius * visibleGrowth,
                );
                if (segment) {
                    stemSegments.push(segment);
                }
                break;
            }
            case 'leaf': {
                const position = rememberTranslatedAttachment(
                    organ.id,
                    organ.transform.position,
                    parentOffset,
                    attachmentByOrganId,
                );
                const visibleGrowth = organ.developmentStage * organ.health;
                if (!showLeaves || visibleGrowth <= 0.01) {
                    break;
                }

                if (deadPose) {
                    const leaf = deadPose.poseLeaf(organ, position);
                    if (leaf) {
                        // A dry leaf may have dropped off, and it arches
                        // over its own base and tip: measure where it lies.
                        const { bottom, reach, top } = leaf.extent;
                        foliageSamples += 1;
                        foliageSumY += (bottom + top) / 2;
                        maxHeight = Math.max(maxHeight, top);
                        maxHorizontalReach = Math.max(
                            maxHorizontalReach,
                            reach,
                        );
                        if (renderDetailedGeometry) {
                            leaves.push(leaf.matrix);
                            leafColors.push(leaf.color);
                        }
                    }
                    break;
                }

                const radius =
                    getTransformRadius(organ.transform) * organ.health;
                foliageSamples += 1;
                foliageSumY += position.y;
                trackPosition(position, radius);
                const leafRng = new SeededRNG(
                    `${graph.seed}:${graph.plantKey}:organ-renderer:${organ.id}`,
                );
                const hueShift = leafRng.nextRange(-0.025, 0.025);
                // Leaves vary a little in hue and lightness but never lose
                // saturation: main surfaces stay at 0.55 or more on screen.
                const saturationShift = leafRng.nextRange(-0.015, 0.05);
                const lightnessShift = leafRng.nextRange(-0.035, 0.025);
                // Upper leaves catch the light: they lean toward the crop leaf
                // highlight, so the plant reads as one lit mass with a lighter
                // cap instead of a flat colour. It depends only on the leaf's
                // mature height, so a leaf keeps its colour while it grows.
                const capLift = THREE.MathUtils.smoothstep(
                    organ.transform.position[1] / nominalMatureHeight,
                    0.25,
                    1.05,
                );
                // The lean stays small: the highlight is lighter and a little
                // less saturated, and leaves turned to the sun brighten it
                // further, so a strong lean washes the top of a plant out.
                const color = baseLeafColor
                    .clone()
                    .lerp(
                        highlightLeafColor,
                        0.04 + capLift * 0.28 + leafRng.nextRange(0, 0.08),
                    )
                    .offsetHSL(hueShift, saturationShift, lightnessShift)
                    .lerp(senescentLeafColor, (1 - organ.health) * 0.82);
                if (renderDetailedGeometry) {
                    leaves.push(
                        toMatrix(organ.transform, position, organ.health),
                    );
                    leafColors.push(color);
                }
                break;
            }
            case 'flower': {
                const position = rememberTranslatedAttachment(
                    organ.id,
                    organ.transform.position,
                    parentOffset,
                    attachmentByOrganId,
                );
                const visibleGrowth = organ.developmentStage * flowerGrowth;
                // A dead plant has dropped its flowers.
                if (deadPose || !showFlowers || visibleGrowth <= 0.01) {
                    break;
                }

                const radius =
                    getTransformRadius(organ.transform) * flowerGrowth;
                accentSamples += 1;
                accentSumY += position.y;
                accentRadiusSquareSum += radius * radius;
                trackAccentColor(
                    new THREE.Color(plantDefinition.flower.color),
                    radius,
                );
                trackPosition(position, radius);
                if (renderDetailedGeometry) {
                    flowers.push(
                        toMatrix(organ.transform, position, flowerGrowth),
                    );
                }
                break;
            }
            case 'fruit':
            case 'root': {
                const livingPosition = rememberTranslatedAttachment(
                    organ.id,
                    organ.transform.position,
                    parentOffset,
                    attachmentByOrganId,
                );
                const visibleGrowth = organ.developmentStage * fruitGrowth;
                if (!showProduce || visibleGrowth <= 0.01) {
                    break;
                }

                const radius =
                    getTransformRadius(organ.transform) * visibleGrowth;
                const livingColor = new THREE.Color(
                    resolveVegetableColor(
                        organ.produceType,
                        organ.developmentStage,
                    ),
                );
                const deadProduce = deadPose?.poseProduce(
                    organ,
                    livingPosition,
                    livingColor,
                    visibleGrowth,
                );
                // A storage root grows in the soil; a fruit only lies on it.
                const produce =
                    deadProduce ??
                    (organ.type === 'fruit'
                        ? restLivingFruit(organ, livingPosition, visibleGrowth)
                        : null);
                const color = deadProduce?.color ?? livingColor;
                const position = produce?.position ?? livingPosition;
                accentSamples += 1;
                accentSumY += Math.max(0.04, position.y);
                // Only the shoulder of a root shows above the soil.
                const visibleRadius =
                    organ.type === 'root'
                        ? radius * ROOT_VISIBLE_RADIUS_FRACTION
                        : radius;
                accentRadiusSquareSum += visibleRadius * visibleRadius;
                trackAccentColor(color, radius);
                trackPosition(position, radius);
                if (renderDetailedGeometry) {
                    vegetables.push({
                        color,
                        growth: visibleGrowth,
                        matrix:
                            produce?.matrix ??
                            toMatrix(organ.transform, position),
                        type: organ.produceType,
                    });
                }
                break;
            }
            case 'thorn': {
                const position = rememberTranslatedAttachment(
                    organ.id,
                    organ.transform.position,
                    parentOffset,
                    attachmentByOrganId,
                );
                if (organ.developmentStage <= 0.01) {
                    break;
                }

                const radius = getTransformRadius(organ.transform);
                trackPosition(position, radius);
                if (renderDetailedGeometry) {
                    thorns.push(toMatrix(organ.transform, position));
                }
                break;
            }
            case 'meristem': {
                const position = rememberTranslatedAttachment(
                    organ.id,
                    organ.position,
                    parentOffset,
                    attachmentByOrganId,
                );
                trackPosition(position);
                break;
            }
        }
    }

    const accentColor =
        accentColorWeight > 0
            ? `#${accentColorSum
                  .multiplyScalar(1 / accentColorWeight)
                  .getHexString()}`
            : undefined;

    dominantColor.lerp(baseLeafColor, showLeaves ? 0.68 : 0.2);
    if (accentColor) {
        dominantColor.lerp(new THREE.Color(accentColor), 0.16);
    }

    const canopyWidth =
        showLeaves && foliageSamples > 0
            ? Math.max(maxHorizontalReach * 2, 0.22)
            : Math.max(maxHorizontalReach * 1.15, maxStemRadius * 5, 0.12);
    const height = Math.max(maxHeight, 0.24);
    const lodSummary: PlantLodSummary = {
        accentCenterY:
            accentSamples > 0
                ? Math.max(0.08, accentSumY / accentSamples)
                : Math.max(height * 0.7, 0.12),
        accentColor,
        accentRadius:
            accentSamples > 0
                ? Math.sqrt(accentRadiusSquareSum / accentSamples)
                : undefined,
        canopyCenterY:
            showLeaves && foliageSamples > 0
                ? foliageSumY / foliageSamples
                : Math.max(height * 0.66, 0.16),
        canopyWidth,
        condition: plantDefinition.condition,
        dominantColor: `#${dominantColor.getHexString()}`,
        foliageColor: plantDefinition.leaf.color,
        hasFoliage: showLeaves && foliageSamples > 0,
        height,
        stemColor: plantDefinition.stem.color,
        stemWidth: Math.max(maxStemRadius * 4.5, 0.05),
    };

    return {
        flowers,
        leafColors,
        leaves,
        lodSummary,
        stemSegments,
        thorns,
        vegetables,
    };
}
