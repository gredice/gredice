'use client';

import { Calendar, Check } from '@gredice/ui/icons';
import { TimeRange } from '@gredice/ui/LocalDateTime';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useMemo, useState } from 'react';
import { TimeSlotDisplay } from '../components';
import { changeDeliveryRequestSlotAction } from './actions';
import { useDeliveryRequestSlots } from './DeliveryRequestSlotsProvider';
import type {
    DeliveryRequestActionData,
    DeliveryRequestSlotOption,
} from './DeliveryRequestTypes';
import { useDeliveryRequestAction } from './useDeliveryRequestAction';

function slotDateValue(slot: DeliveryRequestSlotOption) {
    return typeof slot.startAt === 'string'
        ? new Date(slot.startAt)
        : slot.startAt;
}

function sortSlotsByStartAt(
    left: DeliveryRequestSlotOption,
    right: DeliveryRequestSlotOption,
) {
    return slotDateValue(left).getTime() - slotDateValue(right).getTime();
}

function slotMatchesMode(
    request: DeliveryRequestActionData,
    slot: DeliveryRequestSlotOption,
) {
    return !request.mode || !slot.type || slot.type === request.mode;
}

export function DeliveryRequestSlotAction({
    label,
    request,
}: {
    label: string;
    request: DeliveryRequestActionData;
}) {
    const slots = useDeliveryRequestSlots();
    const { error, isPending, run } = useDeliveryRequestAction(request.id);
    const [newSlot, setNewSlot] = useState<DeliveryRequestSlotOption | null>(
        null,
    );
    const matchingSlots = useMemo(
        () =>
            slots
                .filter((slot) => slotMatchesMode(request, slot))
                .toSorted(sortSlotsByStartAt),
        [request, slots],
    );
    const canChangeSlot =
        request.state !== 'fulfilled' && request.state !== 'cancelled';

    const triggerContent = (
        <>
            {isPending ? (
                <Spinner loadingLabel="Spremanje…" className="shrink-0" />
            ) : (
                <Calendar className="size-4 shrink-0" />
            )}
            <span className="min-w-0 truncate">
                <TimeSlotDisplay
                    slot={request.slot}
                    fallback="Bez termina"
                    className="text-inherit"
                />
            </span>
        </>
    );

    if (!canChangeSlot) {
        return (
            <span className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full border border-transparent px-2 text-xs text-muted-foreground">
                {triggerContent}
            </span>
        );
    }

    return (
        <div className="inline-flex min-w-0 max-w-full flex-col items-start gap-1">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full border border-input bg-background px-2 text-left text-xs text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
                        aria-label="Promijeni termin dostave"
                        disabled={isPending}
                    >
                        {triggerContent}
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                    <DropdownMenuLabel>Otvoreni termini</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {matchingSlots.length === 0 ? (
                        <DropdownMenuItem disabled>
                            Nema otvorenih termina
                        </DropdownMenuItem>
                    ) : (
                        matchingSlots.map((slot) => {
                            const isCurrentSlot = request.slot?.id === slot.id;

                            return (
                                <DropdownMenuItem
                                    key={slot.id}
                                    className="cursor-pointer justify-between gap-3"
                                    disabled={isCurrentSlot || isPending}
                                    onClick={() => setNewSlot(slot)}
                                >
                                    <Typography
                                        level="body2"
                                        component="span"
                                        className="min-w-0 truncate"
                                    >
                                        <TimeRange
                                            startAt={slot.startAt}
                                            endAt={slot.endAt}
                                        />
                                    </Typography>
                                    {isCurrentSlot ? (
                                        <Check className="size-4 shrink-0" />
                                    ) : null}
                                </DropdownMenuItem>
                            );
                        })
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            {newSlot && (
                <ModalConfirm
                    open
                    title="Promjena termina dostave"
                    header={`Promijeniti termin za „${label}”?`}
                    confirmLabel="Promijeni termin"
                    onOpenChange={() => setNewSlot(null)}
                    onConfirm={() =>
                        run(changeDeliveryRequestSlotAction, {
                            slotId: String(newSlot.id),
                        })
                    }
                >
                    <Stack spacing={1}>
                        <Typography level="body2">
                            Stari termin:{' '}
                            {request.slot ? (
                                <TimeRange
                                    startAt={request.slot.startAt}
                                    endAt={request.slot.endAt}
                                />
                            ) : (
                                'Bez termina'
                            )}
                        </Typography>
                        <Typography level="body2">
                            Novi termin:{' '}
                            <TimeRange
                                startAt={newSlot.startAt}
                                endAt={newSlot.endAt}
                            />
                        </Typography>
                        <Typography level="body2">
                            Kupac će dobiti obavijest.
                        </Typography>
                    </Stack>
                </ModalConfirm>
            )}
            {error && (
                <Typography level="body3" color="danger" role="alert">
                    {error}
                </Typography>
            )}
        </div>
    );
}
