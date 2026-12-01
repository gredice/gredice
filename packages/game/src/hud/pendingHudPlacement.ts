import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { type GameStateStore, useGameStateStore } from '../useGameState';

/** A garden cell in world axes (`z` is the garden's depth axis). */
export type PendingHudPlacementCell = { x: number; z: number };

export type PendingHudPlacementRotateDirection = 'left' | 'right';

/**
 * An item tapped in the phone tray and shown as a preview in the garden,
 * not bought yet: the player moves and turns it, then confirms with
 * "Postavi" or cancels. Nothing is charged until it is confirmed.
 */
export type PendingHudPlacement = {
    blockName: string;
    /** The cell the item stands on (its anchor, as sent with the purchase). */
    cell: PendingHudPlacementCell;
    confirming: boolean;
    /** The preview is being dragged: the camera must not pan meanwhile. */
    dragging: boolean;
    /** Grows with every placement, so a stale gesture can tell it ended. */
    id: number;
    /**
     * Quarter turns as the preview shows them, counted from the placed
     * rotation: +1 for each turn left, −1 for each turn right. It is not
     * wrapped, so the preview always turns the way the button points.
     */
    rotation: number;
    variant?: number;
};

export type PendingHudPlacementStart = Pick<
    PendingHudPlacement,
    'blockName' | 'cell' | 'variant'
> & {
    /** Runs when the placement is cancelled, e.g. to bring the sheet back. */
    onCancel?: () => void;
};

export type PendingHudPurchaseCommand = {
    blockName: string;
    operationId: string;
    position: { x: number; y: number };
    expectedExistingBlocks: string[];
    rotation?: number;
    variant?: number;
};

type PendingHudPurchase = {
    command: PendingHudPurchaseCommand;
    status: 'sending' | 'unconfirmed' | 'sign-in';
};

type PendingHudPurchaseScope = {
    key: string;
    persistent: boolean;
};

export function getPendingHudPurchaseScope(
    gardenId: number | undefined,
    accountId: string | undefined,
    sandboxKey: string | null,
): PendingHudPurchaseScope | null {
    if (gardenId === undefined || (!sandboxKey && !accountId)) {
        return null;
    }
    return {
        key: JSON.stringify([sandboxKey ?? accountId, gardenId]),
        persistent: !sandboxKey,
    };
}

function isPendingHudPurchaseCommand(
    value: unknown,
): value is PendingHudPurchaseCommand {
    return Boolean(
        value &&
            typeof value === 'object' &&
            'blockName' in value &&
            typeof value.blockName === 'string' &&
            'operationId' in value &&
            typeof value.operationId === 'string' &&
            'expectedExistingBlocks' in value &&
            Array.isArray(value.expectedExistingBlocks) &&
            value.expectedExistingBlocks.every(
                (id: unknown) => typeof id === 'string',
            ) &&
            'position' in value &&
            value.position &&
            typeof value.position === 'object' &&
            'x' in value.position &&
            Number.isInteger(value.position.x) &&
            'y' in value.position &&
            Number.isInteger(value.position.y) &&
            (!('rotation' in value) || Number.isInteger(value.rotation)) &&
            (!('variant' in value) || Number.isInteger(value.variant)),
    );
}

function purchaseStorageKey(scope: PendingHudPurchaseScope) {
    return `gredice.hud-purchase.v1:${scope.key}`;
}

type PendingHudPlacementState = {
    placement: PendingHudPlacement | null;
    purchases: Partial<Record<string, PendingHudPurchase>>;
    restorePurchase: (
        scope: PendingHudPurchaseScope,
    ) => PendingHudPurchase | undefined;
    savePurchase: (
        scope: PendingHudPurchaseScope,
        purchase: PendingHudPurchase | undefined,
    ) => void;
    /**
     * Mounted garden previews that can show, move and turn a waiting item
     * (the 3D scene). Without one, as in the 2D overview, a tap on an item
     * opens its details instead.
     */
    previewSurfaces: number;
    /** Registers a preview; the returned function removes it once. */
    registerPreviewSurface: () => () => void;
    begin: (start: PendingHudPlacementStart) => void;
    moveTo: (cell: PendingHudPlacementCell) => void;
    rotate: (direction: PendingHudPlacementRotateDirection) => void;
    setDragging: (dragging: boolean) => void;
    setConfirming: (confirming: boolean) => void;
    /** Drops the placement without buying anything and runs its `onCancel`. */
    cancel: () => void;
    /** Ends the placement for the purchase and returns it (once). */
    take: () => PendingHudPlacement | null;
};

export type PendingHudPlacementStore = ReturnType<
    typeof createPendingHudPlacementStore
>;

