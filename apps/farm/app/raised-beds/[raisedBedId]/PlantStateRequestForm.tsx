'use client';

import type { RaisedBedObservationTarget } from '@gredice/js/operations';
import { getImageObservablePlantStatusTargets } from '@gredice/js/plants';
import type { SelectedRaisedBedPlantingTaskCommandIdentity } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { GamePlantStatusIcon } from '@gredice/ui/GameIcons';
import { ArrowLeft, Hourglass, Send, Sprout } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { useActionState, useEffect, useState } from 'react';
import { BedDisclosure } from '../BedDisclosure';
import { plantStatusLabel } from '../plantPresentation';
import {
    type PlantStateRequestActionState,
    requestPlantStateChangeAction,
} from './actions';
import { getPlantFieldStatusChangeGroups } from './plantStatusOptions';

export function PlantStateRequestForm({
    raisedBedId,
    positionIndex,
    currentStatus,
    pendingRequestedStatus,
    selectedIdentity,
    legacyTarget,
    context,
}: {
    selectedIdentity?: SelectedRaisedBedPlantingTaskCommandIdentity;
    legacyTarget?: Extract<RaisedBedObservationTarget, { kind: 'field' }>;
    raisedBedId: number;
    positionIndex: number;
    currentStatus?: string | null;
    pendingRequestedStatus?: string | null;
    context?: string;
}) {
    const [open, setOpen] = useState(false);
    const [selection, setSelection] = useState('');
    const [state, formAction, isPending] = useActionState<
        PlantStateRequestActionState,
        FormData
    >(requestPlantStateChangeAction, null);
    const groups = getPlantFieldStatusChangeGroups(currentStatus)
        .map((group) => ({
            ...group,
            statuses: selectedIdentity
                ? group.statuses.filter((status) =>
                      getImageObservablePlantStatusTargets(
                          currentStatus,
                      ).includes(status),
                  )
                : group.statuses,
        }))
        .filter((group) => group.statuses.length > 0);
    useEffect(() => {
        if (state?.success) setOpen(false);
    }, [state]);
    const requested =
        pendingRequestedStatus ?? (state?.success ? selection : null);
    if (requested) {
        return (
            <p
                role="status"
                className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-100"
            >
                <Hourglass className="size-4 shrink-0" aria-hidden />
                Zatražena promjena · {plantStatusLabel(requested)}
            </p>
        );
    }
    if (!currentStatus || !groups.length) return null;
    const validSelection = groups.some((group) =>
        group.statuses.includes(selection),
    );
    return (
        <Modal
            title="Promjena stanja"
            open={open}
            onOpenChange={setOpen}
            dismissible={!isPending}
            hideClose
            trigger={
                <Button
                    variant="outlined"
                    size="lg"
                    className="h-auto min-h-11 w-full whitespace-normal rounded-xl bg-card px-2 text-sm"
                    startDecorator={
                        <Sprout className="size-4 shrink-0" aria-hidden />
                    }
                >
                    Zatraži promjenu stanja
                </Button>
            }
        >
            <form
                action={formAction}
                aria-busy={isPending}
                className="min-w-0 space-y-4"
            >
                <input type="hidden" name="raisedBedId" value={raisedBedId} />
                <input
                    type="hidden"
                    name="positionIndex"
                    value={positionIndex}
                />
                {selectedIdentity && (
                    <>
                        <input
                            type="hidden"
                            name="plantingId"
                            value={selectedIdentity.plantingId}
                        />
                        <input
                            type="hidden"
                            name="expectedLifecycleVersionEventId"
                            value={
                                selectedIdentity.expectedLifecycleVersionEventId
                            }
                        />
                        <input
                            type="hidden"
                            name="expectedPlantSortId"
                            value={selectedIdentity.expectedPlantSortId}
                        />
                    </>
                )}
                {legacyTarget && (
                    <>
                        <input
                            type="hidden"
                            name="plantCycleEventId"
                            value={legacyTarget.plantCycleEventId}
                        />
                        <input
                            type="hidden"
                            name="expectedPlantSortId"
                            value={legacyTarget.expectedPlantSortId}
                        />
                        <input
                            type="hidden"
                            name="expectedStatus"
                            value={currentStatus}
                        />
                    </>
                )}
                <div className="-ml-2 flex items-center gap-2">
                    <button
                        type="button"
                        className="farm-icon-action"
                        aria-label="Natrag"
                        disabled={isPending}
                        onClick={() => setOpen(false)}
                    >
                        <ArrowLeft className="size-5" aria-hidden />
                    </button>
                    <h2 className="farm-dialog-title">Promjena stanja</h2>
                </div>
                <div className="farm-panel space-y-1 p-3 text-sm [overflow-wrap:anywhere]">
                    {context && <p className="font-semibold">{context}</p>}
                    <p className="flex items-center gap-2 text-muted-foreground">
                        <GamePlantStatusIcon
                            status={currentStatus}
                            className="size-5 shrink-0"
                            aria-hidden
                        />
                        {plantStatusLabel(currentStatus)}
                    </p>
                </div>
                <fieldset disabled={isPending} className="min-w-0 space-y-3">
                    <legend className="farm-section-title mb-2">
                        Novo stanje
                    </legend>
                    {groups.map((group, index) => {
                        const choices = (
                            <div
                                key={group.label}
                                className={
                                    index === 0
                                        ? 'farm-list'
                                        : 'divide-y border-t'
                                }
                            >
                                {group.statuses.map((status) => (
                                    <label
                                        key={status}
                                        className="flex min-h-12 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-muted/60 has-checked:bg-primary/10 dark:hover:bg-field"
                                    >
                                        <input
                                            type="radio"
                                            className="size-5 shrink-0 accent-primary"
                                            name="status"
                                            value={status}
                                            checked={selection === status}
                                            onChange={() =>
                                                setSelection(status)
                                            }
                                            required
                                        />
                                        <GamePlantStatusIcon
                                            status={status}
                                            className="size-6 shrink-0"
                                            aria-hidden
                                        />
                                        {plantStatusLabel(status)}
                                    </label>
                                ))}
                            </div>
                        );
                        return index === 0 ? (
                            choices
                        ) : (
                            <BedDisclosure
                                key={group.label}
                                title={group.label}
                            >
                                {choices}
                            </BedDisclosure>
                        );
                    })}
                </fieldset>
                <div className="sticky bottom-0 space-y-2 border-t bg-background pt-2 pb-1">
                    {state?.message && !state.success && (
                        <p
                            role="alert"
                            className="text-sm text-red-800 dark:text-red-200"
                        >
                            {state.message}
                        </p>
                    )}
                    <Button
                        size="lg"
                        className="w-full rounded-xl"
                        type="submit"
                        disabled={!validSelection || isPending}
                        loading={isPending}
                        startDecorator={<Send className="size-4" aria-hidden />}
                    >
                        Pošalji zahtjev
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
