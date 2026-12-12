'use client';
import type {
    KnowledgeColumn,
    KnowledgeDatabase,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cardOrder, compareCards } from '../projects/boardModel';
import { DatabaseBoard } from './DatabaseBoard';
import { DatabaseCalendar } from './DatabaseCalendar';
import type { RelationRow } from './DatabaseCell';
import { DatabaseColumnDialog } from './DatabaseColumnDialog';
import { DatabaseGallery } from './DatabaseGallery';
import type { HeaderActions } from './DatabaseHeader';
import { DatabaseRecordForm } from './DatabaseRecordForm';
import { DatabaseRuleChips } from './DatabaseRuleChips';
import { DatabaseTimeline } from './DatabaseTimeline';
import { DatabaseViewSettings } from './DatabaseViewSettings';
import { DatabaseViewTabs } from './DatabaseViewTabs';
import { projectRows } from './databaseCalculation';
import {
    canGroup,
    computed,
    databaseFor,
    moveDate,
    normalizedDate,
    numeric,
    property,
    viewLabels,
    visibleRows,
} from './databaseModel';
import {
    newFilter,
    orderBy,
    requiredFilters,
    ruleCount,
} from './databaseRules';
import { rescheduledDates } from './databaseTimelineModel';
import { KnowledgeTable } from './KnowledgeTable';
import { documentDraft } from './knowledgeModel';

type Result = { ok: true; item: KnowledgeItem } | { ok: false; error: string };
type DatabaseProps = {
    parent: KnowledgeItem;
    initialRows: KnowledgeItem[];
    base: '/knowledge' | '/admin/knowledge';
    canEdit: boolean;
    today: string;
    relations: RelationRow[];
    saveAction: (draft: KnowledgeSave) => Promise<Result>;
    trashAction: (id: string, version: number) => Promise<Result>;
};
type Dialog =
    | { type: 'column'; initial?: KnowledgeColumn }
    | { type: 'create'; values: Record<string, string> }
    | { type: 'trash'; row: KnowledgeItem }
    | { type: 'view' };

function viewFor(db: KnowledgeDatabase, id = db.defaultView) {
    return db.views.find((v) => v.id === id) ?? db.views[0];
}
function changeColumns(
    db: KnowledgeDatabase,
    columns: KnowledgeColumn[],
): KnowledgeDatabase {
    const repair = (v: KnowledgeView) => ({
        ...v,
        group: columns.some((c) => c.key === v.group && canGroup(c))
            ? v.group
            : undefined,
        endDate: columns.some((c) => c.key === v.endDate && c.type === 'date')
            ? v.endDate
            : undefined,
        date: columns.some((c) => c.key === v.date && c.type === 'date')
            ? v.date
            : undefined,
    });
    return { ...db, columns, views: db.views.map(repair) };
}

