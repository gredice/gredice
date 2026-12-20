'use client';
import { timeZoneDayKey } from '@gredice/js/dates';
import { croatianPlural } from '@gredice/js/i18n';
import { Close } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import {
    type MouseEvent,
    type ReactNode,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    type CurrentGarden,
    useCurrentGarden,
} from '../hooks/useCurrentGarden';
import { useDismissRaisedBedNotification } from '../hooks/useDismissRaisedBedNotification';
import { useGardenOperations } from '../hooks/useGardenOperations';
import { useLiveTime } from '../hooks/useLiveTime';
import { useAllSorts } from '../hooks/usePlantSorts';
import { useRaisedBedGardenNotifications } from '../hooks/useRaisedBedGardenNotifications';
import {
    raisedBedNotificationDisplayContent,
    selectRaisedBedGardenNotifications,
} from '../raisedBedNotifications';
import { useGameMotionReplay, useGamePresence } from '../shared-ui/game-motion';
import { gameCardClassName } from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import {
    useOverviewSectionParam,
    useRaisedBedCloseupParams,
} from '../useUrlState';
import { findRaisedBedByBlockId } from '../utils/raisedBedBlocks';
import { isRaisedBedFieldOccupied } from '../utils/raisedBedFields';
import { gardenOperationsTimeZone } from './gardenOperationsDayGrouping';
import { selectGardenReturnUpdate } from './gardenReturnUpdate';
import { useHudControlsDockOpen } from './HudControlsDock';
import {
    getRaisedBedNotificationCloseup,
    resolveRaisedBedNotificationHref,
} from './notificationNavigation';
import styles from './SuncokretChat.module.css';
import { SuncokretChatPositioner } from './SuncokretChatPositioner';
import { useSuncokretChat } from './SuncokretChatProvider';
import { SuncokretChatTrigger } from './SuncokretChatTrigger';
import {
    resolveSuncokretUiContext,
    suncokretConversationLabel,
} from './suncokretChatContext';

const SuncokretChatPanel = dynamic(() =>
    import('./SuncokretChatPanel').then((module) => module.SuncokretChatPanel),
);

const SuncokretPhotoAnalysisChat = dynamic(() =>
    import('./SuncokretPhotoAnalysisChat').then(
        (module) => module.SuncokretPhotoAnalysisChat,
    ),
);

type SuncokretGreeting = {
    /** Identifies the situation, so a dismissed greeting stays dismissed. */
    key: string;
    text: string;
    /** The phone bubble, kept short so it stays clear of the item tray. */
    shortText: string;
    action?: { label: string; open: () => void };
};

const defaultGreeting: SuncokretGreeting = {
    key: 'default',
    text: 'Bok! Trebaš li pomoć u vrtu?',
    shortText: 'Bok! Trebaš pomoć?',
};

function readyToHarvestSortIds(garden: CurrentGarden | null | undefined) {
    return (garden?.raisedBeds ?? [])
        .filter((raisedBed) => raisedBed.status === 'active')
        .flatMap((raisedBed) =>
            raisedBed.fields.flatMap((field) =>
                isRaisedBedFieldOccupied(field) &&
                field.plantStatus === 'ready' &&
                typeof field.plantSortId === 'number'
                    ? [field.plantSortId]
                    : [],
            ),
        );
}

function suncokretGreeting({
    readyCount,
    readyPlantName,
}: {
    readyCount: number;
    readyPlantName?: string;
}): SuncokretGreeting {
    if (readyCount <= 0) {
        return defaultGreeting;
    }

    const harvest = readyPlantName
        ? `${readyPlantName} čeka berbu`
        : `${readyCount} ${croatianPlural(readyCount, {
              one: 'biljka',
              few: 'biljke',
              many: 'biljaka',
          })} ${croatianPlural(readyCount, {
              one: 'čeka',
              few: 'čekaju',
              many: 'čeka',
          })} berbu`;

    return {
        key: `harvest-${readyCount}`,
        text: `Bok! ${harvest}. Trebaš li pomoć?`,
        shortText: `${harvest}!`,
    };
}

