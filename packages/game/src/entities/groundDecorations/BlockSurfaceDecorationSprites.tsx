'use client';

import { useMemo } from 'react';
import { useGameSceneDetails } from '../../GameSceneDetailContext';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useWeatherNow } from '../../hooks/useWeatherNow';
import { SpriteAtlasBillboard } from '../../sprites/SpriteAtlasBillboard';
import type { Block } from '../../types/Block';
import { useGameState } from '../../useGameState';
import type { BlockSurfaceDecorationPlacement } from './getBlockSurfaceDecorations';
import { getBlockSurfaceDecorations } from './getBlockSurfaceDecorations';
import {
    type GroundDecorationSurface,
    getGrassFlowerDensity,
    groundDecorationAtlasBasePath,
    swampGroundDecorationTint,
} from './groundDecorationConfig';

const compassToDirection: Record<string, number> = {
    E: 90,
    N: 0,
    NE: 45,
    NW: 315,
    S: 180,
    SE: 135,
    SW: 225,
    W: 270,
};

type DirectBlockSurfaceDecorationSpritesProps = {
    block: Block;
    density?: number;
    surface: GroundDecorationSurface;
};

type PrecomputedBlockSurfaceDecorationSpritesProps = {
    blockId: string;
    placements: BlockSurfaceDecorationPlacement[];
    surface: GroundDecorationSurface;
    windDirection: number;
    windSpeed: number;
};

type BlockSurfaceDecorationSpritesProps =
    | DirectBlockSurfaceDecorationSpritesProps
    | PrecomputedBlockSurfaceDecorationSpritesProps;

function ResolvedBlockSurfaceDecorationSprites({
    block,
    density = 1,
    surface,
}: DirectBlockSurfaceDecorationSpritesProps) {
    const { data: garden } = useCurrentGarden();
    const flowerDensity = useGameState((state) =>
        surface === 'grass' ? getGrassFlowerDensity(state.seasonState) : 1,
    );
    const gameWeather = useGameState((state) => state.weather);
    const { data: weatherNow } = useWeatherNow(
        gameWeather == null,
        garden?.farmId,
    );
    const placements = useMemo(
        () =>
            getBlockSurfaceDecorations({
                block,
                density,
                flowerDensity,
                gardenId: garden?.id,
                surface,
            }),
        [block, density, flowerDensity, garden?.id, surface],
    );
    const windSpeed =
        typeof gameWeather?.windSpeed === 'number'
            ? gameWeather.windSpeed
            : (weatherNow?.windSpeed ?? 0);
    const windDirection =
        typeof gameWeather?.windDirection === 'number'
            ? gameWeather.windDirection
            : typeof weatherNow?.windDirection === 'string'
              ? (compassToDirection[weatherNow.windDirection] ?? 0)
              : 0;

    return (
        <PrecomputedBlockSurfaceDecorationSprites
            blockId={block.id}
            placements={placements}
            surface={surface}
            windDirection={windDirection}
            windSpeed={windSpeed}
        />
    );
}

export function PrecomputedBlockSurfaceDecorationSprites({
    blockId,
    placements,
    surface,
    windDirection,
    windSpeed,
}: PrecomputedBlockSurfaceDecorationSpritesProps) {
    return placements.map((placement) => {
        const positionKey = placement.position
            .map((value) => value.toFixed(3))
            .join(':');

        if (placement.kind === 'flower') {
            return (
                <SpriteAtlasBillboard
                    key={`${blockId}:${surface}:${placement.spriteName}:${placement.color}:${placement.scale.toFixed(3)}:${positionKey}`}
                    alphaTest={0.05}
                    atlasBasePath={groundDecorationAtlasBasePath}
                    height={placement.scale}
                    opacity={0.95}
                    position={placement.position}
                    renderOrder={21}
                    rotationZ={placement.rotation}
                    spriteName={placement.spriteName}
                    windDirection={windDirection}
                    windSpeed={windSpeed}
                />
            );
        }

        return (
            <SpriteAtlasBillboard
                key={`${blockId}:${surface}:${placement.spriteName}:${positionKey}`}
                alphaTest={0.06}
                atlasBasePath={groundDecorationAtlasBasePath}
                height={placement.height}
                opacity={placement.opacity}
                position={placement.position}
                renderOrder={20}
                spriteName={placement.spriteName}
                tint={
                    surface === 'swamp' ? swampGroundDecorationTint : undefined
                }
                windDirection={windDirection}
                windSpeed={windSpeed}
            />
        );
    });
}

export function BlockSurfaceDecorationSprites(
    props: BlockSurfaceDecorationSpritesProps,
) {
    const { renderDetails } = useGameSceneDetails();

    if (!renderDetails) {
        return null;
    }

    if ('placements' in props) {
        return <PrecomputedBlockSurfaceDecorationSprites {...props} />;
    }

    return <ResolvedBlockSurfaceDecorationSprites {...props} />;
}