export function DatabaseWorkspace({
    parent,
    initialRows,
    base,
    canEdit,
    today,
    relations,
    saveAction,
    trashAction,
}: DatabaseProps) {
    const [container, setContainer] = useState(parent);
    const [records, setRecords] = useState(initialRows);
    const db = databaseFor(container, records);
    const [active, setActive] = useState(() => viewFor(db).id);
    const [draft, setDraft] = useState<KnowledgeView>();
    const [settings, setSettings] = useState(false);
    const [dialog, setDialog] = useState<Dialog>();
    const [query, setQuery] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const busy = useRef(false);
    useEffect(() => {
        if (parent.version > container.version) setContainer(parent);
    }, [parent, container.version]);
    useEffect(() => {
        setRecords((previous) => {
            const local = new Map(previous.map((row) => [row.id, row]));
            return initialRows.map((row) => {
                const current = local.get(row.id);
                return current && current.version > row.version ? current : row;
            });
        });
    }, [initialRows]);
    const view = draft ?? viewFor(db, active);
    const groupColumns = db.columns.filter(canGroup);
    const group =
        groupColumns.find((c) => c.key === view.group) ??
        groupColumns.find((c) => c.type === 'select') ??
        groupColumns[0];
    const dates = db.columns.filter((c) => c.type === 'date');
    const date = dates.find((c) => c.key === view.date) ?? dates[0];
    const endKey = dates.find(
        (c) => c.key === view.endDate && c.key !== date?.key,
    )?.key;
    const columns = db.columns.filter(
        (c) => !c.hidden && !view.hidden?.includes(c.key),
    );
    const allRows = projectRows(records, db.columns);
    const manual = orderBy(view).length === 0;
    const rows = visibleRows(allRows, db.columns, view, query);
    if (manual && view.type === 'table') rows.sort(compareCards);
    const count = ruleCount(view);
    const saved = db.views.some((v) => v.id === view.id);
    function open(next?: Dialog) {
        setError('');
        setNote('');
        setDialog(next);
    }
    function edit(changes: Partial<KnowledgeView>) {
        setNote('');
        setDraft({ ...view, ...changes });
    }
    function newView(type: KnowledgeView['type'], source?: KnowledgeView) {
        const label = source ? `${source.name} (kopija)` : viewLabels[type];
        let name = label;
        let number = 2;
        while (db.views.some((v) => v.name === name))
            name = `${label} ${number++}`;
        setDraft({
            ...source,
            id: crypto.randomUUID(),
            type,
            name,
            group: source?.group ?? group?.key,
            date: source?.date ?? date?.key,
        });
        setSettings(true);
        open();
    }

    async function run(action: () => Promise<Result>, message: string) {
        if (!canEdit || busy.current) return;
        busy.current = true;
        setPending(true);
        setError('');
        setNote('');
        try {
            const result = await action();
            if (!result.ok) {
                setError(result.error);
                return;
            }
            setNote(message);
            return result.item;
        } catch {
            setError(
                'Spremanje nije uspjelo. Provjerite vezu i pokušajte ponovno.',
            );
        } finally {
            setPending(false);
            busy.current = false;
        }
    }
    async function saveSchema(next: KnowledgeDatabase) {
        if (
            Array.from(
                document.querySelectorAll('[data-knowledge-draft]'),
            ).some(
                (node) =>
                    node.getAttribute('data-knowledge-draft') === container.id,
            )
        ) {
            setError(
                'Najprije spremite promjene na stranici baze pa pokušajte ponovno.',
            );
            return false;
        }
        const result = await run(
            () =>
                saveAction({
                    ...documentDraft(container),
                    fields: { ...container.fields, database: next },
                }),
            'Postavke su spremljene.',
        );
        if (!result) return false;
        setContainer(result);
        return true;
    }
    async function saveColumn(next: KnowledgeColumn) {
        const existing = db.columns.find((c) => c.key === next.key);
        const updated = existing
            ? db.columns.map((c) => {
                  if (c.key === next.key) return next;
                  if (
                      c.type === 'formula' &&
                      c.expression &&
                      existing.name !== next.name
                  )
                      return {
                          ...c,
                          expression: c.expression.replaceAll(
                              `[${existing.name}]`,
                              () => `[${next.name}]`,
                          ),
                      };
                  return c;
              })
            : [...db.columns, next];
        return saveSchema(changeColumns(db, updated));
    }
    function shift(index: number, delta: number) {
        const columns = db.columns.slice();
        const [item] = columns.splice(index, 1);
        columns.splice(index + delta, 0, item);
        void saveSchema(changeColumns(db, columns));
    }
    const headers: HeaderActions = {
        onColumn: (initial) => open({ type: 'column', initial }),
        onMoveColumn(source, target) {
            const from = db.columns.findIndex(
                (column) => column.key === source,
            );
            const to = db.columns.findIndex((column) => column.key === target);
            if (from >= 0 && to >= 0 && from !== to) shift(from, to - from);
        },
        onResize(key, width) {
            if (!key) return saveSchema({ ...db, titleWidth: width });
            return saveSchema({
                ...db,
                columns: db.columns.map((c) =>
                    c.key === key ? { ...c, width } : c,
                ),
            });
        },
        onSort: (sorts) =>
            edit({ sorts, sort: undefined, descending: undefined }),
        onHide: (key) => edit({ hidden: [...(view.hidden ?? []), key] }),
        onFilter(key) {
            setSettings(true);
            if (count >= 20) {
                setError(
                    'Prikaz može sadržavati najviše 20 pravila i grupa filtara.',
                );
                return;
            }
            edit({ filters: [...(view.filters ?? []), newFilter(key)] });
        },
    };
    async function saveView(makeDefault = false) {
        const next = {
            ...view,
            name: view.name.trim(),
            group: view.type === 'board' ? group?.key : undefined,
            date:
                view.type === 'calendar' || view.type === 'timeline'
                    ? date?.key
                    : undefined,
            endDate: view.type === 'timeline' ? endKey : undefined,
        };
        if (
            !next.name ||
            db.views.some((v) => v.id !== next.id && v.name === next.name)
        ) {
            setError('Odaberite jedinstven naziv prikaza.');
            return;
        }
        const views = saved
            ? db.views.map((v) => (v.id === next.id ? next : v))
            : [...db.views, next];
        if (
            await saveSchema({
                ...db,
                views,
                defaultView: makeDefault ? next.id : db.defaultView,
            })
        ) {
            setDraft(undefined);
            setActive(next.id);
            setSettings(false);
        }
    }
    async function removeView() {
        const views = db.views.filter((v) => v.id !== view.id);
        if (
            views.length &&
            (await saveSchema({
                ...db,
                views,
                defaultView:
                    db.defaultView === view.id ? views[0].id : db.defaultView,
            }))
        ) {
            setActive(views[0].id);
            setDraft(undefined);
            setSettings(false);
            setDialog(undefined);
        }
    }
    async function store(draft: KnowledgeSave) {
        const result = await run(
            () => saveAction(draft),
            draft.id ? 'Promjena je spremljena.' : 'Zapis je dodan.',
        );
        if (!result) return false;
        setRecords((prev) =>
            prev.some((r) => r.id === result.id)
                ? prev.map((r) => (r.id === result.id ? result : r))
                : [...prev, result],
        );
        return true;
    }
    async function change(
        row: KnowledgeItem,
        key: string,
        value: string,
        boardOrder?: string,
    ) {
        const current = records.find((r) => r.id === row.id);
        if (!current || current.version !== row.version || busy.current)
            return false;
        if (!key && !value.trim()) {
            setError('Unesite naslov zapisa.');
            return false;
        }
        if (
            db.columns.some((c) => c.key === key && c.type === 'date') &&
            /^\d{4}-\d{2}-\d{2}$/.test(value)
        )
            value = moveDate(property(current, key), value);
        const next = documentDraft(current);
        if (!key) next.title = value.trim();
        else
            next.fields = {
                ...current.fields,
                ...(boardOrder ? { boardOrder } : {}),
                properties: { ...current.fields.properties, [key]: value },
            };
        return store(next);
    }
    function place(
        row: KnowledgeItem,
        value: string,
        target?: KnowledgeItem,
        after = false,
    ) {
        if (!group || pending || !canEdit) return;
        const lane = allRows
            .filter((item) => property(item, group.key) === value)
            .sort(compareCards);
        try {
            const rank = cardOrder(
                row,
                property(row, group.key) === value,
                lane,
                target,
                after,
            );
            if (rank) void change(row, group.key, value, rank);
        } catch {
            setError('Nije moguće promijeniti redoslijed kartica.');
        }
    }
    function moveRow(
        row: KnowledgeItem,
        target: KnowledgeItem,
        after: boolean,
    ) {
        const source = records.find((r) => r.id === row.id);
        if (
            !canEdit ||
            pending ||
            !manual ||
            !source ||
            source.version !== row.version
        )
            return;
        try {
            const rank = cardOrder(
                source,
                true,
                [...records].sort(compareCards),
                target,
                after,
            );
            if (rank)
                void store({
                    ...documentDraft(source),
                    fields: { ...source.fields, boardOrder: rank },
                });
        } catch {
            setError('Nije moguće promijeniti redoslijed zapisa.');
        }
    }
    async function reschedule(row: KnowledgeItem, day: string) {
        const source = records.find((r) => r.id === row.id);
        if (!date || !source || source.version !== row.version || pending)
            return false;
        const changes = rescheduledDates(source, date.key, endKey, day);
        if (!changes) return false;
        return store({
            ...documentDraft(source),
            fields: {
                ...source.fields,
                properties: { ...source.fields.properties, ...changes },
            },
        });
    }
    function initialValues(values: Record<string, string>) {
        const defaults = Object.fromEntries(
            requiredFilters(view)
                .filter(
                    (f) =>
                        f.key &&
                        f.operator === 'equals' &&
                        db.columns.some((c) => c.key === f.key && !computed(c)),
                )
                .map((f) => [f.key, f.value]),
        );
        return { ...defaults, ...values };
    }
    function create(values: Record<string, string>) {
        open({ type: 'create', values: initialValues(values) });
    }
    async function add(title: string, values: Record<string, string>) {
        if (!title.trim()) return false;
        const properties = { ...values };
        if (db.titleKey) properties[db.titleKey] = title.trim();
        if (
            await store({
                title,
                sectionId: parent.sectionId,
                kind: 'archive',
                parentId: parent.id,
                body: '',
                fields: { properties },
                position:
                    Math.max(0, ...records.map((row) => row.position)) + 1,
                tags: [],
            })
        ) {
            setDialog(undefined);
            setQuery('');
            return true;
        }
        return false;
    }
    async function duplicate(row: KnowledgeItem) {
        const source = records.find((item) => item.id === row.id);
        if (!source) return;
        const title = `${source.title} (kopija)`.slice(0, 512);
        const properties = { ...source.fields.properties };
        for (const column of db.columns) {
            const raw = property(source, column.key);
            if (computed(column)) delete properties[column.key];
            else if (raw && column.type === 'date')
                properties[column.key] = normalizedDate(raw);
            else if (
                raw &&
                column.type === 'number' &&
                numeric(raw) !== undefined
            )
                properties[column.key] = String(numeric(raw));
        }
        if (db.titleKey) properties[db.titleKey] = title;
        await store({
            ...documentDraft(source),
            id: undefined,
            version: undefined,
            title,
            fields: { ...source.fields, properties },
        });
    }
    async function trash(row: KnowledgeItem) {
        if (
            await run(
                () => trashAction(row.id, row.version),
                'Zapis je premješten u smeće.',
            )
        ) {
            setRecords((prev) => prev.filter((item) => item.id !== row.id));
            setDialog(undefined);
        }
    }
    const common = {
        canEdit,
        columns,
        rows,
        allRows,
        pending,
        today,
        base,
        onChange: change,
        onCreate: create,
    };
    return (
        <section
            data-knowledge-database=""
            aria-label={`Baza · ${parent.title}`}
            className="ph-no-capture min-w-0 space-y-3"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <DatabaseViewTabs
                    view={view}
                    views={db.views}
                    pending={pending}
                    canEdit={canEdit}
                    select={(id) => {
                        setActive(id);
                        setDraft(undefined);
                        setSettings(false);
                        open();
                    }}
                    create={newView}
                    settings={() => setSettings(!settings)}
                    remove={() => open({ type: 'view' })}
                />
                {canEdit && (
                    <div className="flex flex-wrap items-center gap-1">
                        <Button
                            size="sm"
                            variant="plain"
                            disabled={pending}
                            onClick={() => open({ type: 'column' })}
                        >
                            + Svojstvo
                        </Button>
                        <Button
                            size="sm"
                            disabled={pending}
                            onClick={() => create({})}
                        >
                            + Novi zapis
                        </Button>
                    </div>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Input
                    type="search"
                    aria-label="Pretraži zapise"
                    placeholder="Pretraži zapise"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                <Button
                    size="sm"
                    variant="outlined"
                    aria-expanded={settings}
                    onClick={() => setSettings(!settings)}
                >
                    Prikaz i filtri
                    {count ? ` · ${count}` : ''}
                </Button>
                {canEdit && view.type === 'board' && group && (
                    <Button
                        size="sm"
                        variant="plain"
                        disabled={pending}
                        onClick={() => open({ type: 'column', initial: group })}
                    >
                        Uredi grupe
                    </Button>
                )}
                <span className="text-sm text-muted-foreground">
                    {rows.length} / {records.length}
                </span>
                {draft && (
                    <Button
                        size="sm"
                        variant="plain"
                        disabled={pending}
                        onClick={() => {
                            setDraft(undefined);
                            open();
                        }}
                    >
                        Poništi prikaz
                    </Button>
                )}
                {draft && canEdit && (
                    <Button
                        size="sm"
                        variant="outlined"
                        disabled={pending}
                        onClick={() => saveView()}
                    >
                        Spremi prikaz
                    </Button>
                )}
            </div>
            <DatabaseRuleChips
                view={view}
                columns={db.columns}
                update={edit}
                open={() => setSettings(true)}
            />
            {settings && (
                <>
                    <DatabaseViewSettings
                        view={view}
                        columns={db.columns}
                        canEdit={canEdit}
                        pending={pending}
                        editColumn={(initial) =>
                            open({ type: 'column', initial })
                        }
                        update={edit}
                        moveColumn={shift}
                    />
                    {canEdit && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                size="sm"
                                variant="plain"
                                disabled={pending}
                                onClick={() => saveView(true)}
                            >
                                Postavi kao zadani prikaz
                            </Button>
                            {saved && db.views.length > 1 && (
                                <Button
                                    size="sm"
                                    variant="plain"
                                    disabled={pending}
                                    onClick={() => open({ type: 'view' })}
                                >
                                    Ukloni prikaz
                                </Button>
                            )}
                        </div>
                    )}
                </>
            )}
            {error && !dialog && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            {view.type === 'table' ? (
                <KnowledgeTable
                    {...common}
                    relations={relations}
                    view={view}
                    actions={headers}
                    titleWidth={db.titleWidth}
                    onAdd={(title) => add(title, initialValues({}))}
                    onMoveRow={moveRow}
                    onDuplicate={duplicate}
                    onTrash={(row) => open({ type: 'trash', row })}
                />
            ) : view.type === 'board' && group ? (
                <DatabaseBoard
                    {...common}
                    column={group}
                    onPlace={manual ? place : undefined}
                />
            ) : view.type === 'calendar' && date ? (
                <DatabaseCalendar {...common} column={date} />
            ) : view.type === 'gallery' ? (
                <DatabaseGallery {...common} />
            ) : view.type === 'timeline' && date ? (
                <DatabaseTimeline
                    {...common}
                    column={date}
                    endKey={endKey}
                    onMove={reschedule}
                />
            ) : view.type === 'list' ? (
                <ul className="divide-y">
                    {rows.map((row) => (
                        <li key={row.id}>
                            <Link
                                prefetch={false}
                                href={`${base}/${row.id}`}
                                className="flex flex-wrap items-center gap-2 rounded px-2 py-3 text-sm hover:bg-muted"
                            >
                                <span className="min-w-40 flex-1 break-words font-medium [overflow-wrap:anywhere]">
                                    {row.title}
                                </span>
                                {columns
                                    .filter(
                                        (c) =>
                                            c.type !== 'relation' &&
                                            property(row, c.key),
                                    )
                                    .slice(0, 3)
                                    .map((c) => (
                                        <span
                                            className="max-w-48 truncate text-muted-foreground"
                                            key={c.key}
                                        >
                                            {property(row, c.key)}
                                        </span>
                                    ))}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="p-3 text-sm">
                    {view.type === 'board'
                        ? 'Za ploču je potrebno svojstvo odabira, osobe ili teksta.'
                        : 'Za ovaj prikaz potrebno je svojstvo datuma.'}
                </p>
            )}
            {(view.type === 'table' ||
                view.type === 'list' ||
                view.type === 'gallery' ||
                view.type === 'timeline') &&
                !rows.length && (
                    <p className="text-sm text-muted-foreground">
                        {records.length
                            ? 'Nema zapisa za odabrane filtre.'
                            : 'Još nema zapisa.'}
                    </p>
                )}
            <div className="flex flex-wrap items-center gap-3">
                {canEdit && (
                    <Button
                        size="sm"
                        variant="plain"
                        disabled={pending}
                        onClick={() => create({})}
                    >
                        + Dodaj zapis
                    </Button>
                )}
                <span
                    className={cx(
                        'text-xs text-muted-foreground',
                        pending && 'animate-pulse',
                    )}
                    role="status"
                >
                    {pending ? 'Spremanje…' : note}
                </span>
            </div>
            {canEdit && dialog?.type === 'column' && (
                <DatabaseColumnDialog
                    initial={dialog.initial}
                    columns={db.columns}
                    rows={records}
                    pending={pending}
                    error={error}
                    close={() => open()}
                    save={saveColumn}
                />
            )}
            {canEdit && dialog && dialog.type !== 'column' && (
                <Modal
                    open
                    onOpenChange={(visible) => {
                        if (!visible && !pending) open();
                    }}
                    title={
                        dialog.type === 'create'
                            ? 'Novi zapis'
                            : 'Potvrda uklanjanja'
                    }
                    dismissible={!pending}
                    className="ph-no-capture max-w-md"
                >
                    {dialog.type === 'create' ? (
                        <DatabaseRecordForm
                            parent={container}
                            rows={records}
                            columns={db.columns}
                            values={dialog.values}
                            relations={relations}
                            pending={pending}
                            add={async (title, values) => {
                                await add(title, values);
                            }}
                        />
                    ) : (
                        <div className="space-y-4">
                            <p className="break-words">
                                {dialog.type === 'trash'
                                    ? `Premjestiti „${dialog.row.title}” u smeće?`
                                    : `Ukloniti prikaz „${view.name}”? Zapisi ostaju u bazi.`}
                            </p>
                            <div className="flex gap-2">
                                <Button
                                    disabled={pending}
                                    variant="outlined"
                                    onClick={() => open()}
                                >
                                    Odustani
                                </Button>
                                <Button
                                    disabled={pending}
                                    onClick={() =>
                                        dialog.type === 'trash'
                                            ? trash(dialog.row)
                                            : removeView()
                                    }
                                >
                                    Potvrdi uklanjanje
                                </Button>
                            </div>
                        </div>
                    )}
                    {error && (
                        <p className="mt-3 text-sm text-red-600" role="alert">
                            {error}
                        </p>
                    )}
                </Modal>
            )}
        </section>
    );
}