/** Greets with what the garden already shows, like plants ready to harvest. */
function useSuncokretGreeting(garden: CurrentGarden | null | undefined) {
    const readySortIds = readyToHarvestSortIds(garden);
    const readyCount = readySortIds.length;
    const singleSortId =
        readyCount > 0 && readySortIds.every((id) => id === readySortIds[0])
            ? readySortIds[0]
            : null;
    // The garden scene already loads every sort, so this reads the cache.
    const { data: sorts } = useAllSorts(singleSortId !== null);
    const readyPlantName =
        singleSortId === null
            ? undefined
            : sorts?.find((sort) => sort.id === singleSortId)?.information.name;

    return suncokretGreeting({ readyCount, readyPlantName });
}

const farmVisitDateFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: gardenOperationsTimeZone,
    day: 'numeric',
    month: 'long',
});

function useGardenReturnGreeting(garden: CurrentGarden | null | undefined) {
    const now = useLiveTime();
    const today = timeZoneDayKey(now, gardenOperationsTimeZone);
    const notificationQuery = useRaisedBedGardenNotifications(garden?.id);
    const hasActiveBed = Boolean(
        garden?.raisedBeds.some(
            (bed) => bed.status === 'active' && bed.blockId,
        ),
    );
    const operationsQuery = useGardenOperations({
        enabled: hasActiveBed,
        includeCompleted: false,
        pageSize: 1,
        upcomingFrom: today,
    });
    const [, setCloseup] = useRaisedBedCloseupParams();
    const dismissNotification = useDismissRaisedBedNotification();
    if (!garden) return null;

    const notifications = selectRaisedBedGardenNotifications({
        gardenId: garden.id,
        raisedBedIds: garden.raisedBeds.map((bed) => bed.id),
        notifications: notificationQuery.data ?? [],
    });
    const update = selectGardenReturnUpdate({
        beds: garden.raisedBeds,
        notifications,
        operation: operationsQuery.data?.pages[0]?.items[0],
        today,
    });
    if (!update) {
        return !hasActiveBed ||
            (notificationQuery.isSuccess && operationsQuery.isSuccess)
            ? {
                  key: `quiet-${garden.id}-${today}`,
                  shortText: 'U vrtu je mirno. Uredi ga po svom!',
                  text: 'U vrtu je mirno. Imaš vremena urediti ga po svom!',
              }
            : null;
    }

    const bedLabel = update.bed.name;
    if (update.kind === 'change') {
        const notice = update.notification;
        const text = `${raisedBedNotificationDisplayContent(notice.header)} · ${bedLabel}`;
        return {
            key: `notice-${notice.id}`,
            text,
            shortText: text,
            action: {
                label: 'Pogledaj gredicu',
                open: () => {
                    const currentOrigin = window.location.origin;
                    const href = resolveRaisedBedNotificationHref({
                        currentOrigin,
                        fieldTab: 'diary',
                        linkUrl: notice.linkUrl,
                        raisedBedName: bedLabel,
                    });
                    const closeup = href
                        ? getRaisedBedNotificationCloseup(
                              href,
                              currentOrigin,
                              bedLabel,
                          )
                        : null;
                    const targetField = update.bed.fields.find(
                        (field) =>
                            field.id === notice.metadata.raisedBedFieldId ||
                            field.positionIndex ===
                                notice.metadata.positionIndex,
                    );
                    const fieldNumber =
                        closeup?.polje ??
                        (targetField ? targetField.positionIndex + 1 : null);
                    void setCloseup({
                        gredica: bedLabel,
                        'gredica-id': update.bed.id,
                        'gredica-kartica':
                            fieldNumber === null ? 'diary' : null,
                        polje: fieldNumber,
                        'polje-kartica': fieldNumber === null ? null : 'diary',
                    }).then(() => {
                        dismissNotification.mutate({
                            gardenId: garden.id,
                            notificationId: notice.id,
                            scope: 'selected',
                        });
                    });
                },
            },
        };
    }

    const isHarvest = update.kind === 'harvest';
    const positionIndex = isHarvest
        ? update.field.positionIndex
        : update.positionIndex;
    const text = isHarvest
        ? `${bedLabel} · Spremno za berbu`
        : `${bedLabel} · Planirani posjet ${farmVisitDateFormat.format(new Date(update.date))}`;
    return {
        key: isHarvest
            ? `harvest-${garden.id}-${update.bed.id}-${update.field.id}`
            : `visit-${garden.id}-${update.bed.id}-${update.date}`,
        text,
        shortText: text,
        action: {
            label: isHarvest ? 'Otvori polje' : 'Pogledaj gredicu',
            open: () => {
                void setCloseup({
                    gredica: bedLabel,
                    'gredica-id': update.bed.id,
                    'gredica-kartica': null,
                    polje:
                        positionIndex === undefined ? null : positionIndex + 1,
                    'polje-kartica': null,
                });
            },
        },
    };
}

