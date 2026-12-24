'use client';

import type { BlockData } from '@gredice/client';
import { cx } from '@gredice/ui/utils';
import {
    type CSSProperties,
    type ReactNode,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { useHoveredBlockStore } from '../controls/useHoveredBlockStore';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import { readReducedMotion } from '../hooks/usePrefersReducedMotion';
import type { SelectedRaisedBedGardenNotification } from '../raisedBedNotifications';
import { SceneHtml } from '../scene/SceneHtml';
import {
    gameMotionExitMs,
    gameMotionIndex,
    gamePopCardClassName,
    gamePopCardOutClassName,
} from '../shared-ui/game-motion';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getRaisedBedFootprintSegments } from '../utils/raisedBedBlocks';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    RaisedBedNotificationBubbleContent,
    type RaisedBedNotificationBubbleProps,
    RaisedBedNotificationImageViewer,
    useRaisedBedNotificationSurface,
} from './RaisedBedNotificationSurface';

export {
    RaisedBedNotificationBubbleContent,
    RaisedBedNotificationImageViewer,
    useRaisedBedNotificationSurface,
} from './RaisedBedNotificationSurface';

type RaisedBedNotificationGarden = Pick<CurrentGarden, 'id' | 'raisedBeds'> & {
    stacks: GardenStack[];
};

type RaisedBedNotificationAnchorGarden = {
    raisedBeds: {
        blockId: string | null;
        id: number;
        orientation?: 'horizontal' | 'vertical';
    }[];
    stacks: GardenStack[];
};

// Just above the far rim in the isometric view, measured from the bed floor.
const raisedBedNotificationAnchorOffsetY = 1.1;

type RaisedBedNotificationAnchor = {
    block: Block;
    position: [x: number, y: number, z: number];
};

function findBlockPlacement(
    garden: RaisedBedNotificationAnchorGarden,
    blockId: string,
) {
    for (const stack of garden.stacks) {
        const block = stack.blocks.find(
            (candidate) => candidate.id === blockId,
        );
        if (block) {
            return { block, stack };
        }
    }
    return null;
}

export function getRaisedBedNotificationAnchor(
    blockData: BlockData[] | null | undefined,
    garden: RaisedBedNotificationAnchorGarden,
    raisedBedId: number,
): RaisedBedNotificationAnchor | null {
    const blockId = garden.raisedBeds.find(
        (raisedBed) => raisedBed.id === raisedBedId,
    )?.blockId;
    const placement = blockId ? findBlockPlacement(garden, blockId) : null;
    if (!placement) {
        return null;
    }

    const segments = getRaisedBedFootprintSegments(placement.block.rotation);
    const centerOffset = segments.reduce(
        (sum, segment) => ({
            x: sum.x + segment.offset.x / segments.length,
            z: sum.z + segment.offset.z / segments.length,
        }),
        { x: 0, z: 0 },
    );
    const x = placement.stack.position.x + centerOffset.x;
    const z = placement.stack.position.z + centerOffset.z;
    const y =
        getStackHeight(blockData, placement.stack, placement.block) +
        raisedBedNotificationAnchorOffsetY;

    return { block: placement.block, position: [x, y, z] };
}

type RaisedBedNotificationGroup = {
    raisedBedId: number;
    notifications: readonly SelectedRaisedBedGardenNotification[];
};

function notificationGroupsSignature(
    groups: readonly RaisedBedNotificationGroup[],
) {
    return groups
        .map(
            ({ notifications, raisedBedId }) =>
                `${raisedBedId}:${notifications.map(({ id }) => id).join(',')}`,
        )
        .join('|');
}

/**
 * The beds' cards, with the ones whose last item has just gone kept for
 * their exit: the card shrinks back into its tail instead of vanishing.
 * Groups are compared by their beds and items, never by the list itself.
 */
export function useRaisedBedNotificationBubbleExits<
    TGroup extends RaisedBedNotificationGroup,
