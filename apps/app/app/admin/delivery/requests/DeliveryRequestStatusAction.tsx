'use client';

import { Check, ShoppingCart, Truck, Undo } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { Spinner } from '@gredice/ui/Spinner';
import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { DeliveryRequestStatusChip } from '../components';
import {
    restoreDeliveryRequestAction,
    updateDeliveryRequestStatusAction,
} from './actions';
import { DeliveryRequestRestoreConfirm } from './DeliveryRequestRestoreConfirm';
import {
    getNextDeliveryRequestStatus,
    nextStatusNotifiesCustomer,
} from './DeliveryRequestStatusFlow';
import type { DeliveryRequestActionData } from './DeliveryRequestTypes';
import { useDeliveryRequestAction } from './useDeliveryRequestAction';

type NextStatusAction = {
    status: string;
    label: string;
    icon: ReactNode;
};

function getNextStatusAction(state: string): NextStatusAction | undefined {
    const nextStatus = getNextDeliveryRequestStatus(state);

    switch (nextStatus) {
        case 'confirmed':
            return {
                status: 'confirmed',
                label: 'Potvrdi',
                icon: <Check className="size-4 shrink-0" />,
            };
        case 'preparing':
            return {
                status: 'preparing',
                label: 'U pripremi',
                icon: <ShoppingCart className="size-4 shrink-0" />,
            };
        case 'ready':
            return {
                status: 'ready',
                label: 'Spreman',
                icon: <Truck className="size-4 shrink-0" />,
            };
        case 'fulfilled':
            return {
                status: 'fulfilled',
                label: 'Ispunjen',
                icon: <Check className="size-4 shrink-0" />,
            };
    }

    if (state === 'cancelled') {
        return {
            status: 'confirmed',
            label: 'Vrati u potvrđeno',
            icon: <Undo className="size-4 shrink-0" />,
        };
    }

    return undefined;
}

export function DeliveryRequestStatusAction({
    label,
    request,
}: {
    label: string;
    request: DeliveryRequestActionData;
}) {
    const { error, isPending, run } = useDeliveryRequestAction(request.id);
    const [isRestoreAsked, setIsRestoreAsked] = useState(false);
    const nextAction = getNextStatusAction(request.state);

    if (!nextAction) {
        return <DeliveryRequestStatusChip status={request.state} size="sm" />;
    }

    function selectNextStatus(status: string) {
        if (request.state === 'cancelled') {
            setIsRestoreAsked(true);
        } else {
            run(updateDeliveryRequestStatusAction, { status });
        }
    }

    return (
        <div className="inline-flex max-w-full flex-col items-start gap-1">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="inline-flex appearance-none rounded-full bg-transparent p-0 text-left"
                        aria-label="Promijeni status zahtjeva"
                        disabled={isPending}
                    >
                        <DeliveryRequestStatusChip
                            status={request.state}
                            size="sm"
                            disabled={isPending}
                            startDecorator={
                                isPending && (
                                    <Spinner loadingLabel="Spremanje…" />
                                )
                            }
                            title="Promijeni status zahtjeva"
                        />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Sljedeći status</DropdownMenuLabel>
                    <DropdownMenuItem
                        className="cursor-pointer"
                        disabled={isPending}
                        onClick={() => selectNextStatus(nextAction.status)}
                        startDecorator={nextAction.icon}
                    >
                        <span>
                            {nextAction.label}
                            {nextStatusNotifiesCustomer(request) && (
                                <span className="block text-xs text-muted-foreground">
                                    Kupac će dobiti obavijest.
                                </span>
                            )}
                        </span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {isRestoreAsked && (
                <DeliveryRequestRestoreConfirm
                    label={label}
                    mode={request.mode}
                    slot={request.slot}
                    onClose={() => setIsRestoreAsked(false)}
                    onConfirm={() => run(restoreDeliveryRequestAction)}
                />
            )}
            {error && (
                <Typography level="body3" color="danger" role="alert">
                    {error}
                </Typography>
            )}
        </div>
    );
}
