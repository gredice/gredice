/** What one save reports back. `updatedAt` is the version it wrote. */
export type RecordSaveResult =
    | { status: 'saved'; updatedAt: string }
    | { status: 'conflict' }
    | { status: 'failed'; errors: string[] };

export type SendRecord = (version: string | null) => Promise<RecordSaveResult>;

export type RecordSave = {
    /**
     * Called when it is this save's turn, with the version known by then.
     *
     * When the answer gets lost, it can be called again with the same version,
     * to ask whether the save was stored. So what follows a save that worked
     * belongs in here, and must be safe to do twice.
     */
    send: SendRecord;
    /** The content it carries. Left out when only the status changes. */
    snapshot?: string;
    /** A newer automatic save replaces one that still waits. */
    isAutomatic?: boolean;
};

export type RecordSaveState = {
    /** `updatedAt` of the record this tab loaded or saved last. */
    version: string | null;
    /**
     * The content of the last save that worked. `null` when a later one got no
     * answer, because then nobody knows what is stored.
     */
    savedSnapshot: string | null;
    /** The content of the save that runs now, which may soon be stored. */
    sendingSnapshot: string | null;
    /** The last automatic save that failed, until the content is saved. */
    failure: { snapshot?: string; errors: string[] } | null;
    /** Somebody else changed the record, so this tab must not save any more. */
    hasConflict: boolean;
    isSaving: boolean;
};

const unansweredErrors = {
    automatic:
        'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu. Spremanje se ponavlja uz sljedeću izmjenu.',
    manual: 'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu pa pokušaj ponovno.',
};

/**
 * Sends the saves of one open record one after another. Each carries the
 * version the last one wrote, so a tab never conflicts with itself and the
 * server can refuse a save that would overwrite somebody else.
 */
export function createRecordSaveQueue({
    snapshot,
    version,
}: {
    snapshot: string;
    version: string | null;
}) {
    let state: RecordSaveState = {
        version,
        savedSnapshot: snapshot,
        sendingSnapshot: null,
        failure: null,
        hasConflict: false,
        isSaving: false,
    };
    const listeners = new Set<() => void>();
    const ownVersions = new Set([version]);
    let refreshedVersions: string[] = [];
    /** Saves without an answer, oldest first. One of them may be stored. */
    let unanswered: RecordSave[] = [];
    let newestAutomatic: RecordSave | undefined;
    let unfinished = 0;
    let last: Promise<unknown> = Promise.resolve();

    function update(changes: Partial<RecordSaveState>) {
        state = { ...state, ...changes };
        for (const listener of listeners) {
            listener();
        }
    }

    function checkRefreshedVersions() {
        // A save without an answer can have written an unknown version. The
        // next save finds out.
        if (
            unanswered.length === 0 &&
            refreshedVersions.some((version) => !ownVersions.has(version))
        ) {
            update({ hasConflict: true });
        }
        refreshedVersions = [];
    }

    /** Gives `null` when no answer came. */
    async function send(next: RecordSave) {
        try {
            return await next.send(state.version);
        } catch (error) {
            // Next.js follows a redirect by itself, so only the state is left.
            console.error('Saving a record failed:', error);
            return null;
        }
    }

    function accept({ snapshot }: RecordSave, version: string) {
        ownVersions.add(version);
        // With a newer version, none of these can be written any more. A save
        // that changed nothing keeps the version, so they still can.
        if (version !== state.version) {
            unanswered = [];
        }
        update({
            version,
            ...(snapshot === undefined
                ? {}
                : { savedSnapshot: snapshot, failure: null }),
        });
    }

    function fail(
        { isAutomatic, snapshot }: RecordSave,
        errors = [
            isAutomatic ? unansweredErrors.automatic : unansweredErrors.manual,
        ],
    ): RecordSaveResult {
        if (isAutomatic) {
            update({ failure: { snapshot, errors } });
        }
        return { status: 'failed', errors };
    }

    /**
     * After a conflict: looks for the save without an answer that was stored
     * after all. The refused version cannot write any more, so this only asks.
     */
    async function findStored() {
        for (const save of unanswered) {
            const result = await send(save);
            if (!result) {
                return 'unknown';
            }
            if (result.status === 'saved') {
                const { failure } = state;
                accept(save, result.updatedAt);
                // Text whose save failed later is still not stored.
                if (failure && failure.snapshot !== save.snapshot) {
                    update({ failure });
                }
                unanswered = [];
                return 'found';
            }
        }
        return 'none';
    }

    async function run(next: RecordSave): Promise<RecordSaveResult | null> {
        if (state.hasConflict) {
            return { status: 'conflict' };
        }
        if (
            next.isAutomatic &&
            (next !== newestAutomatic || next.snapshot === state.savedSnapshot)
        ) {
            return null;
        }

        update({ sendingSnapshot: next.snapshot ?? null });
        const result = await send(next);
        if (!result) {
            unanswered.push(next);
            if (next.snapshot !== undefined) {
                update({ savedSnapshot: null });
            }
            return fail(next);
        }
        if (result.status === 'failed') {
            return fail(next, result.errors);
        }
        if (result.status === 'saved') {
            accept(next, result.updatedAt);
            return result;
        }

        const stored = await findStored();
        if (stored === 'found') {
            return run(next);
        }
        if (stored === 'unknown') {
            return fail(next);
        }
        update({ hasConflict: true });
        return result;
    }

    /** Gives `null` when another save made this one unnecessary. */
    function save(next: RecordSave) {
        if (next.isAutomatic) {
            newestAutomatic = next;
        }
        unfinished += 1;
        update({ isSaving: true });

        const result = last
            .then(() => run(next))
            .finally(() => {
                unfinished -= 1;
                update({ isSaving: unfinished > 0, sendingSnapshot: null });
                if (unfinished === 0) {
                    checkRefreshedVersions();
                }
            });
        last = result;
        return result;
    }

    /**
     * A refresh of the page brought this version while the form keeps the text
     * it had. A version this tab did not write belongs to somebody else.
     */
    function receive(version: string) {
        refreshedVersions.push(version);
        if (!state.isSaving) {
            checkRefreshedVersions();
        }
    }

    /** For text that was taken back before its automatic save began. */
    function dropWaiting() {
        newestAutomatic = undefined;
    }

    return {
        dropWaiting,
        getState: () => state,
        receive,
        save,
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