>(groups: readonly TGroup[]) {
    const signature = notificationGroupsSignature(groups);
    const [seen, setSeen] = useState({ groups, signature });
    const [leaving, setLeaving] = useState<readonly TGroup[]>([]);
    if (seen.signature !== signature) {
        const present = new Set(groups.map(({ raisedBedId }) => raisedBedId));
        const gone = seen.groups.filter(
            ({ raisedBedId }) => !present.has(raisedBedId),
        );
        const goneIds = new Set(gone.map(({ raisedBedId }) => raisedBedId));
        setSeen({ groups, signature });
        setLeaving((current) => [
            ...current.filter(
                ({ raisedBedId }) =>
                    !present.has(raisedBedId) && !goneIds.has(raisedBedId),
            ),
            ...gone,
        ]);
    }

    // Each bed's card has its own exit: another bed leaving, or any other
    // update, neither restarts nor ends it. A bed that comes back cancels
    // its exit.
    const exitTimers = useRef(new Map<number, number>());
    useEffect(() => {
        const timers = exitTimers.current;
        const leavingIds = new Set(
            leaving.map(({ raisedBedId }) => raisedBedId),
        );
        for (const [raisedBedId, timeoutId] of timers) {
            if (leavingIds.has(raisedBedId)) continue;
            window.clearTimeout(timeoutId);
            timers.delete(raisedBedId);
        }
        for (const raisedBedId of leavingIds) {
            if (timers.has(raisedBedId)) continue;
            const timeoutId = window.setTimeout(
                () => {
                    timers.delete(raisedBedId);
                    setLeaving((current) =>
                        current.filter(
                            (group) => group.raisedBedId !== raisedBedId,
                        ),
                    );
                },
                readReducedMotion() ? 100 : gameMotionExitMs,
            );
            timers.set(raisedBedId, timeoutId);
        }
    }, [leaving]);
    useEffect(() => {
        const timers = exitTimers.current;
        return () => {
            for (const timeoutId of timers.values()) {
                window.clearTimeout(timeoutId);
            }
            timers.clear();
        };
    }, []);

    return [
        ...groups.map((group) => ({ group, leaving: false })),
        ...leaving.map((group) => ({ group, leaving: true })),
    ];
}

// The card grows out of the tip of its tail, which hangs below the card.
const bubbleMotionOrigin = '50% calc(100% + 0.75rem)';

/**
 * Hands focus on when the card holding it leaves: to another bed's card,
 * else to the garden's bottom controls, which are always there. Only a
 * control the player can see and reach takes it (the phone's gear hides on
 * wider screens, a folded row hides behind it), so try each in turn until
 * focus lands.
 */
function focusAfterLeaving() {
    const candidates = [
        ...Array.from(
            document.querySelectorAll(
                '[data-raised-bed-notification-bubble] button',
            ),
        ),
        ...Array.from(
            document.querySelectorAll('[data-game-hud-bottom-controls] button'),
        ),
    ];
    for (const candidate of candidates) {
        if (
            !(candidate instanceof HTMLElement) ||
            candidate.matches(':disabled') ||
            candidate.closest('[inert], [data-motion-state="exiting"]') ||
            !candidate.checkVisibility({ visibilityProperty: true })
        ) {
            continue;
        }
        candidate.focus({ preventScroll: true });
        if (document.activeElement === candidate) return;
    }
}

/**
 * The card's own wrapper, inside Drei's `Html`: it grows out of its tail,
 * lifts when hovered and shrinks back when it leaves, inert. It lives in
 * the DOM tree that `Html` renders later than the scene, so it is the one
 * that sees the card's leaving state committed.
 */
function RaisedBedNotificationCardMotion({
    children,
    leaving,
    style,
}: {
    children: ReactNode;
    leaving: boolean;
    style: CSSProperties;
}) {
    // A card dismissed from the keyboard leaves with focus inside it:
    // hand focus on before it turns inert, unless it has gone elsewhere
    // already (the image viewer, another dialog).
    const cardRef = useRef<HTMLDivElement>(null);
    const focusedRef = useRef(false);
    useLayoutEffect(() => {
        const card = cardRef.current;
        if (!leaving || !card || !focusedRef.current) return;
        const active = document.activeElement;
        if (active && active !== document.body && !card.contains(active)) {
            return;
        }
        focusAfterLeaving();
    }, [leaving]);
    return (
        <div
            aria-hidden={leaving ? true : undefined}
            className={cx(
                leaving ? gamePopCardOutClassName : gamePopCardClassName,
                'transition-[translate] duration-160 ease-out motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none',
            )}
            data-motion-state={leaving ? 'exiting' : 'present'}
            inert={leaving ? true : undefined}
            onBlur={(event) => {
                // Turning inert drops focus too; that is the leaving itself.
                if (event.currentTarget.inert) return;
                if (
                    !(event.relatedTarget instanceof Node) ||
                    !event.currentTarget.contains(event.relatedTarget)
                ) {
                    focusedRef.current = false;
                }
            }}
            onFocus={() => {
                focusedRef.current = true;
            }}
            ref={cardRef}
            style={style}
        >
            {children}
        </div>
    );
}

