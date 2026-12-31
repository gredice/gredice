import { plantFieldStatusLabel } from '@gredice/js/plants';
import { ArchiveIcon } from '@gredice/ui/ArchiveIcon';
import { BackpackIcon } from '@gredice/ui/BackpackIcon';
import {
    GameBellIcon,
    GameBirthdayIcon,
    GameFireworksIcon,
    GamePlantStatusIcon,
    GameRefundIcon,
    GameRaisedBedIcon as RaisedBedIcon,
    recycleArtwork,
    santaHatArtwork,
} from '@gredice/ui/GameIcons';
import { PlantGridIcon } from '@gredice/ui/GridIcons';
import {
    SunflowerPackageVisual,
    sunflowerGiftMascotArtwork,
    sunflowerMascotArtwork,
    sunflowerSadMascotArtwork,
    sunflowerSantaMascotArtwork,
} from '@gredice/ui/SunflowerVisuals';
import { MoveIndicator } from '@packages/game/controls/components/MoveIndicator';
import autumnAcornSrc from '@packages/game/hud/assets/autumn-activity-acorn.webp?url';
import autumnLeafSrc from '@packages/game/hud/assets/autumn-activity-leaf.webp?url';
import rotateArrowSrc from '@packages/game/hud/assets/rotate-arrow.webp?url';
import { RainIcon } from '@packages/game/hud/components/weather/icons/RainIcon';
import { weatherDefinitions } from '@packages/game/hud/components/weather/icons/weatherDefinitions';
import { weatherIcons } from '@packages/game/hud/components/weather/WeatherIcons';
import { ArrowKey } from '@packages/game/hud/controls-tooltip/ArrowKey';
import { MouseIcon } from '@packages/game/hud/controls-tooltip/MouseIcon';
import { PinchGesture } from '@packages/game/hud/controls-tooltip/PinchGesture';
import { ScrollWheelIndicator } from '@packages/game/hud/controls-tooltip/ScrollWheelIndicator';
import { TouchIndicator } from '@packages/game/hud/controls-tooltip/TouchIndicator';
import { WireframeCube } from '@packages/game/hud/controls-tooltip/WireframeCube';
import { DragGripIndicator } from '@packages/game/hud/raisedBed/DragHandle';
import { SuncokretUsageButton } from '@packages/game/hud/SuncokretUsageButton';
import { CompanyGoogle } from '@packages/game/modals/components/CompanyGoogle';
import { SoundSlider } from '@packages/game/modals/components/SoundSlider';
import { overviewNavItems } from '@packages/game/modals/overviewNavigationItems';
import Image from 'next/image';
import type { ReactNode } from 'react';
import backpackSrc from '../../../../../garden/public/assets/hud/inventory-backpack.webp?url';
import outletSrc from '../../../../../garden/public/assets/hud/outlet-seedling-price-tag.webp?url';
import basketSrc from '../../../../../garden/public/assets/hud/shopping-basket.webp?url';
import checklistSrc from '../../../../../garden/public/assets/hud/tutorial-task-list.png?url';
import { publicVisualIcons } from '../../../apps/www/Visuals/publicVisualIcons';
import { gameIconComparisons } from '../../ui/Icons/gameIconComparisons';
import { plantStatusIconExamples } from '../../ui/Icons/plantStatusIconExamples';
import { sunflowerVisualPackages } from '../Rewards/sunflowerEconomyFixtures';
import { gameIconUsage } from './gameIconUsage';

export type GameIconEntry = {
    name: string;
    group: string;
    description: string;
    sources: string[];
    preview: ReactNode;
};

const customGlyphs = [
    {
        name: 'BackpackIcon',
        Icon: BackpackIcon,
        description: 'Legacy outline; game surfaces use GameBackpackIcon.',
    },
    {
        name: 'ArchiveIcon',
        Icon: ArchiveIcon,
        description:
            'Available shared custom glyph; not currently imported by game surfaces.',
    },
].map(({ name, Icon, description }) => ({
    name,
    group: 'Custom monochrome',
    description,
    sources: [`packages/ui/src/${name}/${name}.tsx`],
    preview: <Icon className="size-10" />,
}));

