import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Add } from '@gredice/ui/icons';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { useState } from 'react';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { KnownPages } from '../../../src/KnownPages';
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
import { SocialPlanCalendar } from './SocialPlanCalendar';
import { SocialPlanForm } from './SocialPlanForm';
import { SocialPlanRow } from './SocialPlanRow';
import {
    createPlan,
    filterPlans,
    plannerChannels,
    plannerDate,
    plannerStatus,
    plannerStatuses,
} from './socialPlannerModel';

export type SocialPlannerData = {
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    files: KnowledgeAttachment[];
    today: string;
    scoped?: boolean;
    preferenceScope?: string;
    plannerViews?: PlannerViews;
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
    personalViewAction,
    saveKnowledge,
    trashKnowledge,
    refresh,
    openComposer,
}: SocialPlannerProps) {
    const [editor, setEditor] = useState<KnowledgeSave | null>(null);
    const [query, setQuery] = useState('');

    const plannerView = usePlannerView({
        planner: 'social',
        month: today.slice(0, 7),
        scope: preferenceScope,
        statuses: plannerStatuses,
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
        items,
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
        rows: KnowledgeItem[],
        compact = false,
        draggable = compact,
    ) {
        return rows.length ? (
            <ul className={compact ? 'space-y-2' : 'divide-y'}>
                {rows.map((item) => (
                    <SocialPlanRow
                        key={item.id}
                        item={item}
                        compact={compact}
                        drag={drag}
                        draggable={draggable}
                        lane={compact ? rows : undefined}
                        onOpen={editPlan}
                    />
                ))}
            </ul>
        ) : (
            <NoDataPlaceholder className="p-4">Nema planova.</NoDataPlaceholder>
        );
    }

    return (
        <div className="ph-no-capture @container/planner min-w-0 space-y-3">
            {!embedded && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="text-xl font-semibold">
                        Planer objava
                        {scoped && (
                            <span className="text-sm font-normal text-muted-foreground">
                                {' '}
                                · {sections[0]?.name}
                            </span>
                        )}
                    </h1>
                </div>
            )}
            {plannerViews && <PlannerViewControls state={plannerView} />}
            <Tabs value={view} onValueChange={(next) => update({ view: next })}>
                <PlannerToolbar
                    searchLabel="Pretraži planove"
                    query={query}
                    onQuery={setQuery}
                    groups={[
                        {
                            key: 'status',
                            label: 'Status',
                            options: plannerStatuses,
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
                    count={`Ukupno ${matches.length}`}
                    actions={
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
                            <Button
                                size="sm"
                                href={KnownPages.SocialPublishing}
                                variant="outlined"
                                className="max-md:min-h-11"
                            >
                                Društvene objave
                            </Button>
                            {editableSection && (
                                <Button
                                    size="sm"
                                    className="max-md:min-h-11"
                                    startDecorator={<Add className="size-4" />}
                                    disabled={drag.pending}
                                    onClick={() => startPlan()}
                                >
                                    Novi plan
                                </Button>
                            )}
                        </>
                    }
                >
                    <TabsList aria-label="Prikaz plana">
                        <TabsTrigger value="calendar">
                            <span className="@2xl/planner:hidden">
                                Raspored
                            </span>
                            <span className="hidden @2xl/planner:inline">
                                Kalendar
                            </span>
                        </TabsTrigger>
                        <TabsTrigger value="list">Popis</TabsTrigger>
                        <TabsTrigger value="board">Ploča</TabsTrigger>
                    </TabsList>
                </PlannerToolbar>
                <p className="mt-1 text-xs text-muted-foreground">
                    Promjena statusa ili datuma ne pokreće slanje objave.
                </p>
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
                    />
                    {undated.length > 0 && (
                        <section>
                            <h2 className="mb-2 text-sm font-medium">
                                Bez datuma · {undated.length}
                            </h2>
                            <Card>{planList(undated, false, true)}</Card>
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
                        lanes={plannerStatuses
                            .filter(
                                (stage) => !status || status === stage.value,
                            )
                            .map((stage) => {
                                const rows = matches.filter(
                                    (item) =>
                                        plannerStatus(item).value ===
                                        stage.value,
                                );
                                if (!activeSort) rows.sort(compareCards);
                                return {
                                    ...stage,
                                    items: rows,
                                    content: planList(rows, true),
                                };
                            })}
                    />
                </TabsContent>
            </Tabs>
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