export function RaisedBedNotificationBubble({
    block,
    entranceIndex = 0,
    leaving = false,
    position,
    ...props
}: RaisedBedNotificationBubbleProps &
    RaisedBedNotificationAnchor & {
        /** Its place among the beds' cards, which pop in one after another. */
        entranceIndex?: number;
        /** Its last item has gone: it shrinks into its tail, inert. */
        leaving?: boolean;
    }) {
    const [hovered, setHovered] = useState(false);
    const motionStyle: CSSProperties & { '--motion-origin': string } = {
        ...gameMotionIndex(entranceIndex),
        '--motion-origin': bubbleMotionOrigin,
    };
    useEffect(() => {
        if (!hovered || leaving) return;
        useHoveredBlockStore.getState().setHoveredBlock(block);
        return () => {
            const state = useHoveredBlockStore.getState();
            if (state.hoveredBlock === block) state.setHoveredBlock(null);
        };
    }, [block, hovered, leaving]);

    // Drei writes depth to the outer element's inline z-index every time
    // the camera moves. Lift that stacking context, including its tail.
    return (
        <SceneHtml
            position={position}
            zIndexRange={[45, 31]}
            wrapperClass="hover:z-[48]! has-[:focus-visible]:z-[47]!"
        >
            {/* On short screens let the tail overlap the far rim a little
                so the top controls leave the close button reachable. */}
            <div
                className="-translate-x-1/2 -translate-y-[calc(100%+0.5rem)] [@media(max-height:740px)]:-translate-y-[calc(100%-0.75rem)]"
                onPointerEnter={(event) =>
                    setHovered(event.pointerType !== 'touch')
                }
                onPointerLeave={() => setHovered(false)}
            >
                {/*
                 * Drei moves the outer element every frame and this one is
                 * placed with translate, so the card grows out of its tail
                 * on a wrapper of its own and lifts when hovered.
                 */}
                <RaisedBedNotificationCardMotion
                    leaving={leaving}
                    style={motionStyle}
                >
                    <RaisedBedNotificationBubbleContent {...props} />
                </RaisedBedNotificationCardMotion>
            </div>
        </SceneHtml>
    );
}

export function RaisedBedNotificationBubbles({
    blockData,
    garden,
}: {
    blockData: BlockData[] | null | undefined;
    garden: RaisedBedNotificationGarden | null | undefined;
}) {
    const view = useGameState((state) => state.view);
    // Block editing (the options pop-up, Expand, a move or the remove
    // dialog) hides the bubbles too, so they never cover its controls.
    const hasActivePlacement = useGameState(
        (state) =>
            state.isDragging ||
            state.pickupBlock !== null ||
            state.activeDragPreview !== null ||
            state.hudPlacementDrag !== null ||
            state.blockEditing !== null,
    );
    const {
        closeImageViewer,
        dismissNotification,
        groups,
        operations,
        openImageNotification,
        openNotification,
        viewerImage,
    } = useRaisedBedNotificationSurface(garden);
    const bubbles = useRaisedBedNotificationBubbleExits(groups);

    if (!garden || view === 'closeup' || hasActivePlacement) {
        return null;
    }

    return (
        <>
            {bubbles.map(({ group, leaving }, index) => {
                const { raisedBedId, notifications } = group;
                const anchor = getRaisedBedNotificationAnchor(
                    blockData,
                    garden,
                    raisedBedId,
                );
                return anchor ? (
                    <RaisedBedNotificationBubble
                        key={raisedBedId}
                        {...anchor}
                        entranceIndex={index}
                        leaving={leaving}
                        notifications={notifications}
                        operations={operations}
                        onDismiss={dismissNotification}
                        onOpen={openNotification}
                        onOpenImage={openImageNotification}
                    />
                ) : null;
            })}
            {viewerImage ? (
                <SceneHtml position={[0, 0, 0]} zIndexRange={[100, 100]}>
                    <RaisedBedNotificationImageViewer
                        image={viewerImage}
                        onClose={closeImageViewer}
                    />
                </SceneHtml>
            ) : null}
        </>
    );
}