const artwork = [
    {
        name: 'Autumn album leaf',
        src: autumnLeafSrc,
        source: 'packages/game/src/hud/assets/autumn-activity-leaf.webp',
        usage: 'packages/game/src/hud/AutumnActivityMotifIcon.tsx',
        description: 'Uncollected leaf motif in the autumn album.',
    },
    {
        name: 'Autumn album acorn',
        src: autumnAcornSrc,
        source: 'packages/game/src/hud/assets/autumn-activity-acorn.webp',
        usage: 'packages/game/src/hud/AutumnActivityMotifIcon.tsx',
        description: 'Uncollected acorn motif in the autumn album.',
    },
    {
        name: 'Rotate arrow',
        src: rotateArrowSrc,
        source: 'packages/game/src/hud/assets/rotate-arrow.webp',
        usage: 'packages/game/src/hud/components/RotateArrowIcon.tsx',
        description:
            'Right turn for the camera and block placement. The left turn mirrors the artwork.',
    },
    {
        name: 'Shopping basket',
        src: basketSrc,
        source: 'apps/garden/public/assets/hud/shopping-basket.webp',
        usage: 'packages/game/src/hud/ShoppingCartHud.tsx',
        description: 'Styled reference for shopping-cart actions.',
    },
    {
        name: 'Inventory backpack',
        src: backpackSrc,
        source: 'apps/garden/public/assets/hud/inventory-backpack.webp',
        usage: 'packages/game/src/hud/InventoryHud.tsx',
        description:
            'Styled inventory HUD trigger; also used by GameBackpackIcon.',
    },
    {
        name: 'Outlet seedling price tag',
        src: outletSrc,
        source: 'apps/garden/public/assets/hud/outlet-seedling-price-tag.webp',
        usage: 'packages/game/src/hud/OutletHud.tsx',
        description: 'Styled outlet shop entry point.',
    },
    {
        name: 'Tutorial task list',
        src: checklistSrc,
        source: 'apps/garden/public/assets/hud/tutorial-task-list.png',
        usage: 'packages/game/src/hud/TutorialChecklistHud.tsx',
        description: 'Styled tutorial checklist trigger.',
    },
    {
        name: 'Sunflower',
        src: sunflowerMascotArtwork,
        source: 'packages/ui/src/SunflowerVisuals/assets/mascot-3d.webp',
        usage: 'packages/game/src/hud/SunflowersHud.tsx',
        description: 'Currency, rewards and Suncokret assistant identity.',
    },
    {
        name: 'Sad sunflower',
        src: sunflowerSadMascotArtwork,
        source: 'packages/ui/src/SunflowerVisuals/assets/mascot-sad-3d.webp',
        usage: 'packages/ui/src/ErrorFallback/ErrorFallback.tsx',
        description: '404 pages, application errors and empty news states.',
    },
    {
        name: 'Gift sunflower',
        src: sunflowerGiftMascotArtwork,
        source: 'packages/ui/src/SunflowerVisuals/assets/mascot-gift-3d.webp',
        usage: 'apps/www/app/preporuke/page.tsx',
        description: 'Referral rewards and sharing sunflower gifts.',
    },
    {
        name: 'Santa sunflower',
        src: sunflowerSantaMascotArtwork,
        source: 'packages/ui/src/SunflowerVisuals/assets/mascot-santa-3d.webp',
        usage: 'packages/game/src/modals/advent/WinterAdventScene.tsx',
        description: 'Advent calendar scene, welcome and reward screens.',
    },
    {
        name: 'GameSantaHatIcon',
        src: santaHatArtwork,
        source: 'packages/ui/src/GameIcons/assets/santa-hat.webp',
        usage: 'packages/game/src/hud/AdventHud.tsx',
        description: 'Seasonal Advent HUD and calendar artwork.',
    },
    {
        name: 'Recycle',
        src: recycleArtwork,
        source: 'packages/ui/src/GameIcons/assets/recycle.webp',
        usage: 'packages/game/src/controls/PickableGroup.tsx',
        description: 'Pickable waste and sunflower reward history.',
    },
].map(({ name, src, source, usage, description }) => ({
    name,
    group: 'Styled artwork',
    description,
    sources: [source, usage],
    // Storybook mocks next/image; these sources are all served locally.
    preview: (
        <Image
            src={src}
            alt=""
            width={80}
            height={80}
            className="size-20 object-contain"
        />
    ),
}));

