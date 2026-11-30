import { Accordion } from '@gredice/ui/Accordion';
import { GameGardenIcon } from '@gredice/ui/GameIcons';
import { Add, Down, Warning } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useGardenAccountGroups } from '../../hooks/useGardenAccountGroups';
import { useGardens } from '../../hooks/useGardens';
import { GardenAccountMenuItems } from '../../hud/GardenAccountMenuItems';
import {
    GameCandyButton,
    GameMedallion,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import {
    gameSettingsHintClassName,
    gameSettingsLabelClassName,
    gameSettingsWellButtonClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { useCurrentGardenIdParam } from '../../useUrlState';
import { CreateGardenModal } from './CreateGardenModal';
import { GardenDangerCard } from './GardenDangerCard';
import { GardenHomeCameraCard } from './GardenHomeCameraCard';
import { GardenNameCard } from './GardenNameCard';
import styles from './GardenTab.module.css';
import { GardenVisibilityCard } from './GardenVisibilityCard';
import { RaisedBedAbandonCard } from './RaisedBedAbandonCard';

function NoGardensCard() {
    const [createGardenModalOpen, setCreateGardenModalOpen] = useState(false);
    const { track } = useGameAnalytics();

    return (
        <>
            <GameSettingsCard className="items-center py-6 text-center">
                <span className={gameSettingsLabelClassName}>
                    Trenutno nemaš svoj vrt.
                </span>
                <GameCandyButton
                    onClick={() => {
                        track('game_garden_create_opened', {
                            source: 'empty_state',
                        });
                        setCreateGardenModalOpen(true);
                    }}
                    startDecorator={<Add aria-hidden className="size-4" />}
                >
                    Kreiraj svoj prvi vrt
                </GameCandyButton>
            </GameSettingsCard>
            <CreateGardenModal
                open={createGardenModalOpen}
                onOpenChange={setCreateGardenModalOpen}
            />
        </>
    );
}

function GardensSelector() {
    const { data: gardens } = useGardens();
    const { data: currentGarden } = useCurrentGarden();
    const [createGardenModalOpen, setCreateGardenModalOpen] = useState(false);
    const [selectedGardenId] = useCurrentGardenIdParam();
    const { track } = useGameAnalytics();
    const selectedGarden =
        gardens?.find((g) => g.id === selectedGardenId) ??
        currentGarden ??
        gardens?.find((garden) => !garden.isSandbox);

    return (
        <>
            <div className="flex min-w-0 items-center gap-2">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            className={cx(
                                gameSettingsWellButtonClassName,
                                'flex min-w-0 grow items-center text-left',
                            )}
                            type="button"
                        >
                            <GameGardenIcon
                                aria-hidden
                                className="size-7 shrink-0"
                            />
                            <span className="min-w-0 grow truncate">
                                {selectedGarden?.name ?? 'Odaberi vrt'}
                            </span>
                            <Down aria-hidden />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-80 p-2" align="start">
                        <GardenAccountMenuItems />
                    </DropdownMenuContent>
                </DropdownMenu>
                <GameCandyButton
                    aria-label="Kreiraj novi vrt"
                    className="w-11 shrink-0 px-0"
                    onClick={() => {
                        track('game_garden_create_opened', {
                            source: 'garden_tab',
                        });
                        setCreateGardenModalOpen(true);
                    }}
                    title="Kreiraj novi vrt"
                    tone="cream"
                >
                    <Add aria-hidden className="size-5" />
                </GameCandyButton>
            </div>
            <CreateGardenModal
                open={createGardenModalOpen}
                onOpenChange={setCreateGardenModalOpen}
            />
        </>
    );
}

export function GardenTab() {
    const {
        data: gardens,
        isLoading: gardensLoading,
        isError: gardensError,
    } = useGardens();
    const { data: accountGroups, isLoading: accountGroupsLoading } =
        useGardenAccountGroups();
    const { data: currentGarden } = useCurrentGarden();
    const selectedGarden = gardens?.find(
        (garden) => garden.id === currentGarden?.id,
    );
    const hasAnyGarden =
        (gardens?.length ?? 0) > 0 ||
        (accountGroups?.some((group) => group.gardens.length > 0) ?? false);
    const isLoading = gardensLoading || accountGroupsLoading;

    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameGardenIcon aria-hidden />}>
                Vrt
            </GameSectionHeader>
            <Stack spacing={3}>
                {isLoading && !hasAnyGarden ? (
                    <Skeleton className="h-11 w-full rounded-[0.875rem]" />
                ) : hasAnyGarden || gardensError ? (
                    <>
                        <GardensSelector />
                        {selectedGarden && (
                            <>
                                <GardenNameCard
                                    gardenId={selectedGarden.id}
                                    gardenName={selectedGarden.name}
                                    gardenCreatedAt={selectedGarden.createdAt}
                                />
                                <GardenHomeCameraCard
                                    gardenId={selectedGarden.id}
                                    hasHomeCamera={Boolean(
                                        selectedGarden.homeCamera,
                                    )}
                                />
                                <GardenVisibilityCard
                                    gardenId={selectedGarden.id}
                                    gardenName={selectedGarden.name}
                                    isPublic={selectedGarden.isPublic}
                                />
                                <Accordion
                                    className={cx(
                                        gameToneClassName,
                                        styles.dangerZone,
                                    )}
                                    data-tone="ripe"
                                    unmountOnExit
                                    variant="plain"
                                >
                                    <span className="flex min-w-0 items-center gap-3">
                                        <GameMedallion tone="ripe">
                                            <Warning
                                                className="size-5"
                                                color="#7a1a12"
                                            />
                                        </GameMedallion>
                                        <span className="flex min-w-0 flex-col gap-0.5">
                                            <span
                                                className={
                                                    gameSettingsLabelClassName
                                                }
                                            >
                                                Zona opasnosti
                                            </span>
                                            <span
                                                className={
                                                    gameSettingsHintClassName
                                                }
                                            >
                                                Napuštanje gredice i brisanje
                                                vrta
                                            </span>
                                        </span>
                                    </span>
                                    <Stack spacing={3}>
                                        <RaisedBedAbandonCard
                                            gardenId={selectedGarden.id}
                                        />
                                        <GardenDangerCard
                                            gardenId={selectedGarden.id}
                                            gardenName={selectedGarden.name}
                                        />
                                    </Stack>
                                </Accordion>
                            </>
                        )}
                    </>
                ) : (
                    <NoGardensCard />
                )}
            </Stack>
        </Stack>
    );
}
