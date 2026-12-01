'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import { canRotatePlacedBlock } from '../controls/blockRotation';
import { usePendingHudPlacementPreview } from '../controls/usePendingHudPlacementPreview';
import {
    BlockPlacementRejectedError,
    type BlockPlaceVariables,
    useBlockPlace,
} from '../hooks/useBlockPlace';
import { useBlockRotate } from '../hooks/useBlockRotate';
import {
    type GardenBlockMutationTarget,
    useCurrentGardenQuery,
} from '../hooks/useCurrentGarden';
import { GameNotice } from '../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState, useGameStateStore } from '../useGameState';
import { RotateArrowIcon } from './components/RotateArrowIcon';
import {
    getHudEntityPriceText,
    useHudEntityPlacementState,
} from './hudEntityPlacementState';
import {
    getPendingHudPlacementSavedRotation,
    hasCompetingHudPlacement,
    usePendingHudPlacementStore,
} from './pendingHudPlacement';
import { pendingHudPlacementCopy } from './pendingHudPlacementCopy';

const cardEntranceClassName =
    'animate-in fade-in-0 duration-200 ease-out motion-safe:slide-in-from-bottom-3';

type PlacementConfirmation = {
    id: number;
    purchase: BlockPlaceVariables & { target: GardenBlockMutationTarget };
    rotation: number;
};

type PlacementNotice = {
    key: string;
    message: string;
    retry?: () => Promise<void>;
};

/**
 * The bars of tap-then-confirm placement on phones ("Dodirni pa potvrdi"),
 * in place of the item dock while a tapped item waits in the garden:
 *
 * - a hint card: "Povuci <item> ili dodirni mjesto", or why it cannot go
 *   where it stands;
 * - a confirm card: Odustani, turn left, turn right and "Postavi · <price>".
 *
 * "Postavi" buys and places the item with the one purchase request a drag
 * sends, then saves the chosen turn with the rotate call (the purchase does
 * not take a rotation). It is disabled where the garden shows the spot as
 * blocked. Odustani and Escape drop the item without buying anything.
 *
 * Keep it mounted with the tray so it can report the result after the
 * confirmation bar closes.
 */