export const gameIconCatalog: GameIconEntry[] = [
    ...artwork,
    ...[GameBirthdayIcon, GameRefundIcon].map((Icon, index) => ({
        name: index === 0 ? 'GameBirthdayIcon' : 'GameRefundIcon',
        group: 'Sunflower activity',
        description:
            index === 0
                ? 'Birthday reward cake.'
                : 'Returned funds; mint return arrow.',
        sources: ['packages/game/src/shared-ui/sunflowers/SunflowersList.tsx'],
        preview: <Icon className="size-12" aria-hidden />,
    })),
    {
        name: 'GameBellIcon',
        group: 'Advent calendar',
        description: 'Reminders; a plain bell that works all year.',
        sources: [
            'packages/ui/src/GameIcons/GameBellIcon.tsx',
            'packages/game/src/modals/advent/AdventCalendarFlow.tsx',
        ],
        preview: <GameBellIcon className="size-12" aria-hidden />,
    },
    {
        name: 'GameFireworksIcon',
        group: 'New Year',
        description:
            'Toy rocket on the New Year fireworks HUD button and in their start dialog.',
        sources: [
            'packages/ui/src/GameIcons/GameFireworksIcon.tsx',
            'packages/game/src/newYear/hud/NewYearHud.tsx',
            'packages/game/src/newYear/hud/NewYearStartDialog.tsx',
        ],
        preview: <GameFireworksIcon className="size-12" aria-hidden />,
    },
    ...sunflowerVisualPackages.map((pkg) => ({
        name: `Sunflower package · ${pkg.name}`,
        group: 'Sunflower packages',
        description:
            'Shared package illustration in game, transaction history and public website.',
        sources: [
            'packages/ui/src/SunflowerVisuals/SunflowerPackageVisual.tsx',
            'packages/game/src/shared-ui/sunflowers/SunflowerPackageCard.tsx',
            'apps/www/app/suncokreti/page.tsx',
        ],
        preview: (
            <SunflowerPackageVisual
                packageCode={pkg.code}
                className="size-20"
                aria-hidden
            />
        ),
    })),
    ...publicVisualIcons.map(({ name, Icon, usage, path }) => ({
        name,
        group: 'Public-site artwork',
        description: usage,
        sources: [`packages/ui/src/GameIcons/${name}.tsx`, path],
        preview: <Icon aria-hidden className="size-12" />,
    })),
    ...overviewNavItems.map((item) => ({
        name: `Settings · ${item.label}`,
        group: 'Settings navigation',
        description:
            'Shared game artwork in the mobile selector, desktop navigation and section heading.',
        sources: [
            'packages/game/src/modals/overviewNavigationItems.tsx',
            'packages/game/src/modals/OverviewNavigation.tsx',
        ],
        preview: <div className="[&>svg]:size-12">{item.icon}</div>,
    })),
    ...gameIconComparisons.map(
        ({ componentName, after: Icon, usage, legacyName, sources }) => ({
            name: componentName,
            group: 'Styled game illustrations',
            description: `${usage}. Replaces ${legacyName} in the game; before/after sizes are in packages/ui/Icons/GameIcons.`,
            sources,
            preview: <Icon className="size-12" />,
        }),
    ),
    ...gameIconUsage.map(({ name, Icon, lucideName, sources }) => {
        return {
            name,
            group: lucideName ? 'Lucide monochrome' : 'Brand marks',
            description: lucideName
                ? `Lucide: ${lucideName}. Export: @gredice/ui/icons/${name}.`
                : 'Facebook sign-in and connected account.',
            sources: ['packages/ui/src/icons/index.ts', ...sources],
            preview: <Icon className="size-10" />,
        };
    }),
    ...customGlyphs,
    ...plantStatusIconExamples.map(({ status, idea }) => ({
        name: `Plant status · ${plantFieldStatusLabel(status).shortLabel} · ${status}`,
        group: 'Plant statuses',
        description: idea,
        sources: [
            'packages/ui/src/GameIcons/GamePlantStatusIcon.tsx',
            'packages/game/src/hud/raisedBed/RaisedBedFieldLifecycleTab.tsx',
            'packages/game/src/hud/raisedBed/RaisedBedFieldStatusChange.tsx',
        ],
        preview: <GamePlantStatusIcon status={status} className="size-16" />,
    })),
    ...[null, 'A12'].map((physicalId) => ({
        name: physicalId
            ? 'GameRaisedBedIcon · identifier'
            : 'GameRaisedBedIcon',
        group: 'Styled game illustrations',
        description: 'Styled bed with the shared physical-identifier layout.',
        sources: [
            'packages/ui/src/RaisedBedIcon/RaisedBedIcon.tsx',
            'packages/game/src/hud/RaisedBedFieldHud.tsx',
        ],
        preview: (
            <RaisedBedIcon
                physicalId={physicalId}
                className={physicalId ? undefined : 'size-10'}
            />
        ),
    })),
    ...[1, 4, 9, 16, 25, 36].map((totalPlants) => ({
        name: `PlantGridIcon · ${totalPlants}`,
        group: 'Styled game illustrations',
        description: `Exact plant density: ${totalPlants} planting spots.`,
        sources: [
            'packages/ui/src/GridIcons/PlantGridIcon.tsx',
            'packages/game/src/hud/raisedBed/AdvancedSowingPickerPreview.tsx',
        ],
        preview: (
            <PlantGridIcon totalPlants={totalPlants} className="size-10" />
        ),
    })),
    {
        name: 'CompanyGoogle',
        group: 'Brand marks',
        description: 'Google sign-in.',
        sources: ['packages/game/src/modals/components/CompanyGoogle.tsx'],
        preview: <CompanyGoogle className="size-10" />,
    },
    {
        name: 'MouseIcon',
        group: 'Custom monochrome',
        description: 'Desktop camera controls.',
        sources: ['packages/game/src/hud/controls-tooltip/MouseIcon.tsx'],
        preview: <MouseIcon />,
    },
    ...(
        [
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
        ] satisfies Parameters<typeof ArrowKey>[0]['keyName'][]
    ).map((keyName) => ({
        name: `ArrowKey · ${keyName}`,
        group: 'Custom monochrome',
        description: 'Keyboard movement hint.',
        sources: ['packages/game/src/hud/controls-tooltip/ArrowKey.tsx'],
        preview: <ArrowKey keyName={keyName} activeKey={keyName} />,
    })),
    {
        name: 'ScrollWheelIndicator',
        group: 'Custom monochrome',
        description: 'Scroll-to-zoom arrow and mouse.',
        sources: [
            'packages/game/src/hud/controls-tooltip/ScrollWheelIndicator.tsx',
        ],
        preview: <ScrollWheelIndicator isZoomingIn progress={0.75} />,
    },
    {
        name: 'PinchGesture',
        group: 'Custom monochrome',
        description: 'Touch zoom hint.',
        sources: ['packages/game/src/hud/controls-tooltip/PinchGesture.tsx'],
        preview: <PinchGesture spread={0.75} />,
    },
    {
        name: 'TouchIndicator',
        group: 'Custom monochrome',
        description: 'Touch movement hint.',
        sources: ['packages/game/src/hud/controls-tooltip/TouchIndicator.tsx'],
        preview: <TouchIndicator touchX={0} />,
    },
    {
        name: 'WireframeCube',
        group: 'Custom monochrome',
        description: 'Camera-control visualization.',
        sources: ['packages/game/src/hud/controls-tooltip/WireframeCube.tsx'],
        preview: <WireframeCube size={64} />,
    },
    {
        name: 'DragGripIndicator',
        group: 'Custom monochrome',
        description: 'Six-dot grip on draggable planting cells.',
        sources: ['packages/game/src/hud/raisedBed/DragHandle.tsx'],
        preview: (
            <div className="relative size-10">
                <DragGripIndicator />
            </div>
        ),
    },
    {
        name: 'MoveIndicator',
        group: 'Custom indicators',
        description: 'Directional movement arrows in the game.',
        sources: ['packages/game/src/controls/components/MoveIndicator.tsx'],
        preview: (
            <div inert>
                <MoveIndicator />
            </div>
        ),
    },
    {
        name: 'Suncokret usage rings',
        group: 'Custom indicators',
        description: 'Daily and weekly remaining usage, shown at 75% and 40%.',
        sources: ['packages/game/src/hud/SuncokretUsageButton.tsx'],
        preview: (
            <SuncokretUsageButton
                day={{ usedPercent: 25, remainingPercent: 75 }}
                week={{ usedPercent: 60, remainingPercent: 40 }}
            />
        ),
    },
    ...[0, 25, 50, 100].map((value) => ({
        name: `SoundSlider speaker · ${value}%`,
        group: 'Custom monochrome',
        description:
            'Custom inline speaker glyph shown in its owning control, including mute and volume waves.',
        sources: ['packages/game/src/modals/components/SoundSlider.tsx'],
        preview: (
            <div inert className="w-full">
                <SoundSlider
                    label="Sound"
                    value={value}
                    muted={value === 0}
                    pressed={value === 0}
                    onChange={() => {}}
                    onMuteToggle={() => {}}
                />
            </div>
        ),
    })),
    ...[0, 50, 100].map((chance) => ({
        name: `RainIcon · ${chance}%`,
        group: 'Weather',
        description: 'Precipitation indicator with adjustable fill.',
        sources: [
            'packages/game/src/hud/components/weather/icons/RainIcon.tsx',
        ],
        preview: <RainIcon chance={chance} />,
    })),
    ...Object.entries(weatherDefinitions).flatMap(([code, definition]) =>
        Object.entries(weatherIcons[Number(code)]).map(([period, Icon]) => ({
            name: `${definition.name} · ${period}`,
            group: 'Weather',
            description: `${definition.label}. Condition ${code}, ${period}; composed 3D artwork.`,
            sources: [
                'packages/game/src/hud/components/weather/WeatherIcons.tsx',
                'packages/game/src/hud/components/weather/icons/weatherDefinitions.ts',
                'packages/game/src/hud/components/weather/icons/weatherComposition.ts',
                'packages/game/src/hud/WeatherHud.tsx',
            ],
            preview: <Icon className="size-16" />,
        })),
    ),
    ...[
        {
            name: 'Achievement trophy',
            glyph: '🏆',
            source: 'packages/game/src/shared-ui/achievements/AchievementsOverview.tsx',
        },
        {
            name: 'Locked achievement',
            glyph: '?',
            source: 'packages/game/src/shared-ui/achievements/AchievementsOverview.tsx',
        },
        {
            name: 'Gift fallback',
            glyph: '🎁',
            source: 'packages/game/src/modals/advent/AdventAwardScreen.tsx',
        },
        {
            name: 'Opened Advent reward',
            glyph: '✅',
            source: 'packages/game/src/modals/advent/AdventAlreadyOpenedScreen.tsx',
        },
        {
            name: 'Missed Advent reward',
            glyph: '😢',
            source: 'packages/game/src/modals/advent/AdventMissedDayScreen.tsx',
        },
    ].map(({ name, glyph, source }) => ({
        name,
        group: 'Text and emoji',
        description:
            'Existing symbol; appearance depends on the platform font.',
        sources: [source],
        preview: <span className="text-4xl">{glyph}</span>,
    })),
];
