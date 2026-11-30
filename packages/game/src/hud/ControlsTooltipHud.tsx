'use client';

import { GameControllerIcon } from '@gredice/ui/GameIcons';
import { Check } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { useEffect, useLayoutEffect, useState } from 'react';
import { observeDocumentVisibility } from '../hooks/documentVisibilityObserver';
import { VisibilityAwareInterval } from '../hooks/visibilityAwareInterval';
import { useIsLocalHudPreview } from '../localPreview';
import { previewStorageKey } from '../previewStorageKey';
import { useGameSceneRuntimeActive } from '../scene/sceneRuntimeActivity';
import { GameCandyButton } from '../shared-ui/game-pieces/GamePieces';
import { HudControlButton } from './components/HudControlButton';
import type { DeviceType } from './controls-tooltip';
import { ControlsVisualization } from './controls-tooltip';
import styles from './controls-tooltip/ControlsTooltip.module.css';

const STORAGE_KEY = 'game-controls-tooltip-v1';
const TOOLTIP_VERSION = 3;
const REMINDER_AFTER_MS = 1000 * 60 * 60 * 24 * 30;

type TooltipState = { dismissedAt: number; seenVersion: number };
type TooltipStorageKey = DeviceType | `view:${DeviceType}`;

function tooltipStorageKey(
    mode: 'edit' | 'view',
    deviceType: DeviceType,
): TooltipStorageKey {
    return mode === 'edit' ? deviceType : `view:${deviceType}`;
}

function getDeviceType(): DeviceType {
    if (typeof window === 'undefined') return 'desktop';
    const width = window.innerWidth;
    if (width < 768) return 'mobile';
    if (width < 1024) return 'tablet';
    return 'desktop';
}

function readStorage(
    storageKey: string,
): Partial<Record<TooltipStorageKey, TooltipState>> {
    try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        return typeof parsed === 'object' && parsed
            ? (parsed as Partial<Record<TooltipStorageKey, TooltipState>>)
            : {};
    } catch {
        return {};
    }
}

function writeStorage(
    storageKey: string,
    next: Partial<Record<TooltipStorageKey, TooltipState>>,
) {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
}

function shouldShowTooltip(record: TooltipState | undefined) {
    return (
        !record ||
        record.seenVersion !== TOOLTIP_VERSION ||
        Date.now() - record.dismissedAt > REMINDER_AFTER_MS
    );
}

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/**
 * Space between the card and the controls button: the 12 px of other HUD
 * poppers, plus room for the tail, so its tip stops just above the button.
 */
const POPUP_GAP = 16;

/**
 * Where the card goes relative to the controls button: shifted left so it
 * starts at the button row's left inset, with its tail over the button.
 * The button row is the parent of `marker`, a `display: contents` wrapper
 * around the trigger, so the layout of the row does not change.
 */
