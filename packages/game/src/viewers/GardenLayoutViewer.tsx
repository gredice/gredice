'use client';

import {
    defaultGameBackgroundPaletteKey,
    type GameBackgroundPaletteKey,
} from '@gredice/js/gameBackground';
import { NuqsAdapter } from '@gredice/ui/nuqs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLayoutEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { ControlledSandboxContext } from '../controlledSandbox';
import type { LayoutFarm, RenderOnlyPlants } from '../GameSceneDetailContext';
import { GameSceneWrapper } from '../GameSceneWrapper';
import {
    defaultGameCameraPosition,
    defaultGameCameraZoom,
} from '../gameCamera';
import {
    type CurrentGarden,
    currentGardenKeys,
} from '../hooks/currentGardenData';
import type { LayoutEditor } from '../hud/LayoutItems';
import {
    createDefaultLocalSandboxGarden,
    localSandboxGardenId,
} from '../localSandboxGarden';
import { PackLayoutRenderBoundary } from '../packLayouts/PackLayoutRenderBoundary';
import { gameSurfaceGradient } from '../scene/gameArtStyle';
import type { GardenStack } from '../types/Stack';
import type { PublicGardenStack } from './PublicGardenViewer';

export type { GardenStack, PublicGardenStack, RenderOnlyPlants };

export type GardenLayoutViewerProps = {
    farm: LayoutFarm & { name: string };
    editor: LayoutEditor;
    stacks: PublicGardenStack[];
    plants?: RenderOnlyPlants;
    bedNumbers: ReadonlyMap<string, string>;
    backgroundPalette?: GameBackgroundPaletteKey;
    onChange: (
        stacks: GardenStack[],
        backgroundPalette: GameBackgroundPaletteKey,
    ) => boolean;
    onUnavailable: () => void;
    disabled?: boolean;
};

const sandboxKey = 'farm-layout';
const gardenKey = currentGardenKeys(
    'summer',
    localSandboxGardenId,
    undefined,
    sandboxKey,
);
const flags = {
    enableGardenAvatarFlag: true,
    enableGardenMeadowFlag: true,
    enableGardenPlantDetailsFlag: true,
    enableGardenSandDetailsFlag: true,
    enableGardenSoilDetailsFlag: true,
    enableGardenStoneDetailsFlag: true,
    enableGardenSwampDetailsFlag: true,
    enableGardenTreeDetailsFlag: true,
};

/** Farm supplies the physical plan. GameScene owns rendering, input and HUD. */
export function GardenLayoutViewer({
    farm,
    editor,
    stacks,
    plants,
    bedNumbers,
    backgroundPalette = defaultGameBackgroundPaletteKey,
    onChange,
    onUnavailable,
    disabled,
}: GardenLayoutViewerProps) {
    const garden = useMemo<CurrentGarden>(
        () => ({
            ...createDefaultLocalSandboxGarden({ name: farm.name }),
            farmId: farm.id,
            backgroundPalette,
            location: { lat: farm.lat, lon: farm.lon },
            stacks: stacks.map(({ x, y, blocks }) => ({
                position: { x, y: 0, z: y },
                blocks,
            })),
        }),
        [stacks, farm, backgroundPalette],
    );
    const [client] = useState(() => {
        const cache = new QueryClient({
            defaultOptions: {
                queries: { retry: false, refetchOnWindowFocus: false },
            },
        });
        // Operation products are irrelevant for read-only crop models.
        cache.setQueryData(['operations'], []);
        cache.setQueryData(gardenKey, garden);
        return cache;
    });
    useLayoutEffect(() => {
        client.setQueryData(gardenKey, garden);
    }, [client, garden]);
    const initialView = useMemo(() => {
        // On narrow screens center the front row and fit its full diagonal
        // (seven tile widths in isometric projection) so the plates stay legible.
        const width = typeof window === 'undefined' ? 1024 : window.innerWidth;
        const height = typeof window === 'undefined' ? 768 : window.innerHeight;
        const narrow = width < 720;
        const cameraZoom = Math.max(
            32,
            Math.min(
                defaultGameCameraZoom,
                narrow ? ((width - 32) * Math.SQRT2) / 7 : width / 7,
                (height - 140) / 6.8,
            ),
        );
        // Keep the near corner of bed 1 above the tray on short screens.
        // A step along either ground axis projects to zoom / √6 pixels down.
        const centerX = narrow ? 1.25 : 0;
        const centerZ = 0.75;
        const front = 2.5 + 1.5 + centerX + centerZ;
        const spaceBelow =
            (height - (narrow ? 140 : 102)) / 2 - (narrow ? 125 : 145);
        const shift = Math.min(
            2,
            Math.max(0, (front - (spaceBelow * Math.sqrt(6)) / cameraZoom) / 2),
        );
        const target = new Vector3(
            centerX - shift,
            gameSurfaceGradient.floorHeight,
            centerZ - shift,
        );
        return {
            cameraTarget: target.toArray(),
            cameraPosition: target
                .clone()
                .add(new Vector3(...defaultGameCameraPosition))
                .toArray(),
            cameraZoom,
        };
    }, []);

    return (
        <PackLayoutRenderBoundary onUnavailable={onUnavailable}>
            <NuqsAdapter>
                <QueryClientProvider client={client}>
                    <ControlledSandboxContext.Provider
                        value={{
                            farm,
                            floorHeight: gameSurfaceGradient.floorHeight,
                            editor,
                            plants,
                            bedNumbers,
                            save: (_key, next) => {
                                if (
                                    disabled ||
                                    !onChange(
                                        next.stacks,
                                        next.backgroundPalette ??
                                            backgroundPalette,
                                    )
                                )
                                    client.setQueryData(gardenKey, garden);
                            },
                        }}
                    >
                        <GameSceneWrapper
                            className="relative h-full w-full"
                            inert={disabled}
                            appBaseUrl="https://vrt.gredice.com"
                            spriteBaseUrl="https://vrt.gredice.com"
                            authenticatedGardenQueriesEnabled={false}
                            localSandboxStorageKey={sandboxKey}
                            coordinateInitialReveal
                            suppressOpeningHud
                            onSceneContextLost={onUnavailable}
                            flags={flags}
                            {...initialView}
                        />
                    </ControlledSandboxContext.Provider>
                </QueryClientProvider>
            </NuqsAdapter>
        </PackLayoutRenderBoundary>
    );
}
