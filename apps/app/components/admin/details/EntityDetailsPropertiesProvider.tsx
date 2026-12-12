'use client';

import {
    type PropsWithChildren,
    useCallback,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import { EntityDetailsPropertiesContext } from './EntityDetailsPropertiesContext';

const entityDetailsPropertiesStorageKey =
    'gredice.entityDetails.propertiesPanel';

const desktopQuery = '(min-width: 1024px)';

function subscribe(onChange: () => void) {
    const media = window.matchMedia(desktopQuery);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}

export function EntityDetailsPropertiesProvider({
    children,
}: PropsWithChildren) {
    const isDesktop = useSyncExternalStore(
        subscribe,
        () => window.matchMedia(desktopQuery).matches,
        () => true,
    );
    const [triggerSlot, setTriggerSlot] = useState<HTMLSpanElement | null>(
        null,
    );
    const [isOpen, setIsOpen] = useState(true);
    const [hasLoadedPreference, setHasLoadedPreference] = useState(false);

    useEffect(() => {
        try {
            const storedValue = window.localStorage.getItem(
                entityDetailsPropertiesStorageKey,
            );

            if (storedValue === 'closed') {
                setIsOpen(false);
            } else if (storedValue === 'open') {
                setIsOpen(true);
            }
        } catch {
            // Local storage is an enhancement; keep the default open state.
        } finally {
            setHasLoadedPreference(true);
        }
    }, []);

    useEffect(() => {
        if (!hasLoadedPreference || !isDesktop) {
            return;
        }

        try {
            window.localStorage.setItem(
                entityDetailsPropertiesStorageKey,
                isOpen ? 'open' : 'closed',
            );
        } catch {
            // Ignore persistence failures and leave the panel usable.
        }
    }, [hasLoadedPreference, isDesktop, isOpen]);

    useEffect(() => {
        if (!isDesktop || !isOpen) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.defaultPrevented ||
                (event.target instanceof Element &&
                    event.target.closest(
                        '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
                    ))
            ) {
                return;
            }

            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isDesktop, isOpen]);

    const toggle = useCallback(() => {
        setIsOpen((current) => !current);
    }, []);

    const contextValue = useMemo(
        () => ({
            isDesktop,
            triggerSlot,
            setTriggerSlot,
            isOpen,
            toggle,
        }),
        [isDesktop, isOpen, toggle, triggerSlot],
    );

    return (
        <EntityDetailsPropertiesContext.Provider value={contextValue}>
            {children}
        </EntityDetailsPropertiesContext.Provider>
    );
}