export function createPendingHudPlacementStore() {
    let nextId = 1;
    let onCancel: (() => void) | undefined;

    return createStore<PendingHudPlacementState>((set, get) => ({
        placement: null,
        purchases: {},
        restorePurchase: (scope) => {
            const current = get().purchases[scope.key];
            if (current || !scope.persistent) {
                return current;
            }
            try {
                const stored = sessionStorage.getItem(
                    purchaseStorageKey(scope),
                );
                if (stored) {
                    const command: unknown = JSON.parse(stored);
                    if (isPendingHudPurchaseCommand(command)) {
                        const purchase: PendingHudPurchase = {
                            command,
                            status: 'unconfirmed',
                        };
                        set(({ purchases }) => ({
                            purchases: { ...purchases, [scope.key]: purchase },
                        }));
                        return purchase;
                    }
                }
            } catch {
                // Storage may be unavailable. The in-memory operation is still recoverable.
            }
        },
        savePurchase: (scope, purchase) => {
            set(({ purchases }) => ({
                purchases: { ...purchases, [scope.key]: purchase },
            }));
            if (scope.persistent) {
                try {
                    const key = purchaseStorageKey(scope);
                    if (purchase) {
                        sessionStorage.setItem(
                            key,
                            JSON.stringify(purchase.command),
                        );
                    } else {
                        sessionStorage.removeItem(key);
                    }
                } catch {
                    // In-memory recovery still survives HUD unmounts.
                }
            }
        },
        previewSurfaces: 0,
        registerPreviewSurface: () => {
            set({ previewSurfaces: get().previewSurfaces + 1 });
            let registered = true;
            return () => {
                if (!registered) {
                    return;
                }

                registered = false;
                const previewSurfaces = Math.max(0, get().previewSurfaces - 1);
                set({ previewSurfaces });
                // A waiting item nobody can see or move is dropped.
                if (previewSurfaces === 0) {
                    get().cancel();
                }
            };
        },
        begin: ({ onCancel: nextOnCancel, ...start }) => {
            onCancel = nextOnCancel;
            set({
                placement: {
                    ...start,
                    cell: { x: start.cell.x, z: start.cell.z },
                    confirming: false,
                    dragging: false,
                    id: nextId++,
                    rotation: 0,
                },
            });
        },
        moveTo: (cell) => {
            const placement = get().placement;
            if (
                !placement ||
                placement.confirming ||
                (placement.cell.x === cell.x && placement.cell.z === cell.z)
            ) {
                return;
            }

            set({
                placement: { ...placement, cell: { x: cell.x, z: cell.z } },
            });
        },
        rotate: (direction) => {
            const placement = get().placement;
            if (!placement || placement.confirming) {
                return;
            }

            set({
                placement: {
                    ...placement,
                    rotation:
                        placement.rotation + (direction === 'left' ? 1 : -1),
                },
            });
        },
        setDragging: (dragging) => {
            const placement = get().placement;
            if (
                !placement ||
                placement.confirming ||
                placement.dragging === dragging
            ) {
                return;
            }

            set({ placement: { ...placement, dragging } });
        },
        setConfirming: (confirming) => {
            const placement = get().placement;
            if (placement) {
                set({
                    placement: { ...placement, confirming, dragging: false },
                });
            }
        },
        cancel: () => {
            const placement = get().placement;
            if (!placement) {
                return;
            }

            const cancelled = onCancel;
            onCancel = undefined;
            set({ placement: null });
            if (!placement.confirming) {
                cancelled?.();
            }
        },
        take: () => {
            const placement = get().placement;
            if (!placement) {
                return null;
            }

            onCancel = undefined;
            set({ placement: null });
            return placement;
        },
    }));
}

export function hasCompetingHudPlacement(
    state: ReturnType<GameStateStore['getState']>,
) {
    return Boolean(
        state.hudPlacementDrag ||
            state.pickupBlock ||
            state.packLayoutPreview ||
            state.packLayoutPreviewLocked ||
            state.blockEditing,
    );
}

/**
 * The rotation to save for a newly placed item (placed facing 0): the
 * preview's turns wrapped to −1…2, so the item turns the short way.
 */
export function getPendingHudPlacementSavedRotation(rotation: number) {
    const quarterTurns = (((Math.round(rotation) % 4) + 4) % 4) + 0;
    return quarterTurns === 3 ? -1 : quarterTurns;
}

// Each game store owns its own pending placement, like its HUD drag.
const pendingHudPlacementStores = new WeakMap<
    GameStateStore,
    PendingHudPlacementStore
>();

export function getPendingHudPlacementStore(gameStore: GameStateStore) {
    let store = pendingHudPlacementStores.get(gameStore);
    if (!store) {
        store = createPendingHudPlacementStore();
        pendingHudPlacementStores.set(gameStore, store);
    }
    return store;
}

export function usePendingHudPlacementStore() {
    return getPendingHudPlacementStore(useGameStateStore());
}

export function usePendingHudPlacement<T>(
    selector: (state: PendingHudPlacementState) => T,
): T {
    return useStore(usePendingHudPlacementStore(), selector);
}

/** Whether a garden preview can show a tapped item (see `previewSurfaces`). */
export function usePendingHudPlacementSupported() {
    return usePendingHudPlacement((state) => state.previewSurfaces > 0);
}

/** Whether an item waits for "Postavi" in the garden. */
export function usePendingHudPlacementActive() {
    return usePendingHudPlacement((state) => state.placement !== null);
}
