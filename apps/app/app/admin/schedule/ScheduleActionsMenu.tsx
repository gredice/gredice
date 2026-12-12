'use client';

import { Button } from '@gredice/ui/Button';
import { ExpandDown } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { type ReactNode, useState } from 'react';

export function ScheduleActionsMenu({
    label,
    scope,
    children,
}: {
    label: 'Cijeli dan' | 'Grupne radnje' | 'Više';
    scope: string;
    children: ReactNode;
}) {
    // A confirmation dialog can stay open after its parent popover closes.
    const [open, setOpen] = useState<boolean | null>(null);
    return (
        <Popper
            align="end"
            aria-label={`${label} · ${scope}`}
            open={open === true}
            forceMount={open !== null || undefined}
            onClick={(event) => {
                if (
                    event.target instanceof Element &&
                    event.currentTarget.contains(event.target) &&
                    event.target.closest('button:not(:disabled)')
                )
                    setOpen(false);
            }}
            onOpenChange={setOpen}
            className="grid max-h-[min(80dvh,var(--available-height))] w-60 gap-0.5 overflow-y-auto p-1"
            trigger={
                <Button
                    size="sm"
                    className="min-h-10"
                    variant={label === 'Više' ? 'plain' : 'outlined'}
                    aria-label={`${label} · ${scope}`}
                    endDecorator={<ExpandDown className="size-4" />}
                >
                    {label}
                </Button>
            }
        >
            <div className="break-words px-3 py-2 text-sm font-medium">
                {scope}
            </div>
            {children}
        </Popper>
    );
}
