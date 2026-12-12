'use client';

import { Alert } from '@gredice/ui/Alert';
import { Chip } from '@gredice/ui/Chip';
import { useEffect, useState } from 'react';
import {
    type OperationCompletionSyncContextValue,
    type OperationCompletionSyncPublicItem,
    useOperationCompletionSync,
} from '../../components/offline/OperationCompletionSyncContext';
import { useFarmOnline } from '../../components/offline/useFarmOnline';
import { OperationCompletionReviewRow } from './OperationCompletionReviewRow';
import type { SyncTask } from './syncTasks';

export type ReviewRow = {
    task?: SyncTask;
    item?: OperationCompletionSyncPublicItem;
    operationId: number;
    timestamp: number | null;
    status: string;
    color: 'neutral' | 'warning' | 'info' | 'success' | 'error';
};

function localStatus(
    item: OperationCompletionSyncPublicItem,
): Pick<ReviewRow, 'status' | 'color'> {
    if (item.state === 'failed')
        return {
            status: item.retryable
                ? 'Slanje nije uspjelo'
                : 'Potrebna je provjera',
            color: 'error',
        };
    if (item.state === 'syncing') return { status: 'Šalje se', color: 'info' };
    return { status: 'Čeka slanje', color: 'warning' };
}

function receivedRow(
    task: SyncTask | undefined,
    item?: OperationCompletionSyncPublicItem,
): ReviewRow {
    const state =
        task?.state === 'actionable' && item?.serverState
            ? item.serverState
            : (task?.state ?? item?.serverState);
    const verified = state === 'completed';
    return {
        item,
        task,
        operationId: item?.operationId ?? task?.operationId ?? 0,
        timestamp: task?.timestamp ?? item?.createdAt ?? null,
        color: verified ? 'success' : state === 'blocked' ? 'warning' : 'info',
        status: verified
            ? 'Potvrđeno'
            : state === 'blocked'
              ? 'Prepreka prijavljena'
              : state === 'pendingVerification'
                ? 'Čeka potvrdu'
                : 'Primljeno',
    };
}

type DraftReader = NonNullable<
    OperationCompletionSyncContextValue['readDrafts']
>;

export function OperationCompletionReview({
    tasks = [],
    owner,
}: {
    tasks?: SyncTask[];
    owner?: OperationCompletionSyncContextValue['owner'];
}) {
    const sync = useOperationCompletionSync();
    const online = useFarmOnline();
    const [discardKey, setDiscardKey] = useState<string | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [error, setError] = useState(false);
    const [draftState, setDraftState] = useState<{
        reader: DraftReader;
        drafts: Awaited<ReturnType<DraftReader>>;
    }>();
    const readDrafts = sync?.readDrafts;
    useEffect(() => {
        if (!readDrafts) return;
        let active = true;
        const refresh = async () => {
            const drafts = await readDrafts();
            if (active) setDraftState({ reader: readDrafts, drafts });
        };
        void refresh();
        window.addEventListener('focus', refresh);
        return () => {
            active = false;
            window.removeEventListener('focus', refresh);
        };
    }, [readDrafts]);

    if (
        !sync ||
        (owner &&
            (owner.userId !== sync.owner?.userId ||
                owner.accountId !== sync.owner?.accountId)) ||
        (!readDrafts &&
            sync.mode === 'off' &&
            !sync.items.length &&
            !tasks.length &&
            sync.isStorageAvailable)
    )
        return null;
    const byId = new Map(tasks.map((task) => [task.operationId, task]));
    const local: ReviewRow[] = [];
    const received = new Map<number, ReviewRow>();
    for (const task of tasks) {
        if (task.showReceipt) received.set(task.operationId, receivedRow(task));
    }
    for (const item of sync.items) {
        const task = byId.get(item.operationId);
        if (item.state === 'server_confirmed') {
            received.set(item.operationId, receivedRow(task, item));
        } else {
            local.push({
                task,
                item,
                operationId: item.operationId,
                timestamp: item.createdAt,
                ...localStatus(item),
            });
        }
    }
    const drafts =
        draftState && draftState.reader === readDrafts ? draftState.drafts : [];
    for (const draft of drafts ?? []) {
        if (sync.items.some((item) => item.operationId === draft.operationId))
            continue;
        local.push({
            task: byId.get(draft.operationId),
            operationId: draft.operationId,
            timestamp: draft.updatedAt,
            status: 'Skica',
            color: 'neutral',
        });
    }
    const receivedRows = [...received.values()].sort(
        (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0),
    );
    const groups = [
        {
            title: 'Na ovom uređaju',
            rows: local,
            empty: 'Nema radnji koje čekaju slanje.',
        },
        {
            title: 'Primljeno na farmi',
            rows: receivedRows.filter((row) => row.color !== 'success'),
            empty: 'Nema novih predaja.',
        },
        {
            title: 'Potvrđeno',
            rows: receivedRows.filter((row) => row.color === 'success'),
            empty: 'Nema novih potvrda.',
        },
    ];

    async function run(key: string, action: 'retry' | 'discard') {
        if (!sync || busyKey) return;
        setBusyKey(key);
        setError(false);
        try {
            if (action === 'retry') await sync.retry(key);
            else if (await sync.discard(key)) setDiscardKey(null);
            else setError(true);
        } catch {
            setError(true);
        } finally {
            setBusyKey(null);
        }
    }

    return (
        <div id="sinkronizacija-radnji" className="space-y-4">
            {(!sync.isStorageAvailable || drafts === null) && (
                <Alert color="warning" role="status">
                    Lokalna pohrana trenutačno nije dostupna. Ne zatvaraj unos
                    koji još nisi poslao.
                </Alert>
            )}
            {sync.mode === 'off' &&
            sync.items.some((item) => item.state !== 'server_confirmed') ? (
                <Alert color="warning" role="status">
                    Automatsko slanje je pauzirano. Lokalni unosi ostaju na
                    uređaju i vidljivi su za oporavak.
                </Alert>
            ) : !online ? (
                <Alert color="warning" role="status">
                    Bez internetske veze. Slanje će se nastaviti kad Farma bude
                    otvorena i spojena.
                </Alert>
            ) : null}
            {error && (
                <Alert role="alert" color="danger">
                    Promjena nije uspjela. Provjeri stanje i pokušaj ponovno.
                </Alert>
            )}
            <div className="grid items-start gap-5 min-[960px]:grid-cols-2">
                {groups.map(({ title, rows, empty }, index) => (
                    <section
                        key={title}
                        className={
                            index === 0
                                ? 'min-w-0 space-y-3 min-[960px]:row-span-2'
                                : 'min-w-0 space-y-3'
                        }
                    >
                        <h2 className="farm-section-title flex items-center justify-between gap-2">
                            {title}
                            <Chip size="sm" color="neutral" variant="soft">
                                {rows.length}
                            </Chip>
                        </h2>
                        {rows.length === 0 ? (
                            <p className="farm-empty">{empty}</p>
                        ) : (
                            <div className="farm-list">
                                {rows.map((row) => (
                                    <OperationCompletionReviewRow
                                        key={row.item?.key ?? row.operationId}
                                        row={row}
                                        busyKey={busyKey}
                                        discardKey={discardKey}
                                        setDiscardKey={setDiscardKey}
                                        allowRetry={
                                            sync.mode !== 'off' && online
                                        }
                                        run={run}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                ))}
            </div>
        </div>
    );
}
