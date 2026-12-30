'use client';

import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import { Stack } from '@gredice/ui/Stack';
import { useState } from 'react';
import { DeliveryRequestStatusChip } from '../components/DeliveryRequestStatusChip';
import { progressDeliveryRequestGroupStatusAction } from './actions';
import {
    getNextDeliveryRequestStatus,
    nextStatusNotifiesCustomer,
} from './DeliveryRequestStatusFlow';
import type { DeliveryRequestActionData } from './DeliveryRequestTypes';
import type { GroupOutcome } from './progressDeliveryRequestGroup';

const outcomes = {
    applied: 'Uspješno promijenjeno',
    reconciled: 'Zahtjev je već u predloženom statusu',
    ineligible: 'Preskočeno jer nema sljedećeg statusa',
    missing: 'Preskočeno jer zahtjev više nije dostupan',
    changed: 'Preskočeno zbog promjene statusa',
    moved: 'Preskočeno zbog promjene termina',
    failed: 'Promjena nije uspjela. Pokušajte ponovno.',
    unknown: 'Ishod nije poznat. Provjerite status prije ponavljanja.',
};

const priority = ['ready', 'preparing', 'confirmed', 'pending'];
function sortOrder(state: string) {
    const index = priority.indexOf(state);
    return index < 0 ? priority.length : index;
}

export function DeliveryGroupReviewModal({
    title,
    requests,
    onClose,
}: {
    title: string;
    requests: DeliveryRequestActionData[];
    onClose: () => void;
}) {
    const [results, setResults] = useState<Map<string, GroupOutcome>>();
    const [pending, setPending] = useState(false);
    const [notificationFailed, setNotificationFailed] = useState(false);
    const rows = [...requests].sort(
        (a, b) => sortOrder(a.state) - sortOrder(b.state),
    );
    const eligible = rows.filter((row) =>
        getNextDeliveryRequestStatus(row.state),
    );
    const unknown = rows.filter(
        (row) => results?.get(row.id)?.result === 'unknown',
    );
    const failed = rows.filter(
        (row) => results?.get(row.id)?.result === 'failed',
    );
    const completed = rows.filter((row) =>
        ['applied', 'reconciled'].includes(results?.get(row.id)?.result ?? ''),
    );
    const targets = !results ? rows : unknown.length ? unknown : failed;
    // "Provjeri status" only reads, so it messages nobody.
    const notifiesCustomer =
        !unknown.length && targets.some(nextStatusNotifiesCustomer);

    async function submit() {
        if (pending) return;
        setPending(true);
        const updated = new Map(results);
        const reviewed = targets.map(({ id, state, slot }) => ({
            id,
            state,
            slotId: slot?.id ?? null,
        }));
        try {
            const response = await progressDeliveryRequestGroupStatusAction(
                reviewed,
                unknown.length ? 'reconcile' : 'apply',
            );
            for (const result of response.outcomes)
                updated.set(result.id, result);
            if (response.notificationFailed) setNotificationFailed(true);
        } catch {
            for (const { id, state } of reviewed) {
                updated.set(id, {
                    id,
                    result: getNextDeliveryRequestStatus(state)
                        ? 'unknown'
                        : 'ineligible',
                });
            }
        } finally {
            setResults(updated);
            setPending(false);
        }
    }

    return (
        <Modal
            title={results ? 'Rezultati promjena' : 'Pregled promjena'}
            description={title}
            open
            dismissible={!pending}
            onOpenChange={(open) => {
                if (!open && !pending) onClose();
            }}
        >
            <Stack spacing={3}>
                <p className="text-sm" role="status">
                    {results
                        ? `U predloženom statusu · ${completed.length} od ${eligible.length}`
                        : `Za promjenu · ${eligible.length} od ${rows.length}`}
                </p>
                <ul className="divide-y overflow-y-auto max-h-[50dvh]">
                    {rows.map(({ id, operationId, state }) => {
                        const next = getNextDeliveryRequestStatus(state);
                        const result = results?.get(id);
                        return (
                            <li key={id} className="space-y-1 py-2 text-sm">
                                <p className="font-medium">
                                    Zahtjev {id.slice(0, 8)} · Radnja #
                                    {operationId}
                                </p>
                                <div className="flex flex-wrap gap-2 items-center">
                                    <DeliveryRequestStatusChip
                                        size="sm"
                                        status={state}
                                    />
                                    {next &&
                                        (!results ||
                                            (result?.currentState &&
                                                result.currentState !==
                                                    state)) && (
                                            <>
                                                <span aria-hidden>→</span>
                                                <DeliveryRequestStatusChip
                                                    size="sm"
                                                    status={
                                                        result?.currentState ??
                                                        next
                                                    }
                                                />
                                            </>
                                        )}
                                </div>
                                {(result || !next) && (
                                    <p
                                        className={
                                            result?.result === 'unknown' ||
                                            result?.result === 'failed'
                                                ? 'text-red-600'
                                                : 'text-muted-foreground'
                                        }
                                    >
                                        {
                                            outcomes[
                                                result?.result ?? 'ineligible'
                                            ]
                                        }
                                    </p>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {notificationFailed && (
                    <p role="alert" className="text-sm text-red-600">
                        Obavijest za tim nije poslana. Statusi zahtjeva ostaju
                        spremljeni.
                    </p>
                )}
                {notifiesCustomer && (
                    <p className="text-sm">Kupac će dobiti obavijest.</p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        variant="plain"
                        color="neutral"
                        disabled={pending}
                        onClick={onClose}
                    >
                        {results ? 'Zatvori' : 'Odustani'}
                    </Button>
                    {targets.length > 0 && (
                        <Button
                            disabled={pending}
                            loading={pending}
                            onClick={submit}
                        >
                            {!results
                                ? `Potvrdi promjene (${eligible.length})`
                                : unknown.length
                                  ? 'Provjeri status'
                                  : 'Ponovi neuspjele'}
                        </Button>
                    )}
                </div>
            </Stack>
        </Modal>
    );
}
