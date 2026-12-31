import { getNewYearCelebrationPhase } from '@gredice/js/newYear';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useGameFlags } from '../../GameFlagsContext';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useGameState } from '../../useGameState';
import { useNewYearAttemptWaiting } from './newYearAttempt';
import {
    getNewYearStatus,
    isNewYearRequestRefused,
    newYearStatusKey,
} from './newYearRequests';
import { useNewYearPhase } from './useNewYearPhase';

const askAgainMs = 5_000;
const askAgainAfterErrorMs = 60_000;
/** How far a device clock may run ahead and still reach the server. */
const fastClockMs = 24 * 60 * 60_000;

/**
 * Whether this garden offers the New Year show, and which one.
 *
 * The server says whether the show is open, and its clock is followed from
 * the first answer on, so a wrong device clock neither opens nor closes it.
 * Without an answer nothing shows, unless the flag asks for a rehearsal.
 */
export function useNewYearCelebration(enabled = true) {
    const flagged = useGameFlags().enableNewYearFireworksFlag === true;
    const online = useGameState(
        (state) =>
            state.authenticatedGardenQueriesEnabled &&
            !state.isMock &&
            state.localSandboxStorageKey === null,
    );
    const user = useCurrentUser(enabled && online);
    // Somebody whose data could not be refreshed is still signed in.
    const userId = enabled && online ? (user.data?.id ?? null) : null;
    const devicePhase = useNewYearPhase();
    const isLongOver = useNewYearPhase(-fastClockMs) === 'closed';
    const query = useQuery({
        queryKey: newYearStatusKey(userId),
        queryFn: ({ signal }) => getNewYearStatus(signal),
        // Also before the opening, to know the server's clock by then, and
        // for a day after the end, which a fast clock reaches too early.
        enabled: userId !== null && (flagged || !isLongOver),
        retry: (failures, error) =>
            failures < 3 && !isNewYearRequestRefused(error),
        staleTime: 30_000,
        refetchInterval: ({ state }) =>
            state.status === 'error' ? askAgainAfterErrorMs : false,
        refetchOnReconnect: 'always',
    });
    const status = isNewYearRequestRefused(query.error)
        ? undefined
        : query.data;

    // Ask again as soon as the server's clock passes the opening or the end,
    // and keep asking when that answer still came from just before it.
    const phase = useNewYearPhase(status?.clockOffset);
    const answeredPhase = status
        ? getNewYearCelebrationPhase(Date.parse(status.serverTime))
        : phase;
    const { refetch } = query;
    useEffect(() => {
        if (answeredPhase === phase) return;
        const ask = () => void refetch({ cancelRefetch: false });
        ask();
        const intervalId = window.setInterval(ask, askAgainMs);
        return () => window.clearInterval(intervalId);
    }, [answeredPhase, phase, refetch]);

    const attemptWaiting = useNewYearAttemptWaiting(userId);
    const open = status?.open === true && phase !== 'closed';
    const answered = Boolean(status) || query.isError;
    const rehearsal = !online || (status ? !open : devicePhase !== 'open');

    return {
        /** Whether the garden shows the entry. */
        visible:
            enabled &&
            (online
                ? userId !== null && (open || (flagged && answered))
                : flagged),
        /** A test run: it can be repeated and is not recorded. */
        rehearsal,
        /** The one show was used up. The recap can still be opened. */
        used:
            !rehearsal &&
            !attemptWaiting &&
            Boolean(status && status.startedAt !== null),
        userId,
    };
}