function useButtonRowPlacement(
    marker: HTMLSpanElement | null,
    measuring: boolean,
) {
    const [placement, setPlacement] = useState({
        alignOffset: 0,
        tailLeft: 0,
    });

    useLayoutEffect(() => {
        const trigger = marker?.querySelector(':scope > button');
        const row = marker?.parentElement;
        if (!measuring || !trigger || !row) return;

        const measure = () => {
            const rowBox = row.getBoundingClientRect();
            const triggerBox = trigger.getBoundingClientRect();
            const rowInset =
                Number.parseFloat(window.getComputedStyle(row).paddingLeft) ||
                0;
            const offset = Math.round(
                triggerBox.left - (rowBox.left + rowInset),
            );
            setPlacement({
                alignOffset: -offset,
                tailLeft: Math.round(offset + triggerBox.width / 2),
            });
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(row);
        window.addEventListener('resize', measure);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [marker, measuring]);

    return placement;
}

/**
 * The controls button of the bottom-left HUD row and its help card. The
 * card opens just above the button with its left edge on the row's inset
 * and a tail pointing down at the button. It stays narrow enough to clear
 * the item tray beside the row on wide screens and Suncokret's medallion
 * on phones. It opens by itself for players who have not seen it yet.
 */
export function ControlsTooltipHud({
    isCloseup = false,
    mode = 'edit',
}: {
    isCloseup?: boolean;
    mode?: 'edit' | 'view';
} = {}) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const storageKey = previewStorageKey(STORAGE_KEY, isLocalHudPreview);
    const [deviceType, setDeviceType] = useState<DeviceType>('desktop');
    const [open, setOpen] = useState(false);
    const [phase, setPhase] = useState(0.75);
    const [marker, setMarker] = useState<HTMLSpanElement | null>(null);
    const placement = useButtonRowPlacement(marker, open);
    const runtimeActive = useGameSceneRuntimeActive();
    useEffect(() => {
        const syncDeviceType = () => {
            const nextType = getDeviceType();
            setDeviceType(nextType);
            if (isCloseup) {
                setOpen(false);
                return;
            }
            const record =
                readStorage(storageKey)[tooltipStorageKey(mode, nextType)];
            if (shouldShowTooltip(record)) {
                setOpen(true);
            }
        };

        syncDeviceType();
        window.addEventListener('resize', syncDeviceType);
        return () => window.removeEventListener('resize', syncDeviceType);
    }, [isCloseup, mode, storageKey]);

    useEffect(() => {
        if (!open || prefersReducedMotion()) return;

        const interval = new VisibilityAwareInterval({
            clearInterval: (handle) => window.clearInterval(Number(handle)),
            documentVisible: !document.hidden,
            intervalMs: 50,
            runtimeActive,
            setInterval: (callback, intervalMs) =>
                window.setInterval(callback, intervalMs),
            tick: () => setPhase((current) => current + 0.12),
        });
        const stopVisibilityTracking = observeDocumentVisibility({
            documentTarget: document,
            onVisibilityChange: (visible) =>
                interval.setDocumentVisible(visible),
            windowTarget: window,
        });

        return () => {
            stopVisibilityTracking();
            interval.dispose();
        };
    }, [open, runtimeActive]);

    const dismiss = () => {
        setOpen(false);
        const map = readStorage(storageKey);
        map[tooltipStorageKey(mode, deviceType)] = {
            dismissedAt: Date.now(),
            seenVersion: TOOLTIP_VERSION,
        };
        writeStorage(storageKey, map);
    };

    const handleOpenChange = (nextOpen: boolean) => {
        if (nextOpen) {
            setOpen(true);
            return;
        }

        dismiss();
    };

    return (
        <span className="contents" ref={setMarker}>
            <Popper
                align="start"
                alignOffset={placement.alignOffset}
                aria-labelledby="game-controls-tooltip-title"
                className="relative w-[min(18rem,calc(100vw-1.5rem-var(--game-safe-area-left,0px)-var(--game-safe-area-right,0px)))] max-w-[calc(100vw-1rem)] rounded-none border-0 bg-transparent p-0 shadow-none sm:w-[22.5rem]"
                collisionPadding={8}
                data-controls-tooltip-hud="open"
                id="game-controls-tooltip"
                onOpenAutoFocus={(event) => event.preventDefault()}
                onOpenChange={handleOpenChange}
                open={open}
                side="top"
                sideOffset={POPUP_GAP}
                trigger={
                    <HudControlButton
                        active={open}
                        aria-controls="game-controls-tooltip"
                        aria-expanded={open}
                        icon={<GameControllerIcon />}
                        label={open ? 'Sakrij kontrole' : 'Prikaži kontrole'}
                    />
                }
            >
                <ControlsVisualization
                    deviceType={deviceType}
                    heading={
                        <div className="flex min-h-9 items-center gap-2 pr-10 pb-2 pl-1">
                            <GameControllerIcon
                                aria-hidden
                                className="size-6 shrink-0"
                            />
                            <h2
                                className="font-extrabold text-sm leading-tight"
                                id="game-controls-tooltip-title"
                            >
                                Kontrole
                            </h2>
                        </div>
                    }
                    mode={mode}
                    phase={phase}
                />
                <GameCandyButton
                    aria-label="Zatvori"
                    className="absolute top-1.5 right-1.5 z-10 size-9 min-h-0 shrink-0 p-0"
                    onClick={dismiss}
                    size="sm"
                    title="Zatvori"
                    tone="grass"
                >
                    <Check
                        aria-hidden
                        className="size-4 shrink-0"
                        strokeWidth={3}
                    />
                </GameCandyButton>
                <span
                    aria-hidden="true"
                    className={styles.tail}
                    style={{
                        left: `clamp(1.625rem, ${placement.tailLeft.toString()}px, calc(100% - 1.625rem))`,
                    }}
                />
            </Popper>
        </span>
    );
}
