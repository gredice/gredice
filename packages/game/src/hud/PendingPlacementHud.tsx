'use client';

import { createEntityAppearanceVariantForPlacement } from '@gredice/js/entityAppearanceVariants';
import { BlockImage } from '@gredice/ui/BlockImage';
import { GameInformationIcon } from '@gredice/ui/GameIcons';
import { Link } from '@gredice/ui/Link';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import {
    type ReactNode,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import { useControlledSandbox } from '../controlledSandbox';
import { canRotatePlacedBlock } from '../controls/blockRotation';
import { usePendingHudPlacementPreview } from '../controls/usePendingHudPlacementPreview';
import {
    BlockPlacementRejectedError,
    BlockPlacementUnconfirmedError,
    type BlockPlaceVariables,
    useBlockPlace,
} from '../hooks/useBlockPlace';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import {
    type GardenBlockMutationTarget,
    useCurrentGardenQuery,
} from '../hooks/useCurrentGarden';
import { KnownPages } from '../knownPages';
import {
    GameBump,
    GamePresence,
    gameFadeInClassName,
    gameMotionIndex,
    gamePopClassName,
    gameRiseInClassName,
    gameRiseOutClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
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
    getPendingHudPurchaseScope,
    hasCompetingHudPlacement,
    type PendingHudPurchaseCommand,
    usePendingHudPlacement,
    usePendingHudPlacementStore,
} from './pendingHudPlacement';
import { pendingHudPlacementCopy } from './pendingHudPlacementCopy';

// Give the departing sheet three stagger steps to slide away before
// revealing the controls, then pop their artwork in after each bar.
function placementMotionIndex(index: number) {
    return gameMotionIndex(3 + index);
}

/**
 * The frame of the bars. When tap placement ends (Postavi, Odustani,
 * Escape) the bars keep what they showed, sink and fade where they stood,
 * inert and out of the layout, over the tray that is back and working at
 * once. `data-pending-placement-hud="leaving"` tells the tray to pop its
 * sockets in as the bars leave (`ItemsHud.module.css`).
 */
function PendingPlacementBarsFrame({ bars }: { bars: ReactNode }) {
    const visible = bars !== null;
    // The bars as last shown, for their exit; a new render replaces them.
    const [shownBars, setShownBars] = useState(bars);
    if (visible && shownBars !== bars) {
        setShownBars(bars);
    }
    const { exiting, present } = useGamePresence(visible);
    if (!present) {
        return null;
    }

    return (
        <div
            aria-hidden={exiting ? true : undefined}
            className={cx(
                'pointer-events-auto mb-3 flex min-w-0 max-w-[26rem] flex-col gap-2 [--motion-stagger:var(--motion-stagger-step,45ms)] md:mb-4 md:w-[26rem] xl:mb-5',
                exiting
                    ? cx(
                          gameRiseOutClassName,
                          'absolute inset-x-3 bottom-0 mx-auto',
                      )
                    : 'mx-3 flex-1 md:mx-auto md:flex-none',
            )}
            data-items-hud-surface="true"
            data-pending-placement-hud={exiting ? 'leaving' : 'true'}
            inert={exiting ? true : undefined}
        >
            {exiting ? shownBars : bars}
        </div>
    );
}

/**
 * The bars of tap-then-confirm placement on phones ("Dodirni pa potvrdi"),
 * in place of the item dock while a tapped item waits in the garden:
 *
 * - a hint card: "Povuci <item> ili dodirni mjesto", or why it cannot go
 *   where it stands. Its info medallion opens the item's details above it,
 *   since the tap that started placing skipped the details card;
 * - a confirm card: Odustani, turn left, turn right and "Postavi · <price>".
 *
 * "Postavi" buys and places the item at the chosen rotation. An uncertain
 * purchase stays recoverable after the preview or tray goes away. When the
 * spot turns blocked, the item's medallion shakes once.
 */
export function PendingPlacementHud() {
    const layout = useControlledSandbox();
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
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
    const { data: account } = useCurrentAccount();
    const accountId = account?.id;
    const gardenId = garden?.id;
    const scope = useMemo(
        () =>
            getPendingHudPurchaseScope(
                gardenId,
                accountId,
                localSandboxStorageKey,
            ),
        [gardenId, accountId, localSandboxStorageKey],
    );
    const pendingPurchase = usePendingHudPlacement((state) =>
        scope ? state.purchases[scope.key] : undefined,
    );
    useEffect(() => {
        if (scope) {
            pendingStore.getState().restorePurchase(scope);
        }
    }, [pendingStore, scope]);
    const [rejectedPlacementId, setRejectedPlacementId] = useState<number>();
    const [showDetachedRejection, setShowDetachedRejection] = useState(false);
    // Details belong to one waiting item, so a new item starts without them.
    const [detailsPlacementId, setDetailsPlacementId] = useState<number>();
    const detailsId = useId();
    const active = placement !== null;
    const detailsOpen = active && detailsPlacementId === placement.id;
    const [rotations, setRotations] = useState({ left: 0, right: 0 });
    // Each time the spot turns blocked (not while it stays blocked), the
    // item's medallion shakes once.
    const blocked =
        active &&
        !placement.confirming &&
        (isSpotBlocked || !availability?.canPlace);
    const [wasBlocked, setWasBlocked] = useState(blocked);
    const [blockedCount, setBlockedCount] = useState(0);
    if (wasBlocked !== blocked) {
        setWasBlocked(blocked);
        if (blocked) {
            setBlockedCount((count) => count + 1);
        }
    }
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
            // Escape closes the details first, then drops the item.
            if (detailsOpen) {
                setDetailsPlacementId(undefined);
                return;
            }
            cancel();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [active, cancel, detailsOpen, placement?.confirming]);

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

    async function purchasePlacement(
        purchaseScope: NonNullable<typeof scope>,
        command: PendingHudPurchaseCommand,
        target: GardenBlockMutationTarget,
        previewId?: number,
    ) {
        const replay = previewId === undefined;
        const pending = pendingStore.getState();
        pending.prunePurchases();
        const current = pending.restorePurchase(purchaseScope);
        if (
            replay
                ? current?.command.operationId !== command.operationId ||
                  current.status === 'sending'
                : Boolean(current)
        ) {
            return;
        }
        pending.savePurchase(purchaseScope, { command, status: 'sending' });
        const variables: BlockPlaceVariables = {
            ...command,
            target,
            replay,
        };
        try {
            await placeBlock(variables);
        } catch (error) {
            const latest = pendingStore.getState();
            if (
                latest.purchases[purchaseScope.key]?.command.operationId !==
                command.operationId
            ) {
                return;
            }
            const stillSelected =
                previewId !== undefined && latest.placement?.id === previewId;
            if (error instanceof BlockPlacementRejectedError) {
                latest.savePurchase(purchaseScope, undefined);
                if (stillSelected) {
                    setRejectedPlacementId(previewId);
                    latest.setConfirming(false);
                } else {
                    setShowDetachedRejection(true);
                }
                return;
            }

            latest.savePurchase(purchaseScope, {
                command,
                status:
                    error instanceof BlockPlacementUnconfirmedError &&
                    error.status === 401
                        ? 'sign-in'
                        : 'unconfirmed',
            });
            if (stillSelected) {
                latest.take();
            }
            return;
        }

        const latest = pendingStore.getState();
        if (
            latest.purchases[purchaseScope.key]?.command.operationId !==
            command.operationId
        ) {
            return;
        }
        latest.savePurchase(purchaseScope, undefined);
        if (previewId !== undefined && latest.placement?.id === previewId) {
            latest.take();
        }
    }

    const target = garden && { garden, gardenQueryKey, localSandboxStorageKey };
    const recoveryVisible = pendingPurchase && !placement?.confirming;
    const noticeStack = (recoveryVisible || showDetachedRejection) && (
        <div className="pointer-events-auto absolute bottom-full left-1/2 z-50 mb-2 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 flex-col gap-2">
            {recoveryVisible && scope && target && (
                <GameNotice
                    action={
                        <GameCandyButton
                            disabled={pendingPurchase.status === 'sending'}
                            onClick={() =>
                                void purchasePlacement(
                                    scope,
                                    pendingPurchase.command,
                                    target,
                                )
                            }
                            tone="water"
                        >
                            {pendingHudPlacementCopy.retry}
                        </GameCandyButton>
                    }
                    role={
                        pendingPurchase.status === 'sending'
                            ? 'status'
                            : 'alert'
                    }
                    tone="ripe"
                >
                    {pendingPurchase.status === 'sending'
                        ? pendingHudPlacementCopy.confirming
                        : pendingPurchase.status === 'sign-in'
                          ? pendingHudPlacementCopy.purchaseSignIn
                          : pendingHudPlacementCopy.purchaseUnconfirmed}
                </GameNotice>
            )}
            {showDetachedRejection && (
                <GameNotice
                    action={
                        <GameCandyButton
                            onClick={() => setShowDetachedRejection(false)}
                            tone="cream"
                        >
                            {pendingHudPlacementCopy.dismiss}
                        </GameCandyButton>
                    }
                    role="alert"
                    tone="ripe"
                >
                    {pendingHudPlacementCopy.purchaseFailed}
                </GameNotice>
            )}
        </div>
    );

    if (!placement || !entityPlacement) {
        return (
            <>
                {noticeStack}
                <PendingPlacementBarsFrame bars={null} />
            </>
        );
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

    const canSubmit = canConfirm && Boolean(scope) && !pendingPurchase;
    const confirm = () => {
        if (
            !canSubmit ||
            !scope ||
            !target ||
            hasCompetingHudPlacement(gameStore.getState())
        ) {
            return;
        }

        const pending = pendingStore.getState();
        const current = pending.placement;
        if (
            !current ||
            current.id !== placement.id ||
            current.confirming ||
            pending.restorePurchase(scope)
        ) {
            return;
        }

        const position = { x: current.cell.x, y: current.cell.z };
        const targetStack = target.garden.stacks.find(
            (stack) =>
                stack.position.x === position.x &&
                stack.position.z === position.y,
        );
        const command = {
            blockName: current.blockName,
            expectedExistingBlocks:
                targetStack?.blocks.map((block) => block.id) ?? [],
            operationId: globalThis.crypto.randomUUID(),
            position,
            rotation: rotatable
                ? getPendingHudPlacementSavedRotation(current.rotation)
                : undefined,
            variant:
                current.variant ??
                createEntityAppearanceVariantForPlacement(
                    current.blockName,
                    Math.random,
                ),
        };
        setRejectedPlacementId(undefined);
        pending.setConfirming(true);
        void purchasePlacement(scope, command, target, current.id);
    };

    const bars = (
        <>
            <GamePresence motion="rise" visible={detailsOpen}>
                <section
                    aria-label={label}
                    className={cx(
                        gameCardClassName,
                        'flex min-w-0 items-start gap-3 p-3',
                    )}
                    data-pending-placement-details
                    id={detailsId}
                >
                    <BlockImage
                        alt=""
                        blockName={placement.blockName}
                        className="size-16 shrink-0 rounded-lg border"
                        draggable={false}
                        height={64}
                        width={64}
                    />
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-sm leading-5">
                        <p className="m-0 font-bold">{label}</p>
                        <p className="m-0">
                            {block.information.shortDescription}
                        </p>
                        <Link
                            className="inline-flex min-h-11 items-center gap-1.5 font-bold text-primary underline-offset-2 hover:underline"
                            href={KnownPages.GrediceBlock(label)}
                            target="_blank"
                        >
                            <GameInformationIcon
                                aria-hidden
                                className="size-5 shrink-0"
                            />
                            {pendingHudPlacementCopy.moreInformation}
                        </Link>
                    </div>
                </section>
            </GamePresence>
            <div
                className={cx(
                    gameCardClassName,
                    gameRiseInClassName,
                    'flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm font-bold leading-5',
                )}
                data-pending-placement-hint={showBlocked ? 'blocked' : 'ready'}
                style={placementMotionIndex(1)}
            >
                <GameBump
                    className="shrink-0"
                    detail="shake"
                    trigger={blockedCount}
                    when="increase"
                >
                    <GameMedallion
                        className={gamePopClassName}
                        size="sm"
                        style={placementMotionIndex(2)}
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
                </GameBump>
                <p
                    aria-atomic="true"
                    aria-live="polite"
                    className="m-0 min-w-0 flex-1"
                >
                    {/* A new hint fades in over the old one. */}
                    <span
                        className={gameFadeInClassName}
                        key={
                            placement.confirming
                                ? pendingHudPlacementCopy.confirming
                                : hint
                        }
                    >
                        {placement.confirming
                            ? pendingHudPlacementCopy.confirming
                            : hint}
                    </span>
                </p>
                {/* p-1 keeps a 44 px target around the 36 px medallion. */}
                <GameMedallionButton
                    active={detailsOpen}
                    aria-controls={detailsOpen ? detailsId : undefined}
                    aria-expanded={detailsOpen}
                    className="-m-1 p-1"
                    data-pending-placement-action="details"
                    icon={
                        <GameInformationIcon
                            aria-hidden
                            className={gamePopClassName}
                            style={placementMotionIndex(3)}
                        />
                    }
                    label={pendingHudPlacementCopy.details}
                    onClick={() =>
                        setDetailsPlacementId(
                            detailsOpen ? undefined : placement.id,
                        )
                    }
                    size="sm"
                    tone="water"
                />
            </div>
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
                    gameRiseInClassName,
                    'm-0 flex min-w-0 items-center gap-2 p-2',
                )}
                style={placementMotionIndex(0)}
            >
                <GameMedallionButton
                    data-pending-placement-action="cancel"
                    icon={
                        <Image
                            alt=""
                            className={gamePopClassName}
                            draggable={false}
                            height={40}
                            src={appBaseUrl + blockOptionsArtSrc.cancel}
                            style={placementMotionIndex(1)}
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
                    icon={
                        <RotateArrowIcon
                            className={gamePopClassName}
                            direction="left"
                            spins={rotations.left}
                            style={placementMotionIndex(2)}
                        />
                    }
                    label={pendingHudPlacementCopy.rotateLeft}
                    onClick={() => {
                        pendingStore.getState().rotate('left');
                        setRotations((current) => ({
                            ...current,
                            left: current.left + 1,
                        }));
                    }}
                    tone="water"
                />
                <GameMedallionButton
                    data-pending-placement-action="rotate-right"
                    disabled={!rotatable}
                    icon={
                        <RotateArrowIcon
                            className={gamePopClassName}
                            direction="right"
                            spins={rotations.right}
                            style={placementMotionIndex(3)}
                        />
                    }
                    label={pendingHudPlacementCopy.rotateRight}
                    onClick={() => {
                        pendingStore.getState().rotate('right');
                        setRotations((current) => ({
                            ...current,
                            right: current.right + 1,
                        }));
                    }}
                    tone="water"
                />
                <GameCandyButton
                    className="min-w-0 flex-1"
                    data-pending-placement-action="confirm"
                    data-pending-placement-rotation={getPendingHudPlacementSavedRotation(
                        placement.rotation,
                    )}
                    disabled={!canSubmit}
                    endDecorator={
                        layout ? undefined : (
                            <span
                                className={cx(
                                    gameChipClassName,
                                    'inline-flex items-center gap-0.5 px-1.5 py-px text-xs leading-4',
                                )}
                            >
                                <SunflowerText>{priceText}</SunflowerText>
                            </span>
                        )
                    }
                    onClick={confirm}
                    tone="grass"
                >
                    <span>{pendingHudPlacementCopy.confirm}</span>
                    {!layout && <span aria-hidden="true">·</span>}
                </GameCandyButton>
            </fieldset>
        </>
    );

    return (
        <>
            {noticeStack}
            <PendingPlacementBarsFrame bars={bars} />
        </>
    );
}
