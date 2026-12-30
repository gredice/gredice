'use client';

import {
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useState,
    useSyncExternalStore,
} from 'react';
import { useUnsavedChangesGuard } from '../../../components/shared/useUnsavedChangesGuard';
import { createRecordSaveQueue, type SendRecord } from './recordSaveQueue';

export type RecordSaveStatus =
    | 'saved'
    | 'unsaved'
    | 'saving'
    | 'failed'
    | 'conflict';

/**
 * Automatic and manual saves of one open record. They run one after another
 * and stop when somebody else changes the record, see `recordSaveQueue.ts`.
 */
export function useRecordSaves({
    autosave,
    delay,
    snapshot,
    version,
}: {
    /** Takes the content as it is now. Left out while nothing saves by itself. */
    autosave?: () => SendRecord | null;
    /** Milliseconds without a change before an automatic save. */
    delay: number;
    /** Text that is different after every change of the content. */
    snapshot: string;
    /** `updatedAt` of the record this page shows, or `null` for a new one. */
    version: string | null;
}) {
    const [queue] = useState(() =>
        createRecordSaveQueue({ snapshot, version }),
    );
    const state = useSyncExternalStore(
        queue.subscribe,
        queue.getState,
        queue.getState,
    );
    const { failure, hasConflict, isSaving, savedSnapshot, sendingSnapshot } =
        state;
    // Text taken back while its save runs has to replace what that save stores.
    const isUnsaved =
        snapshot !== savedSnapshot ||
        (sendingSnapshot !== null && snapshot !== sendingSnapshot);
    const isStuck = hasConflict || failure !== null;
    const hasFailed = isUnsaved && failure?.snapshot === snapshot;
    const isDue = Boolean(autosave) && isUnsaved && !hasConflict;
    /** Not confirmed yet, but nothing stands in its way. */
    const isOnItsWay = isDue && !isStuck;

    useEffect(() => {
        if (version) {
            queue.receive(version);
        }
    }, [queue, version]);

    // A save that waits behind another one may carry text taken back since.
    useEffect(() => {
        if (!isUnsaved) {
            queue.dropWaiting();
        }
    }, [isUnsaved, queue]);

    const saveNow = useEffectEvent((snapshot: string) => {
        const send = autosave?.();
        if (send) {
            void queue.save({ isAutomatic: true, send, snapshot });
        }
    });
    // Each change starts the timer again, so a failed save is only repeated
    // after the next change.
    useEffect(() => {
        if (!isDue) {
            return;
        }

        const timer = window.setTimeout(() => saveNow(snapshot), delay);
        return () => window.clearTimeout(timer);
    }, [delay, isDue, snapshot]);

    // Inside the admin the queue goes on without the editor, so a link only has
    // to send what still waits for the timer. A closed tab takes it all along.
    const saveOnLeaving = useEffectEvent(() => {
        if (isOnItsWay) {
            saveNow(snapshot);
        }
    });
    // The cleanup of `useEffect` comes too late to read the form.
    useLayoutEffect(() => () => saveOnLeaving(), []);
    useUnsavedChangesGuard(isOnItsWay, { isSafePath: () => true });

    function currentStatus(): RecordSaveStatus {
        if (hasConflict) return 'conflict';
        if (isSaving) return 'saving';
        if (!isUnsaved) return 'saved';
        return hasFailed ? 'failed' : 'unsaved';
    }

    return {
        /** Why the last automatic save failed. */
        errors: failure?.errors ?? [],
        hasConflict,
        /** Automatic saving does not get through, so leaving can lose work. */
        isStuck,
        isUnsaved,
        save: queue.save,
        status: currentStatus(),
        version: state.version,
    };
}
