import { Calendar, Navigate } from '@gredice/ui/icons';
import Image from 'next/image';
import Link from 'next/link';
import { FARM_SCHEDULE_TIME_ZONE } from '../../schedule/scheduleShared';
import { positionLabel } from '../plantPresentation';
import type { getActiveBedTasks } from '../plantTasks';

export function RaisedBedTasks({
    tasks,
    title,
}: {
    tasks: ReturnType<typeof getActiveBedTasks>;
    title: string;
}) {
    if (!tasks.length) return null;
    return (
        <section className="space-y-2">
            <h2 className="farm-section-title">{title}</h2>
            <div className="farm-list">
                {tasks.map((task) => (
                    <Link
                        key={task.href}
                        prefetch={false}
                        href={task.href}
                        className="flex min-h-18 items-center gap-3 px-3 py-2 hover:bg-muted/60 sm:px-4 dark:hover:bg-field"
                    >
                        {task.imageUrl ? (
                            <Image
                                src={task.imageUrl}
                                width={56}
                                height={56}
                                alt=""
                                unoptimized
                                className="size-12 shrink-0 object-contain sm:size-14"
                            />
                        ) : (
                            <Calendar
                                className="size-5 shrink-0 text-primary"
                                aria-hidden
                            />
                        )}
                        <div className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                            {task.label}
                            <p className="text-xs font-normal text-muted-foreground">
                                {task.positions.length > 0 &&
                                    `${positionLabel(task.positions)} · `}
                                {task.scheduledDate
                                    ? new Intl.DateTimeFormat('hr-HR', {
                                          timeZone: FARM_SCHEDULE_TIME_ZONE,
                                          dateStyle: 'medium',
                                      }).format(new Date(task.scheduledDate))
                                    : 'Bez datuma'}
                            </p>
                        </div>
                        <Navigate
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden
                        />
                    </Link>
                ))}
            </div>
        </section>
    );
}