// The greeting is dismissed for the browser session: by its close button or
// by opening the chat. Storage can be unavailable, so memory backs it up.
const dismissedGreetingStorageKey = 'gredice-suncokret-greeting-dismissed';
const dismissedGreetingListeners = new Set<() => void>();
let dismissedGreetingInMemory: string | null = null;

function subscribeToDismissedGreeting(listener: () => void) {
    dismissedGreetingListeners.add(listener);
    return () => {
        dismissedGreetingListeners.delete(listener);
    };
}

function dismissedGreetingSnapshot() {
    try {
        return (
            window.sessionStorage.getItem(dismissedGreetingStorageKey) ??
            dismissedGreetingInMemory
        );
    } catch {
        return dismissedGreetingInMemory;
    }
}

function dismissGreeting(key: string) {
    if (dismissedGreetingSnapshot() === key) {
        return;
    }

    dismissedGreetingInMemory = key;
    try {
        window.sessionStorage.setItem(dismissedGreetingStorageKey, key);
    } catch {
        // Memory keeps it dismissed until the page reloads.
    }
    for (const listener of dismissedGreetingListeners) {
        listener();
    }
}

function subscribeToNothing() {
    return () => {};
}

/**
 * Lifts the closed chat above the item tray while they would overlap, as on
 * phones, so neither the medallion nor the greeting covers the tray.
 */
