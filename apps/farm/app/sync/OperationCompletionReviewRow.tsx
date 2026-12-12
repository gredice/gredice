'use client';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { GameToolsIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { OperationImage } from '@gredice/ui/OperationImage';
import Link from 'next/link';
import { getScheduleTaskReturnHref } from '../schedule/scheduleTaskNavigation';
import type { ReviewRow } from './OperationCompletionReview';

export function OperationCompletionReviewRow({
    row,
    busyKey,
    discardKey,
    setDiscardKey,
    allowRetry,
    run,
}: {
    row: ReviewRow;
    busyKey: string | null;
    discardKey: string | null;
    setDiscardKey: (key: string | null) => void;
    allowRetry: boolean;
    run: (key: string, action: 'retry' | 'discard') => Promise<void>;
}) {
    const { task, item, status, color, operationId, timestamp } = row;
    const href =
        getScheduleTaskReturnHref({
            dateKey: task?.dateKey ?? item?.scheduleDateKey ?? undefined,
            kind: 'operation',
            taskId: operationId.toString(),
        }) ?? '/schedule';
    const label = task?.label ?? item?.label ?? `Radnja #${operationId}`;
    const confirmed = item?.state === 'server_confirmed';
    const busy = busyKey !== null;
    return (
        <article
            className="space-y-3 p-3.5"
            data-operation-completion-sync-item={item?.state}
        >
            <Link
                href={href}
                prefetch={false}
                className="flex min-h-11 items-center gap-3 text-sm hover:underline"
            >
                {task?.imageUrl ? (
                    <OperationImage
                        operation={{
                            image: {
                                cover: {
                                    url: task.imageUrl,
                                },
                            },
                            information: {
                                label,
                            },
                        }}
                        size={64}
                        className="size-16 shrink-0 max-[359px]:size-[3.25rem]"
                    />
                ) : (
                    <GameToolsIcon
                        aria-hidden
                        className="size-16 shrink-0 max-[359px]:size-[3.25rem]"
                    />
                )}
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <strong className="block font-semibold">{label}</strong>
                    <span className="text-xs text-muted-foreground">
                        {task?.location ?? 'Otvori raspored'}
                    </span>
                </span>
                <Navigate
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                />
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-1">
                <Chip color={color} variant="soft" size="sm">
                    {status}
                </Chip>
                {timestamp !== null && (
                    <time
                        dateTime={new Date(timestamp).toISOString()}
                        className="text-xs text-muted-foreground"
                    >
                        {new Date(timestamp).toLocaleString('hr-HR', {
                            day: 'numeric',
                            month: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </time>
                )}
            </div>
            {item?.failureMessage && (
                <p className="text-sm text-red-800 [overflow-wrap:anywhere] dark:text-red-200">
                    {item.failureMessage}
                </p>
            )}
            {item &&
                (confirmed ? (
                    <Button
                        size="lg"
                        className="rounded-xl w-full"
                        variant="plain"
                        disabled={busy}
                        onClick={() => void run(item.key, 'discard')}
                    >
                        {task?.showReceipt ? 'U redu' : 'Sakrij potvrdu'}
                    </Button>
                ) : discardKey === item.key && item.state !== 'syncing' ? (
                    <div
                        className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/50 dark:text-amber-100"
                        role="alert"
                    >
                        <p>
                            Odbacivanjem se brišu lokalna napomena i
                            fotografije. Ako je slanje već počelo, provjeri
                            raspored.
                        </p>
                        <Button
                            size="lg"
                            className="rounded-xl w-full"
                            variant="outlined"
                            disabled={busy}
                            onClick={() => setDiscardKey(null)}
                        >
                            Zadrži unos
                        </Button>
                        <Button
                            size="lg"
                            className="rounded-xl w-full"
                            color="danger"
                            disabled={busy}
                            loading={busyKey === item.key}
                            onClick={() => void run(item.key, 'discard')}
                        >
                            Odbaci lokalni unos
                        </Button>
                    </div>
                ) : (
                    item.state !== 'syncing' && (
                        <div className="flex flex-wrap gap-2">
                            {item.retryable ? (
                                <Button
                                    size="lg"
                                    className="rounded-xl grow"
                                    disabled={busy || !allowRetry}
                                    loading={busyKey === item.key}
                                    onClick={() => void run(item.key, 'retry')}
                                >
                                    Pokušaj ponovno
                                </Button>
                            ) : (
                                item.state === 'failed' && (
                                    <Button
                                        href={href}
                                        size="lg"
                                        className="rounded-xl grow"
                                        variant="outlined"
                                    >
                                        Pregledaj promjenu
                                    </Button>
                                )
                            )}
                            <Button
                                size="lg"
                                className="rounded-xl"
                                variant="plain"
                                color="danger"
                                disabled={busy}
                                onClick={() => setDiscardKey(item.key)}
                            >
                                Odbaci
                            </Button>
                        </div>
                    )
                ))}
        </article>
    );
}