export function PendingPlacementHud() {
    const pendingStore = usePendingHudPlacementStore();
    const gameStore = useGameStateStore();
    const { availability, canConfirm, isSpotBlocked, placement } =
        usePendingHudPlacementPreview();
    const entityPlacement = useHudEntityPlacementState(
        placement?.blockName ?? '',
    );
    const {
        gardenQueryKey,
        localSandboxStorageKey,
        query: { data: garden },
    } = useCurrentGardenQuery();
    const view = useGameState((state) => state.view);
    const { mutateAsync: placeBlock } = useBlockPlace();
    const { mutateAsync: rotateBlock } = useBlockRotate();
    const [rejectedPlacementId, setRejectedPlacementId] = useState<number>();
    const [notices, setNotices] = useState<PlacementNotice[]>([]);
    const active = placement !== null;
    const gardenId = garden?.id;
    const gardenIdRef = useRef(gardenId);

    const cancel = useCallback(
        () => pendingStore.getState().cancel(),
        [pendingStore],
    );

    useEffect(() => {
        if (!active || placement.confirming) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) {
                return;
            }

            event.preventDefault();
            cancel();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [active, cancel, placement?.confirming]);

    useLayoutEffect(
        () =>
            gameStore.subscribe((state) => {
                if (hasCompetingHudPlacement(state)) {
                    pendingStore.getState().take();
                }
            }),
        [gameStore, pendingStore],
    );

    // The item waits in one garden's overview; a closeup or another garden
    // drops it, and so does a HUD that goes away.
    useEffect(() => {
        if (view === 'closeup') {
            cancel();
        }
    }, [cancel, view]);
    useLayoutEffect(() => {
        if (gardenIdRef.current !== gardenId) {
            gardenIdRef.current = gardenId;
            cancel();
        }
    }, [cancel, gardenId]);
    useEffect(() => cancel, [cancel]);

    function showNotice(notice: PlacementNotice) {
        setNotices((current) => [
            ...current.filter((item) => item.key !== notice.key),
            notice,
        ]);
    }

    function dismissNotice(key: string) {
        setNotices((current) => current.filter((notice) => notice.key !== key));
    }

    async function purchasePlacement(confirmation: PlacementConfirmation) {
        const { id, purchase, rotation } = confirmation;
        const purchaseKey = `purchase:${id.toString()}`;
        let placed: Awaited<ReturnType<typeof placeBlock>>;
        try {
            placed = await placeBlock(purchase);
        } catch (error) {
            const pending = pendingStore.getState();
            const stillSelected = pending.placement?.id === id;
            if (
                error instanceof BlockPlacementRejectedError ||
                !purchase.purchaseSent
            ) {
                if (stillSelected) {
                    setRejectedPlacementId(id);
                    pending.setConfirming(false);
                } else {
                    showNotice({
                        key: purchaseKey,
                        message: pendingHudPlacementCopy.purchaseFailed,
                    });
                }
                return;
            }

            if (stillSelected) {
                pending.take();
            }
            showNotice({
                key: purchaseKey,
                message: pendingHudPlacementCopy.purchaseUnconfirmed,
                retry: () => purchasePlacement(confirmation),
            });
            return;
        }

        dismissNotice(purchaseKey);
        const pending = pendingStore.getState();
        if (pending.placement?.id === id) {
            pending.take();
        }
        if (rotation !== 0) {
            const rotate = () =>
                rotateBlock({
                    blockId: placed.id,
                    rotation,
                    target: purchase.target,
                });
            try {
                await rotate();
            } catch {
                const key = `rotation:${id.toString()}`;
                showNotice({
                    key,
                    message: pendingHudPlacementCopy.rotationFailed,
                    retry: async () => {
                        await rotate();
                        dismissNotice(key);
                    },
                });
            }
        }
    }

    const noticeStack = notices.length > 0 && (
        <div className="pointer-events-auto absolute bottom-full left-1/2 z-50 mb-2 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 flex-col gap-2">
            {notices.map((notice) => (
                <PlacementResultNotice
                    key={notice.key}
                    notice={notice}
                    onDismiss={() => dismissNotice(notice.key)}
                />
            ))}
        </div>
    );

    if (!placement || !entityPlacement) {
        return <>{noticeStack}</>;
    }

    const { block } = entityPlacement;
    const label = block.information.label;
    const rotatable = canRotatePlacedBlock(placement.blockName);
    const showBlocked =
        !placement.confirming && (isSpotBlocked || !availability?.canPlace);
    const hint = !availability?.canPlace
        ? (availability?.insufficientSunflowersMessage ??
          availability?.availabilityMessage ??
          pendingHudPlacementCopy.blocked)
        : isSpotBlocked
          ? pendingHudPlacementCopy.blocked
          : pendingHudPlacementCopy.hint(label);
    const priceText = getHudEntityPriceText(
        entityPlacement.availability,
        Boolean(garden?.isSandbox),
    );

    const confirm = () => {
        if (
            !canConfirm ||
            !garden ||
            hasCompetingHudPlacement(gameStore.getState())
        ) {
            return;
        }

        const pending = pendingStore.getState();
        const current = pending.placement;
        if (!current || current.id !== placement.id || current.confirming) {
            return;
        }

        const target = { garden, gardenQueryKey, localSandboxStorageKey };
        const rotation = rotatable
            ? getPendingHudPlacementSavedRotation(current.rotation)
            : 0;
        setRejectedPlacementId(undefined);
        pending.setConfirming(true);
        void purchasePlacement({
            id: current.id,
            purchase: {
                blockName: current.blockName,
                position: { x: current.cell.x, y: current.cell.z },
                target,
                variant: current.variant,
            },
            rotation,
        });
    };

    return (
        <>
            {noticeStack}
            <div
                className="pointer-events-auto mx-3 mb-3 flex min-w-0 flex-1 flex-col gap-2 md:mx-auto md:mb-4 md:w-[26rem] md:flex-none xl:mb-5"
                data-items-hud-surface="true"
                data-pending-placement-hud
            >
                <p
                    aria-atomic="true"
                    aria-live="polite"
                    className={cx(
                        gameCardClassName,
                        cardEntranceClassName,
                        'flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm font-bold leading-5',
                    )}
                    data-pending-placement-hint={
                        showBlocked ? 'blocked' : 'ready'
                    }
                >
                    <GameMedallion
                        size="sm"
                        tone={showBlocked ? 'ripe' : 'carrot'}
                    >
                        <BlockImage
                            alt=""
                            blockName={placement.blockName}
                            draggable={false}
                            height={32}
                            width={32}
                        />
                    </GameMedallion>
                    <span className="min-w-0 flex-1">
                        {placement.confirming
                            ? pendingHudPlacementCopy.confirming
                            : hint}
                    </span>
                </p>
                {rejectedPlacementId === placement.id && (
                    <GameNotice role="alert" tone="ripe">
                        {pendingHudPlacementCopy.purchaseFailed}
                    </GameNotice>
                )}
                <fieldset
                    aria-label={pendingHudPlacementCopy.region}
                    disabled={placement.confirming}
                    className={cx(
                        gameCardClassName,
                        cardEntranceClassName,
                        'm-0 flex min-w-0 items-center gap-2 p-2',
                    )}
                >
                    <GameMedallionButton
                        data-pending-placement-action="cancel"
                        icon={
                            <Image
                                alt=""
                                draggable={false}
                                height={40}
                                src={blockOptionsArtSrc.cancel}
                                unoptimized
                                width={40}
                            />
                        }
                        label={pendingHudPlacementCopy.cancel}
                        onClick={cancel}
                    />
                    <GameMedallionButton
                        data-pending-placement-action="rotate-left"
                        disabled={!rotatable}
                        icon={<RotateArrowIcon direction="left" />}
                        label={pendingHudPlacementCopy.rotateLeft}
                        onClick={() => pendingStore.getState().rotate('left')}
                        tone="water"
                    />
                    <GameMedallionButton
                        data-pending-placement-action="rotate-right"
                        disabled={!rotatable}
                        icon={<RotateArrowIcon direction="right" />}
                        label={pendingHudPlacementCopy.rotateRight}
                        onClick={() => pendingStore.getState().rotate('right')}
                        tone="water"
                    />
                    <GameCandyButton
                        className="min-w-0 flex-1"
                        data-pending-placement-action="confirm"
                        data-pending-placement-rotation={getPendingHudPlacementSavedRotation(
                            placement.rotation,
                        )}
                        disabled={!canConfirm}
                        endDecorator={
                            <span
                                className={cx(
                                    gameChipClassName,
                                    'inline-flex items-center gap-0.5 px-1.5 py-px text-xs leading-4',
                                )}
                            >
                                <SunflowerText>{priceText}</SunflowerText>
                            </span>
                        }
                        onClick={confirm}
                        tone="grass"
                    >
                        <span>{pendingHudPlacementCopy.confirm}</span>
                        <span aria-hidden="true">·</span>
                    </GameCandyButton>
                </fieldset>
            </div>
        </>
    );
}

function PlacementResultNotice({
    notice,
    onDismiss,
}: {
    notice: PlacementNotice;
    onDismiss: () => void;
}) {
    const [pending, setPending] = useState(false);

    async function tryAgain() {
        setPending(true);
        try {
            await notice.retry?.();
        } catch {
            // Keep the failure visible so the player can retry again.
        } finally {
            setPending(false);
        }
    }

    return (
        <GameNotice
            action={
                <div className="flex flex-wrap gap-1">
                    {notice.retry && (
                        <GameCandyButton
                            disabled={pending}
                            onClick={tryAgain}
                            tone="water"
                        >
                            {pendingHudPlacementCopy.retry}
                        </GameCandyButton>
                    )}
                    <GameCandyButton
                        disabled={pending}
                        onClick={onDismiss}
                        tone="cream"
                    >
                        {pendingHudPlacementCopy.dismiss}
                    </GameCandyButton>
                </div>
            }
            role="alert"
            tone="ripe"
        >
            {notice.message}
        </GameNotice>
    );
}
