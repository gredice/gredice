'use client';

import { GameSettingsIcon } from '@gredice/ui/GameIcons';
import {
    createContext,
    type ReactNode,
    useCallback,
    useContext,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { HudControlButton } from './components/HudControlButton';
import styles from './HudControlsDock.module.css';

type HudControlsDockState = {
    /** The row is out: the player opened it, or a pop-up of one of its buttons holds it out. */
    open: boolean;
    /**
     * Only a pop-up holds the row out. Its buttons then show at once, so the
     * pop-up can measure the button it points at.
     */
    pinnedOnly: boolean;
    pin(onCollapse: () => void): () => void;
    toggle(wasOpen: boolean): void;
};

const HudControlsDockContext = createContext<HudControlsDockState | null>(null);

/**
 * Shares whether the bottom-left button row is out, so Suncokret can make
 * way for it on phones. Wrap both the row and Suncokret's HUD in it.
 */
export function HudControlsDockProvider({ children }: { children: ReactNode }) {
    const [playerOpen, setPlayerOpen] = useState(false);
    const pins = useRef(new Set<() => void>());
    const [pinCount, setPinCount] = useState(0);
    const pin = useCallback((onCollapse: () => void) => {
        // A wrapper per pin, so the same callback can pin twice.
        const entry = () => onCollapse();
        pins.current.add(entry);
        setPinCount(pins.current.size);
        return () => {
            pins.current.delete(entry);
            setPinCount(pins.current.size);
        };
    }, []);
    const toggle = useCallback((wasOpen: boolean) => {
        if (!wasOpen) {
            setPlayerOpen(true);
            return;
        }

        setPlayerOpen(false);
        // Folding the row in also closes the pop-ups that hold it out.
        for (const collapse of pins.current) {
            collapse();
        }
    }, []);
    const value = useMemo(
        () => ({
            open: playerOpen || pinCount > 0,
            pinnedOnly: !playerOpen && pinCount > 0,
            pin,
            toggle,
        }),
        [pin, pinCount, playerOpen, toggle],
    );

    return (
        <HudControlsDockContext.Provider value={value}>
            {children}
        </HudControlsDockContext.Provider>
    );
}

/** Whether the bottom-left button row is out. False outside the provider. */
export function useHudControlsDockOpen() {
    return useContext(HudControlsDockContext)?.open ?? false;
}

/**
 * Holds the button row out while `active`, for a pop-up that points at one
 * of its buttons, such as the controls help that opens by itself. When the
 * player folds the row in, `onCollapse` closes the pop-up.
 */
export function useHudControlsDockPin(active: boolean, onCollapse: () => void) {
    const pin = useContext(HudControlsDockContext)?.pin;
    const onCollapseRef = useRef(onCollapse);
    useLayoutEffect(() => {
        onCollapseRef.current = onCollapse;
    });
    // A layout effect, so the row is out before the pop-up measures its button.
    useLayoutEffect(() => {
        if (!active || !pin) {
            return;
        }

        return pin(() => onCollapseRef.current());
    }, [active, pin]);
}

/**
 * The bottom-left row of cream medallions. On phones it folds behind a gear
 * medallion: the buttons pop out of the gear one after another and slide
 * back into it, so the row never runs under Suncokret. From the tablet
 * breakpoint up the row always shows and the gear is hidden.
 */
export function HudControlsDock({ children }: { children: ReactNode }) {
    const dock = useContext(HudControlsDockContext);
    const groupId = useId();
    const groupRef = useRef<HTMLDivElement>(null);
    // A touch press outside an open pop-up closes it, and with it the row,
    // before the click lands: the click must act on the row as it was.
    const openAtPress = useRef<boolean | null>(null);
    const open = dock ? dock.open : true;

    // Number the buttons for the stagger. They live in their own components,
    // and some come and go, so count them on every render, before the row
    // moves.
    useLayoutEffect(() => {
        const group = groupRef.current;
        if (!group) {
            return;
        }

        const controls =
            group.querySelectorAll<HTMLElement>('[data-hud-control]');
        controls.forEach((control, index) => {
            control.style.setProperty('--hud-control-index', index.toString());
        });
        group.style.setProperty(
            '--hud-control-count',
            controls.length.toString(),
        );
    });

    return (
        <div className={styles.dock}>
            {dock && (
                <HudControlButton
                    active={open}
                    aria-controls={groupId}
                    aria-expanded={open}
                    className={styles.toggle}
                    data-hud-controls-toggle
                    icon={<GameSettingsIcon />}
                    label={open ? 'Sakrij gumbe' : 'Prikaži gumbe'}
                    onClick={() => {
                        const wasOpen = openAtPress.current ?? open;
                        openAtPress.current = null;
                        dock.toggle(wasOpen);
                    }}
                    onPointerCancel={() => {
                        openAtPress.current = null;
                    }}
                    onPointerDown={() => {
                        openAtPress.current = open;
                    }}
                />
            )}
            <div
                className={styles.group}
                data-hud-controls-group
                data-instant={dock?.pinnedOnly ? 'true' : undefined}
                data-open={open ? 'true' : 'false'}
                id={groupId}
                ref={groupRef}
            >
                {children}
            </div>
        </div>
    );
}
