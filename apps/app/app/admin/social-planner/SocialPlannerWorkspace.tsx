import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { Input } from '@gredice/ui/Input';
import { Add, Search } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { useState } from 'react';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { KnownPages } from '../../../src/KnownPages';
import type { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import { documentDraft } from '../knowledge/knowledgeModel';
import { BoardQuickEntry, type QuickEntry } from '../projects/BoardQuickEntry';
import { compareCards } from '../projects/boardModel';
import { useBoardActions } from '../projects/useBoardActions';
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
};

type SocialPlannerProps = SocialPlannerData & {
    saveKnowledge: typeof saveKnowledge;
    trashKnowledge: typeof trashKnowledge;
    refresh: () => void;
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
    saveKnowledge,
    trashKnowledge,
    refresh,
    openComposer,
}: SocialPlannerProps) {
    const [editor, setEditor] = useState<KnowledgeSave | null>(null);
    const [query, setQuery] = useState('');
    const [owner, setOwner] = useState('');
    const [status, setStatus] = useState('');
    const [channel, setChannel] = useState('');
    const [sectionId, setSectionId] = useState('');
    const [month, setMonth] = useState(today.slice(0, 7));
    const [message, setMessage] = useState('');
    const drag = useBoardActions(sections, save);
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
    const matches = filterPlans(items, {
        query,
        owner,
        status,
        channel,
        sectionId,
    });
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
        <div className="ph-no-capture @container/planner space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold">Planer objava</h1>
                    {scoped && (
                        <span className="text-sm text-muted-foreground">
                            {sections[0]?.name}
                        </span>
                    )}
                    <p className="text-sm text-muted-foreground">
                        Promjena statusa ili datuma ne pokreće slanje objave.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {scoped && (
                        <Button href={KnownPages.SocialPlanner} variant="link">
                            Svi odjeljci
                        </Button>
                    )}
                    <Button
                        href={KnownPages.SocialPublishing}
                        variant="outlined"
                    >
                        Društvene objave
                    </Button>
                    {editableSection && (
                        <Button
                            startDecorator={<Add className="size-4" />}
                            onClick={() => startPlan()}
                        >
                            Novi plan
                        </Button>
                    )}
                </div>
            </div>
            <div className="grid min-w-0 gap-2 grid-cols-2 @3xl/planner:grid-cols-[minmax(12rem,2fr)_repeat(4,minmax(0,1fr))]">
                <div className="col-span-2 @3xl/planner:col-span-1">
                    <Input
                        label="Pretraži planove"
                        type="search"
                        fullWidth
                        startDecorator={<Search className="ml-3 size-4" />}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                    />
                </div>
                <SelectItems
                    label="Status"
                    items={[
                        { value: '', label: 'Svi statusi' },
                        ...plannerStatuses,
                    ]}
                    value={status}
                    onValueChange={setStatus}
                />
                <SelectItems
                    label="Kanal"
                    items={[
                        { value: '', label: 'Svi kanali' },
                        ...channels.map((value) => ({ value, label: value })),
                    ]}
                    value={channel}
                    onValueChange={setChannel}
                />
                <SelectItems
                    label="Zaduženje"
                    items={[
                        { value: '', label: 'Svi' },
                        ...owners.map((value) => ({ value, label: value })),
                    ]}
                    value={owner}
                    onValueChange={setOwner}
                />
                {!scoped && (
                    <SelectItems
                        label="Odjeljak"
                        items={[
                            { value: '', label: 'Svi odjeljci' },
                            ...sections.map((s) => ({
                                value: s.id,
                                label: s.name,
                            })),
                        ]}
                        value={sectionId}
                        onValueChange={setSectionId}
                    />
                )}
            </div>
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
            <Tabs defaultValue="calendar">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <TabsList aria-label="Prikaz plana">
                        <TabsTrigger value="calendar">Kalendar</TabsTrigger>
                        <TabsTrigger value="list">Popis</TabsTrigger>
                        <TabsTrigger value="board">Ploča</TabsTrigger>
                    </TabsList>
                    {(query || status || channel || owner || sectionId) && (
                        <Button
                            size="sm"
                            variant="link"
                            onClick={() => {
                                setQuery('');
                                setSectionId('');
                                setStatus('');
                                setChannel('');
                                setOwner('');
                            }}
                        >
                            Očisti filtre
                        </Button>
                    )}
                    <span
                        className="text-sm text-muted-foreground"
                        aria-live="polite"
                    >
                        Ukupno {matches.length}
                    </span>
                </div>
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
                    <div className="grid gap-3 @xl/planner:grid-cols-2 @5xl/planner:grid-cols-4">
                        {plannerStatuses
                            .filter(
                                (stage) => !status || status === stage.value,
                            )
                            .map((stage) => {
                                const rows = matches
                                    .filter(
                                        (item) =>
                                            plannerStatus(item).value ===
                                            stage.value,
                                    )
                                    .sort(compareCards);
                                return (
                                    <section
                                        key={stage.value}
                                        aria-label={stage.label}
                                        {...drag.target(
                                            'status',
                                            stage.value,
                                            rows,
                                        )}
                                        className="min-w-0 rounded-lg bg-muted/50 p-2 data-[plan-over]:ring-2 data-[plan-over]:ring-primary"
                                    >
                                        <h2 className="mb-2 flex items-center justify-between gap-2 text-sm font-medium">
                                            <Chip
                                                variant="soft"
                                                color={stage.color}
                                            >
                                                {stage.label} · {rows.length}
                                            </Chip>
                                            {editableSection && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="plain"
                                                    aria-label={`Dodaj plan – ${stage.label}`}
                                                    onClick={() =>
                                                        startPlan(
                                                            undefined,
                                                            stage.value,
                                                        )
                                                    }
                                                >
                                                    <Add className="size-4" />
                                                </Button>
                                            )}
                                        </h2>
                                        {editableSection && (
                                            <BoardQuickEntry
                                                key={sectionId}
                                                label={`Brzo dodaj plan – ${stage.label}`}
                                                pending={drag.pending}
                                                destinations={destinations}
                                                create={(entry) =>
                                                    startPlan(
                                                        undefined,
                                                        stage.value,
                                                        entry,
                                                    )
                                                }
                                            />
                                        )}
                                        {planList(rows, true)}
                                    </section>
                                );
                            })}
                    </div>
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
