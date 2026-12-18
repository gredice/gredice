import { timeZoneDayKey } from '@gredice/js/dates';
import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Add, CalendarDays, LayoutGrid, LayoutList } from '@gredice/ui/icons';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { lazy, Suspense, useState } from 'react';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { KnownPages } from '../../../src/KnownPages';
import type { publishSocialPostAction } from '../../(actions)/socialPublishActions';
import type { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import { documentDraft } from '../knowledge/knowledgeModel';
import type { changePersonalView } from '../knowledge/personalViewActions';
import { BoardLanes } from '../projects/BoardLanes';
import type { QuickEntry } from '../projects/BoardQuickEntry';
import { compareCards } from '../projects/boardModel';
import { PlannerToolbar } from '../projects/PlannerToolbar';
import { PlannerViewControls } from '../projects/PlannerViewControls';
import { useBoardActions } from '../projects/useBoardActions';
import { type PlannerViews, usePlannerView } from '../projects/usePlannerView';
import { publishingFormatOptions } from '../social-publishing/PublishingFormatPicker';
import type {
    PublishingAccount,
    WorkspaceCounts,
} from '../social-publishing/publishingModel';
import { SocialPlanCalendar } from './SocialPlanCalendar';
import { SocialPlanForm } from './SocialPlanForm';
import { SocialPlanRow } from './SocialPlanRow';
import { SocialWorkspaceHeader } from './SocialWorkspaceHeader';
import {
    allPlannerStatuses,
    createPlan,
    filterPlans,
    type PlannerEntry,
    type PlannerPost,
    plannerChannels,
    plannerDate,
    plannerSchedule,
    plannerStatus,
    plannerStatuses,
} from './socialPlannerModel';

const SocialPublishingComposer = lazy(async () => ({
    default: (await import('../social-publishing/SocialPublishingComposer'))
        .SocialPublishingComposer,
}));

export type SocialPlannerData = {
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    files: KnowledgeAttachment[];
    today: string;
    scoped?: boolean;
    preferenceScope?: string;
    plannerViews?: PlannerViews;
    publishing?: {
        accounts: PublishingAccount[];
        counts: WorkspaceCounts;
        posts: PlannerPost[];
        publishAction: typeof publishSocialPostAction;
    };
};

type SocialPlannerProps = SocialPlannerData & {
    saveKnowledge: typeof saveKnowledge;
    trashKnowledge: typeof trashKnowledge;
    refresh: () => void;
    personalViewAction?: typeof changePersonalView;
    openComposer: (
        url: `${typeof KnownPages.SocialPublishing}?${string}`,
    ) => void;
};

export function SocialPlannerWorkspace({
    items,
    sections,
    files,
    today,
    scoped,
    preferenceScope,
    plannerViews,
    publishing,
    personalViewAction,
    saveKnowledge,
    trashKnowledge,
    refresh,
    openComposer,
}: SocialPlannerProps) {
    const [editor, setEditor] = useState<KnowledgeSave | null>(null);
    const [composer, setComposer] = useState<{ scheduledAt?: string }>();
    const [query, setQuery] = useState('');
    const statuses = publishing ? allPlannerStatuses : plannerStatuses;

    const plannerView = usePlannerView({
        planner: 'social',
        month: today.slice(0, 7),
        scope: preferenceScope,
        statuses,
        plannerViews,
        save: saveKnowledge,
        personalViewAction,
    });
    const { view, filters, collapsed, month, embedded, update, activeSort } =
        plannerView;
    const {
        owner = '',
        status = '',
        channel = '',
        format = '',
        sectionId = '',
    } = filters;
    function setMonth(next: string) {
        update({ month: next });
    }
    const [message, setMessage] = useState('');
    const drag = useBoardActions(sections, save, activeSort);
    const destinations = sections.filter(
        (s) => s.canEdit && (!sectionId || s.id === sectionId),
    );
    const editableSection = destinations[0];
    const channels = plannerChannels(items);
    const owners = Array.from(
        new Set(
            items.flatMap((item) =>
                item.fields.owner ? [item.fields.owner] : [],
            ),
        ),
    ).sort((a, b) => a.localeCompare(b, 'hr'));
    const matches = filterPlans(
        publishing ? [...items, ...publishing.posts] : items,
        {
            query,
            owner,
            status,
            channel,
            format,
            sectionId,
        },
        activeSort,
    );
    const undated = matches.filter(
        (item) => !plannerDate(item.fields.plannedDate),
    );

    function compose(day?: string) {
        drag.clearError();
        setMessage('');
        setComposer({ scheduledAt: day ? plannerSchedule(day) : undefined });
    }

    function startPlan(
        date?: string,
        stage = status || 'idea',
        entry?: QuickEntry,
    ) {
        if (!editableSection || drag.pending) return;
        drag.clearError();
        setMessage('');
        const draft = createPlan(
            entry?.sectionId ?? editableSection.id,
            date,
            stage,
        );
        if (owner) draft.fields.owner = owner;
        if (channel) draft.fields.channels = [channel];
        if (format)
            draft.fields.publishingFormat = publishingFormatOptions.find(
                ({ value }) => value === format,
            )?.value;
        if (entry) drag.submit({ ...draft, title: entry.title }, entry.done);
        else setEditor(draft);
    }

    function editPlan(item: KnowledgeItem) {
        if (drag.pending) return;
        drag.clearError();
        setMessage('');
        setEditor(documentDraft(item));
    }

    async function save(draft: KnowledgeSave, provider?: string) {
        const result = await saveKnowledge(draft);
        if (!result.ok) return result.error;
        const saved = result.item;
        setEditor(null);
        setMessage('Plan objave je spremljen.');
        if (saved.fields.plannedDate)
            setMonth(saved.fields.plannedDate.slice(0, 7));
        if (provider) {
            const params = new URLSearchParams({
                plan: saved.id,
                channel: provider,
                version: String(saved.version),
            });
            openComposer(`${KnownPages.SocialPublishing}?${params}`);
        } else refresh();
    }

    async function trash(id: string, version: number) {
        const result = await trashKnowledge(id, version);
        if (!result.ok) return result.error;
        setEditor(null);
        setMessage('Plan je premješten u smeće baze znanja.');
        refresh();
    }

    function planList(
        rows: PlannerEntry[],
        {
            lane,
            draggable = !!lane,
        }: { lane?: KnowledgeItem[]; draggable?: boolean } = {},
    ) {
        const compact = !!lane;
        return rows.length ? (
            <ul className={compact ? 'space-y-2' : 'divide-y'}>
                {rows.map((item) => (
                    <SocialPlanRow
                        key={item.id}
                        item={item}
                        compact={compact}
                        drag={drag}
                        draggable={draggable}
                        lane={lane}
                        onOpen={editPlan}
                    />
                ))}
            </ul>
        ) : (
            <NoDataPlaceholder className="p-4">Nema planova.</NoDataPlaceholder>
        );
    }

    function boardLanes() {
        const byStage = Map.groupBy(
            matches,
            (item) => plannerStatus(item).value,
        );
        return statuses.flatMap((stage) => {
            if (status && status !== stage.value) return [];
            const rows = byStage.get(stage.value) ?? [];
            const readOnly = !plannerStatuses.some(
                (s) => s.value === stage.value,
            );
            if (readOnly && !rows.length && !status) return [];
            // Only editorial cards participate in manual ordering and drops.
            const plans = rows.filter((item) => item.kind !== 'post');
            const posts = rows.filter((item) => item.kind === 'post');
            if (!activeSort) plans.sort(compareCards);
            return [
                {
                    ...stage,
                    items: plans,
                    count: rows.length,
                    readOnly,
                    content: planList([...posts, ...plans], { lane: plans }),
                },
            ];
        });
    }

    return (
        <div className="ph-no-capture @container/planner min-w-0 space-y-3">
            {publishing ? (
                <SocialWorkspaceHeader
                    active="calendar"
                    counts={publishing.counts}
                    disabled={drag.pending}
                    onCompose={() => compose()}
                />
            ) : (
                !embedded && (
                    <h1
                        className={scoped ? 'text-xl font-semibold' : 'sr-only'}
                    >
                        {scoped ? sections[0]?.name : 'Planer objava'}
                    </h1>
                )
            )}
            {plannerViews && <PlannerViewControls state={plannerView} />}
            <Tabs value={view} onValueChange={(next) => update({ view: next })}>
                <PlannerToolbar
                    searchLabel={
                        publishing
                            ? 'Pretraži planove i objave'
                            : 'Pretraži planove'
                    }
                    query={query}
                    onQuery={setQuery}
                    groups={[
                        {
                            key: 'status',
                            label: 'Status',
                            options: statuses,
                        },
                        {
                            key: 'format',
                            label: 'Format',
                            options: publishingFormatOptions,
                        },
                        {
                            key: 'channel',
                            label: 'Kanal',
                            options: channels.map((value) => ({
                                value,
                                label: value,
                            })),
                        },
                        {
                            key: 'owner',
                            label: 'Zaduženje',
                            options: owners.map((value) => ({
                                value,
                                label: value,
                            })),
                        },
                        {
                            key: 'sectionId',
                            label: 'Odjeljak',
                            options: scoped
                                ? []
                                : sections.map((s) => ({
                                      value: s.id,
                                      label: s.name,
                                  })),
                        },
                    ].filter((group) => group.options.length > 0)}
                    filters={filters}
                    onFilters={(next) => update({ filters: next })}
                    filterIconOnly
                    actions={
                        !publishing && (
                            <>
                                {scoped && (
                                    <Button
                                        href={KnownPages.SocialPlanner}
                                        size="sm"
                                        variant="link"
                                    >
                                        Svi odjeljci
                                    </Button>
                                )}
                                {editableSection && (
                                    <Button
                                        size="sm"
                                        className="max-md:min-h-11"
                                        startDecorator={
                                            <Add className="size-4" />
                                        }
                                        disabled={drag.pending}
                                        onClick={() => startPlan()}
                                    >
                                        Novi plan
                                    </Button>
                                )}
                            </>
                        )
                    }
                >
                    <TabsList
                        aria-label="Prikaz plana"
                        className="@max-lg/planner:w-full @max-lg/planner:[&>button]:flex-1 @max-xs/planner:[&>button]:px-1.5"
                    >
                        <TabsTrigger value="calendar">
                            <CalendarDays aria-hidden className="size-4" />
                            {publishing ? (
                                'Raspored'
                            ) : (
                                <>
                                    <span className="@2xl/planner:hidden">
                                        Raspored
                                    </span>
                                    <span className="hidden @2xl/planner:inline">
                                        Kalendar
                                    </span>
                                </>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="list">
                            <LayoutList aria-hidden className="size-4" />
                            Popis
                        </TabsTrigger>
                        <TabsTrigger value="board">
                            <LayoutGrid aria-hidden className="size-4" />
                            Ploča
                        </TabsTrigger>
                    </TabsList>
                </PlannerToolbar>
                {drag.pending ? (
                    <p role="status" className="text-sm">
                        Spremanje plana…
                    </p>
                ) : drag.error ? (
                    <p role="alert" className="text-sm text-red-600">
                        {drag.error}
                    </p>
                ) : (
                    message && (
                        <p
                            role="status"
                            className="text-sm text-green-700 dark:text-green-300"
                        >
                            {message}
                        </p>
                    )
                )}
                <TabsContent value="calendar" className="space-y-4">
                    <SocialPlanCalendar
                        items={matches}
                        month={month}
                        today={today}
                        onMonth={setMonth}
                        drag={drag}
                        onOpen={editPlan}
                        onCreate={editableSection ? startPlan : undefined}
                        onSchedule={publishing ? compose : undefined}
                    />
                    {undated.length > 0 && (
                        <section>
                            <h2 className="mb-2 text-sm font-medium">
                                Bez datuma · {undated.length}
                            </h2>
                            <Card>
                                {planList(undated, { draggable: true })}
                            </Card>
                        </section>
                    )}
                </TabsContent>
                <TabsContent value="list">
                    <Card>{planList(matches)}</Card>
                </TabsContent>
                <TabsContent value="board">
                    <BoardLanes
                        noun="plan"
                        destinations={destinations}
                        actions={drag}
                        create={(stage, entry) =>
                            startPlan(undefined, stage, entry)
                        }
                        collapsed={collapsed}
                        onCollapse={(next) => update({ collapsed: next })}
                        lanes={boardLanes()}
                    />
                </TabsContent>
            </Tabs>
            {composer && publishing && (
                <Suspense fallback={<p role="status">Učitavanje obrasca…</p>}>
                    <SocialPublishingComposer
                        accounts={publishing.accounts}
                        initialIntent={
                            composer.scheduledAt !== undefined
                                ? 'schedule'
                                : 'queue'
                        }
                        initialScheduledAt={composer.scheduledAt}
                        initialFormat={
                            format === 'story' || format === 'both'
                                ? format
                                : 'feed'
                        }
                        publishAction={publishing.publishAction}
                        onClose={(result, scheduledAt) => {
                            setComposer(undefined);
                            if (!result) return;
                            setMessage(result.message);
                            const day = timeZoneDayKey(
                                scheduledAt ?? new Date(),
                                'Europe/Zagreb',
                            );
                            setMonth(day.slice(0, 7));
                        }}
                    />
                </Suspense>
            )}
            {editor && (
                <SocialPlanForm
                    initial={editor}
                    sections={sections}
                    channels={channels}
                    owners={owners}
                    files={files}
                    onClose={() => setEditor(null)}
                    onSave={save}
                    onTrash={trash}
                />
            )}
        </div>
    );
}
