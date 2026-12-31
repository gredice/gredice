import type { ReactNode } from 'react';
import {
    formatDeliveryDate,
    formatDeliveryTime,
} from './deliverySlotFormatting';

export type NextOpenSlot = {
    startAt: string;
    endAt: string;
    location?: { name: string };
};

export function NextOpenSlotItem({
    icon,
    label,
    slot,
    showLocation,
}: {
    icon: ReactNode;
    label: string;
    slot: NextOpenSlot;
    showLocation?: boolean;
}) {
    return (
        <div className="rounded-2xl border border-tertiary border-b-4 bg-card p-4 text-card-foreground">
            <dt className="flex items-center gap-3 text-sm text-secondary-foreground">
                {icon}
                {label}
            </dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums wrap-anywhere">
                <time dateTime={slot.startAt}>
                    {formatDeliveryDate(slot.startAt, {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                    })}
                </time>
                <span className="block whitespace-nowrap">
                    <time dateTime={slot.startAt}>
                        {formatDeliveryTime(slot.startAt)}
                    </time>
                    {' – '}
                    <time dateTime={slot.endAt}>
                        {formatDeliveryTime(slot.endAt)}
                    </time>
                </span>
                {showLocation && slot.location ? (
                    <span className="block text-sm font-normal text-muted-foreground">
                        {slot.location.name}
                    </span>
                ) : null}
            </dd>
        </div>
    );
}
