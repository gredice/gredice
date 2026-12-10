import type { GardenResponse } from '@gredice/client';
import {
    defaultGameBackgroundPaletteKey,
    type GameBackgroundPaletteKey,
    isGameBackgroundPaletteKey,
} from '@gredice/js/gameBackground';
import type { GardenPreviewImage } from '../gardenPreview';
import { createGardenPosition, type GardenStack } from '../types/Stack';
import type { MockGardenProfile, WinterMode } from '../useGameState';
import { useGardensKeys } from './useGardens';

export const currentGardenKeys = (
    winterMode: WinterMode,
    gardenId?: number | null,
    mockGardenProfile?: MockGardenProfile,
    localSandboxStorageKey?: string | null,
    mockGardenVariant?: string | null,
) => [
    ...useGardensKeys,
    'current',
    winterMode,
    ...(gardenId != null ? [gardenId] : []),
    ...(localSandboxStorageKey
        ? ['local-sandbox', localSandboxStorageKey]
        : []),
    ...(mockGardenProfile != null ? [mockGardenProfile] : []),
    ...(mockGardenVariant ? [mockGardenVariant] : []),
];

export type CurrentGarden = Omit<
    GardenResponse,
    | 'backgroundPalette'
    | 'farmId'
    | 'latitude'
    | 'longitude'
    | 'stacks'
    | 'createdAt'
    | 'updatedAt'
    | 'previewImage'
    | 'previewImages'
    | 'previewSourceRevision'
> & {
    backgroundPalette: GameBackgroundPaletteKey;
    farmId?: number | null;
    previewImage?: GardenPreviewImage | null;
    previewImages?: GardenResponse['previewImages'];
    previewSourceRevision?: string | null;
    stacks: GardenStack[];
    location: {
        lat: number;
        lon: number;
    };
};

export function toCurrentGarden(garden: GardenResponse): CurrentGarden {
    const stacks: GardenStack[] = [];
    for (const [x, column] of Object.entries(garden.stacks ?? {})) {
        for (const [z, blocks] of Object.entries(column)) {
            stacks.push({
                position: createGardenPosition(Number(x), 0, Number(z)),
                blocks: (blocks ?? []).map((block) => ({
                    id: block.id,
                    name: block.name,
                    rotation: block.rotation ?? 0,
                    variant: block.variant,
                    message: block.message,
                    paidSunflowers: block.paidSunflowers,
                })),
            });
        }
    }

    return {
        id: garden.id,
        name: garden.name,
        isSandbox: garden.isSandbox,
        isPublic: garden.isPublic,
        backgroundPalette: isGameBackgroundPaletteKey(garden.backgroundPalette)
            ? garden.backgroundPalette
            : defaultGameBackgroundPaletteKey,
        homeCamera: garden.homeCamera ?? null,
        farmId: garden.farmId,
        stacks,
        location: {
            lat: garden.latitude,
            lon: garden.longitude,
        },
        previewImage: garden.previewImage,
        previewImages: garden.previewImages,
        previewSourceRevision: garden.previewSourceRevision,
        raisedBeds: garden.raisedBeds,
    };
}