function useItemTrayClearance(triggerArea: HTMLElement | null) {
    const [clearance, setClearance] = useState(0);

    useEffect(() => {
        const bottomItems = document.querySelector(
            '[data-game-hud-bottom-items]',
        );
        if (!triggerArea || !(bottomItems instanceof HTMLElement)) {
            setClearance(0);
            return;
        }

        const measure = () => {
            const tray = bottomItems.firstElementChild ?? bottomItems;
            const trayBox = tray.getBoundingClientRect();
            const triggerBox = triggerArea.getBoundingClientRect();
            const overlaps =
                trayBox.width > 0 &&
                trayBox.left < triggerBox.right &&
                trayBox.right > triggerBox.left;
            // Both sit on the bottom edge; layout height ignores the tray's
            // entrance transform.
            setClearance(overlaps ? bottomItems.offsetHeight : 0);
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(bottomItems);
        observer.observe(triggerArea);
        if (bottomItems.firstElementChild) {
            observer.observe(bottomItems.firstElementChild);
        }
        window.addEventListener('resize', measure);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [triggerArea]);

    return clearance;
}

/**
 * The greeting's speech bubble. A greeting with news replacing the one shown
 * hops in place: the button stays, so it keeps focus. It mounts with each
 * showing, so a greeting that changed while hidden only pops in.
 */
function SuncokretGreetingBubble({
    greeting,
    onClick,
}: {
    greeting: SuncokretGreeting;
    onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
    const replay = useGameMotionReplay<HTMLButtonElement>(greeting.key, 'hop');
    return (
        <button
            ref={replay.ref}
            type="button"
            aria-haspopup={greeting.action ? undefined : 'dialog'}
            className={cx(
                gameCardClassName,
                styles.greetingBubble,
                replay.className,
            )}
            onClick={onClick}
        >
            <span className={styles.greetingName}>
                Suncokret
                <span className="sr-only">: </span>
            </span>
            <span className={styles.greetingText}>
                <span className="md:hidden">{greeting.shortText}</span>
                <span className="max-md:hidden">{greeting.text}</span>
            </span>
            {greeting.action && (
                <span className="text-xs font-bold text-primary underline underline-offset-2">
                    {greeting.action.label}
                </span>
            )}
            <span aria-hidden="true" className={styles.greetingTail} />
        </button>
    );
}

export function SuncokretChatHud({
    showGardenUpdates = false,
}: {
    showGardenUpdates?: boolean;
} = {}) {
    const chat = useSuncokretChat();
    const { data: currentGarden } = useCurrentGarden();
    const [settingsSection] = useOverviewSectionParam();
    const view = useGameState((state) => state.view);
    const closeupBlock = useGameState((state) => state.closeupBlock);
    const [medallion, setMedallion] = useState<HTMLButtonElement | null>(null);
    const [triggerArea, setTriggerArea] = useState<HTMLDivElement | null>(null);
    const [hasOpenedChatPanel, setHasOpenedChatPanel] = useState(false);
    const returnGreeting = useGardenReturnGreeting(
        showGardenUpdates && view !== 'closeup' ? currentGarden : null,
    );
    const defaultSuncokretGreeting = useSuncokretGreeting(currentGarden);
    const greeting: SuncokretGreeting =
        returnGreeting ?? defaultSuncokretGreeting;
    const hydrated = useSyncExternalStore(
        subscribeToNothing,
        () => true,
        () => false,
    );
    const dismissedGreeting = useSyncExternalStore(
        subscribeToDismissedGreeting,
        dismissedGreetingSnapshot,
        () => null,
    );
    const trayClearance = useItemTrayClearance(triggerArea);
    const controlsOpen = useHudControlsDockOpen();
    const chatOpen = chat?.open ?? false;
    useEffect(() => {
        if (chatOpen) {
            dismissGreeting(greeting.key);
        }
    }, [chatOpen, greeting.key]);
    const raisedBed = closeupBlock
        ? findRaisedBedByBlockId(currentGarden, closeupBlock.id)
        : null;
    const defaultGardenId = currentGarden?.id ?? null;
    const defaultRaisedBedId = raisedBed?.id ?? null;
    const defaultUiContext = useMemo(
        () =>
            resolveSuncokretUiContext({
                raisedBedName: raisedBed?.name,
                settingsSection,
            }),
        [raisedBed?.name, settingsSection],
    );
    const target = chat?.target ?? {
        conversationLabel: suncokretConversationLabel({
            gardenName: currentGarden?.name,
            raisedBedName: raisedBed?.name,
            settingsSection,
        }),
        gardenId: defaultGardenId,
        raisedBedId:
            defaultUiContext.surface === 'raised-bed'
                ? defaultRaisedBedId
                : null,
        positionIndex: null,
        uiContext: defaultUiContext,
    };
    const defaultChatOpen = chatOpen && !target.photoAnalysis;
    // Keep an opened conversation mounted so closing the panel preserves its draft and stream.
    if (defaultChatOpen && !hasOpenedChatPanel) {
        setHasOpenedChatPanel(true);
    }
    const isCloseup = view === 'closeup';
    const showGreeting =
        Boolean(chat) &&
        hydrated &&
        !chat?.open &&
        dismissedGreeting !== greeting.key;
    // A dismissed greeting, or one the chat replaces, shrinks into its tail.
    const greetingPresence = useGamePresence(showGreeting);
    // Only the first greeting shown waits for the garden to settle; any
    // later one, the first again included, pops in at once. Counted per
    // showing on screen (the close-up hides it too), so the delay of a
    // greeting on screen never changes.
    const greetingOnScreen = !isCloseup && greetingPresence.present;
    const [greetingWasOnScreen, setGreetingWasOnScreen] = useState(false);
    const [greetingShowings, setGreetingShowings] = useState(0);
    if (greetingOnScreen !== greetingWasOnScreen) {
        setGreetingWasOnScreen(greetingOnScreen);
        if (greetingOnScreen) {
            setGreetingShowings((count) => count + 1);
        }
    }
    const greetingAgain = greetingShowings > 1;
    if (!chat) return null;
    // Rendered while closed too, so the panel can leave with its exit.
    const renderPanel = (panel: ReactNode) => (
        <SuncokretChatPositioner
            anchorElement={chat.anchorElement}
            isCloseup={isCloseup}
            onClose={chat.closeChat}
            open={chat.open}
        >
            {panel}
        </SuncokretChatPositioner>
    );
    return (
        <>
            {!isCloseup && (
                <div
                    ref={setTriggerArea}
                    className={styles.hudTrigger}
                    // On phones the medallion and greeting make way for the
                    // bottom-left button row; an open chat keeps its anchor.
                    data-controls-open={
                        controlsOpen && !chat.open ? 'true' : undefined
                    }
                    data-suncokret-hud-trigger
                    style={
                        trayClearance
                            ? { marginBottom: trayClearance }
                            : undefined
                    }
                >
                    {greetingPresence.present && (
                        <div
                            aria-hidden={greetingPresence.exiting || undefined}
                            className={styles.greeting}
                            data-greeting-again={greetingAgain ? '' : undefined}
                            data-leaving={
                                greetingPresence.exiting ? '' : undefined
                            }
                            data-suncokret-greeting={greeting.key}
                            inert={greetingPresence.exiting || undefined}
                        >
                            <SuncokretGreetingBubble
                                greeting={greeting}
                                onClick={(event) => {
                                    if (greeting.action) {
                                        greeting.action.open();
                                        return;
                                    }
                                    // The panel anchors to the medallion,
                                    // which stays once the bubble is gone.
                                    chat.toggleDefaultChat(
                                        medallion ?? event.currentTarget,
                                    );
                                }}
                            />
                            <button
                                type="button"
                                aria-label="Sakrij poruku Suncokreta"
                                title="Sakrij poruku"
                                className={styles.greetingDismiss}
                                onClick={() => {
                                    dismissGreeting(greeting.key);
                                    medallion?.focus();
                                }}
                            >
                                <Close aria-hidden="true" />
                            </button>
                        </div>
                    )}
                    <SuncokretChatTrigger
                        ref={setMedallion}
                        action="toggle-default"
                        title="Suncokret AI"
                        variant="hud"
                    />
                </div>
            )}
            {(defaultChatOpen || hasOpenedChatPanel) && (
                <SuncokretChatPanel
                    key={defaultGardenId}
                    open={defaultChatOpen}
                    target={target}
                    onClose={chat.closeChat}
                    renderPanel={(panel) =>
                        !target.photoAnalysis ? renderPanel(panel) : null
                    }
                />
            )}
            {target.photoAnalysis && (
                <SuncokretPhotoAnalysisChat
                    key={target.photoAnalysis.key}
                    open={chat.open}
                    target={target}
                    analysis={target.photoAnalysis}
                    openRequest={chat.openRequest}
                    onClose={chat.closeChat}
                    renderPanel={renderPanel}
                />
            )}
        </>
    );
}
