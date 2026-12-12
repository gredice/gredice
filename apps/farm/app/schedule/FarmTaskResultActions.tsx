'use client';

import { Button } from '@gredice/ui/Button';
import { Navigate } from '@gredice/ui/icons';
import { useFarmTaskSequence } from './FarmTaskSequence';

export function FarmTaskResultActions({
    taskId,
    onFinish,
}: {
    taskId?: string;
    onFinish: () => void;
}) {
    const sequence = useFarmTaskSequence();
    const available = sequence?.available ?? [];
    const current = available.find((task) => task.id === taskId);
    const next =
        current &&
        (available.find(
            (task) =>
                task.id !== current.id &&
                task.locationId === current.locationId,
        ) ??
            available.find((task) => task.id !== current.id));
    return (
        <div className="space-y-2">
            {next && sequence && (
                <button
                    type="button"
                    className="farm-panel flex min-h-14 w-full items-center gap-2 p-3 text-left hover:bg-muted [overflow-wrap:anywhere]"
                    onClick={() => {
                        onFinish();
                        sequence.setActiveId(next.id);
                    }}
                >
                    <span className="min-w-0 grow">
                        <span className="block text-xs font-semibold text-primary">
                            Sljedeći zadatak · {next.location}
                        </span>
                        <span className="block text-sm font-medium">
                            {next.label}
                        </span>
                    </span>
                    <Navigate aria-hidden className="size-4 shrink-0" />
                </button>
            )}
            <Button
                type="button"
                size="lg"
                className="rounded-xl"
                variant="solid"
                fullWidth
                onClick={onFinish}
            >
                U redu
            </Button>
        </div>
    );
}
