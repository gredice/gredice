'use client';

import { Alert } from '@gredice/ui/Alert';
import { Warning } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useState } from 'react';
import { FarmTodayViewTracker } from '../components/analytics/FarmTodayViewTracker';
import { FarmPage } from '../components/FarmPage';
import { FarmPageHeader } from '../components/FarmPageHeader';
import { FarmTodayRefreshButton } from './FarmTodayRefreshButton';
import {
    FarmTodayAvailableStatePanel,
    FarmTodayNoFarmState,
    FarmTodayUnavailableState,
} from './FarmTodayStatePanel';
import { FarmTodaySummary, type TodayFilter } from './FarmTodaySummary';
import type { FarmTodayTaskActionContext } from './FarmTodayTaskActions';
import { FarmTodayTaskCard, farmTodaySequenceTask } from './FarmTodayTaskCard';
import type { getFarmTodayPhotos } from './farmTodayData';
import type { FarmTodayData, FarmTodayTask } from './farmTodayModel';
import { FarmTaskSequence } from './schedule/FarmTaskSequence';
import { FARM_SCHEDULE_TIME_ZONE } from './schedule/scheduleShared';

function matchesFilter(task: FarmTodayTask, filter: TodayFilter) {
    switch (filter) {
        case 'assignedToMe':
            return task.assignment === 'mine';
        case 'unassigned':
            return task.assignment === 'shared';
        case 'overdue':
            return task.overdue;
        case 'remaining':
            return true;
    }
}

export function FarmTodayView({
    data,
    photos,
    headerActions,
    taskActionContext,
}: {
    data: FarmTodayData;
    photos?: ReturnType<typeof getFarmTodayPhotos>;
    headerActions?: ReactNode;
    taskActionContext?: FarmTodayTaskActionContext;
}) {
    const [filter, setFilter] = useState<TodayFilter>('remaining');
    const available = 'focusQueue' in data ? data : null;
    const multipleFarms = (available?.farms?.length ?? 0) > 1;
    const [next, ...rest] =
        available?.focusQueue.filter((task) => matchesFilter(task, filter)) ??
        [];
    const attention =
        available?.attentionItems.filter(
            ({ task }) => task.state !== 'actionable',
        ) ?? [];
    const date = new Intl.DateTimeFormat('hr-HR', {
        timeZone: FARM_SCHEDULE_TIME_ZONE,
        weekday: 'long',
        month: 'long',
        day: 'numeric',
    }).format(new Date(`${data.dateKey}T12:00:00Z`));
    return (
        <FarmPage className="space-y-0">
            <FarmTodayViewTracker
                dataStatus={data.status}
                hasNextTask={Boolean(available?.focusQueue.length)}
                workState={available?.workState}
            />
            <FarmPageHeader
                className="mb-4"
                title="Danas"
                subtitle={
                    <time
                        dateTime={data.dateKey}
                        className="block first-letter:uppercase"
                    >
                        {date}
                    </time>
                }
                actions={headerActions}
            />
            {data.status === 'unavailable' && <FarmTodayUnavailableState />}
            {data.status === 'noFarm' && <FarmTodayNoFarmState />}
            {available && (
                <>
                    <FarmTodaySummary
                        summary={available.summary}
                        filter={filter}
                        onChange={setFilter}
                        attentionCount={attention.length}
                    />
                    {data.status === 'partial' &&
                        available.workState !== 'incomplete' && (
                            <Alert
                                className="mb-3 items-start rounded-2xl"
                                color="warning"
                                startDecorator={
                                    <Warning aria-hidden className="size-4" />
                                }
                            >
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <div className="min-w-0 flex-auto">
                                        <span className="font-semibold">
                                            Prikazujemo dostupne podatke.
                                        </span>{' '}
                                        {!available.summary.countsComplete &&
                                            'Brojevi sa znakom ≥ najmanje su potvrđene vrijednosti.'}
                                    </div>
                                    <FarmTodayRefreshButton />
                                </div>
                            </Alert>
                        )}
                    {next ? (
                        <FarmTaskSequence
                            available={[next, ...rest]
                                .filter((task) => task.actionTarget)
                                .map((task) =>
                                    farmTodaySequenceTask(task, multipleFarms),
                                )}
                        >
                            <section
                                aria-label="Današnji zadaci"
                                className={cx(
                                    'grid items-start gap-5 min-[960px]:mt-4',
                                    rest.length > 0 &&
                                        'min-[960px]:grid-cols-2',
                                )}
                            >
                                <div className="min-w-0 min-[960px]:sticky min-[960px]:top-4">
                                    <FarmTodayTaskCard
                                        multipleFarms={multipleFarms}
                                        photos={photos}
                                        actionContext={taskActionContext}
                                        emphasis="next"
                                        task={next}
                                        key={next.key}
                                    />
                                </div>
                                {rest.length > 0 && (
                                    <section
                                        aria-labelledby="farm-today-queue"
                                        className="min-w-0 space-y-2.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <h2
                                                id="farm-today-queue"
                                                className="farm-section-title"
                                            >
                                                U nastavku
                                            </h2>
                                            <span className="rounded-lg bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                                                {rest.length}
                                            </span>
                                        </div>
                                        <div className="farm-list">
                                            {rest.map((task) => (
                                                <FarmTodayTaskCard
                                                    multipleFarms={
                                                        multipleFarms
                                                    }
                                                    photos={photos}
                                                    key={task.key}
                                                    task={task}
                                                    actionContext={
                                                        taskActionContext
                                                    }
                                                />
                                            ))}
                                        </div>
                                    </section>
                                )}
                            </section>
                        </FarmTaskSequence>
                    ) : available.focusQueue.length > 0 ? (
                        <div className="farm-empty flex flex-wrap items-center justify-between gap-2">
                            <p role="status">Nema zadataka za ovaj odabir.</p>
                            <button
                                type="button"
                                className="farm-action"
                                onClick={() => setFilter('remaining')}
                            >
                                Prikaži sve
                            </button>
                        </div>
                    ) : (
                        <FarmTodayAvailableStatePanel
                            completed={available.summary.completed}
                            dateKey={data.dateKey}
                            pendingVerification={
                                available.summary.pendingVerification
                            }
                            workState={available.workState}
                        />
                    )}
                    {attention.length > 0 && (
                        <section
                            id="farm-today-attention"
                            tabIndex={-1}
                            aria-labelledby="farm-today-attention-title"
                            className="mt-5 scroll-mt-4 space-y-2"
                        >
                            <h2
                                className="farm-section-title"
                                id="farm-today-attention-title"
                            >
                                Treba pažnju
                            </h2>
                            <div className="farm-list">
                                {attention.map(({ task }) => (
                                    <FarmTodayTaskCard
                                        multipleFarms={multipleFarms}
                                        photos={photos}
                                        key={task.key}
                                        task={task}
                                        actionContext={taskActionContext}
                                    />
                                ))}
                            </div>
                        </section>
                    )}
                </>
            )}
        </FarmPage>
    );
}
