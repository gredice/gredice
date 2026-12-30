'use client';

import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
} from 'react';

export type GameAnalyticsProperties = Record<
    string,
    boolean | null | number | string | undefined
>;

type GameAnalyticsCapture = (
    eventName: string,
    properties?: GameAnalyticsProperties,
) => void;

const noopCapture: GameAnalyticsCapture = () => undefined;

const GameAnalyticsContext = createContext<GameAnalyticsCapture>(noopCapture);

// Keep catalog identifiers and performance metrics. Names and row IDs for
// player-owned data can identify a deleted account, even on anonymous clients.
function isPrivateProperty(eventName: string, key: string) {
    const field = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
    return (
        /(?:^|_)(account|user|owner|profile|garden|raised_bed)_(ids?|name)$/.test(
            field,
        ) ||
        /(?:^|_)(block|notification|cart_item)_ids?$/.test(field) ||
        /(?:^|_)(username|display_name|email|email_address|distinct_id)$/.test(
            field,
        ) ||
        (eventName.startsWith('game_cart_') && field === 'item_id')
    );
}

function sanitizeProperties(
    eventName: string,
    properties?: GameAnalyticsProperties,
) {
    if (!properties) {
        return undefined;
    }

    const entries = Object.entries(properties).filter(
        ([key, value]) =>
            value !== undefined && !isPrivateProperty(eventName, key),
    );

    return entries.length ? Object.fromEntries(entries) : undefined;
}

export function GameAnalyticsProvider({
    capture,
    children,
}: PropsWithChildren<{ capture: GameAnalyticsCapture }>) {
    return (
        <GameAnalyticsContext.Provider value={capture}>
            {children}
        </GameAnalyticsContext.Provider>
    );
}

export function useGameAnalytics() {
    const capture = useContext(GameAnalyticsContext);

    const track = useCallback(
        (eventName: string, properties?: GameAnalyticsProperties) => {
            capture(eventName, sanitizeProperties(eventName, properties));
        },
        [capture],
    );

    return {
        track,
    };
}
