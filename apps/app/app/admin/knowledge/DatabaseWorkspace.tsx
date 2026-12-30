'use client';
import type { PersonalViewChange } from '@gredice/storage';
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
import { useEffect, useRef, useState } from 'react';
import { cardOrder, compareCards } from '../projects/boardModel';
import { DatabaseBoard } from './DatabaseBoard';
import { DatabaseCalendar } from './DatabaseCalendar';
import type { RelationRow } from './DatabaseCell';
import { DatabaseChart } from './DatabaseChart';
import { DatabaseColumnDialog } from './DatabaseColumnDialog';
import { DatabaseGallery } from './DatabaseGallery';
import type { HeaderActions } from './DatabaseHeader';
import { DatabaseList } from './DatabaseList';
import { DatabaseRecordForm } from './DatabaseRecordForm';
import { DatabaseRuleChips } from './DatabaseRuleChips';
import { DatabaseTimeline } from './DatabaseTimeline';
import { DatabaseViewActions } from './DatabaseViewActions';
import { DatabaseViewSettings } from './DatabaseViewSettings';
import { DatabaseViewTabs } from './DatabaseViewTabs';
import { projectRows } from './databaseCalculation';
import { chartFields } from './databaseChartModel';
import { useDatabaseMobile } from './databaseDisplay';
import {
    canGroup,
    computed,
    databaseFor,
    filterChoices,
    layoutColumns,
    moveDate,
    normalizedDate,
    numeric,
    optionsFor,
    property,
    viewLabels,
    visibleRows,
} from './databaseModel';
import { monthColumn, tableMonths } from './databaseMonths';
import { useDatabaseViews } from './databasePreferences';
import {
    newFilter,
    orderBy,
    requiredFilters,
    ruleCount,
} from './databaseRules';
import { rescheduledDates } from './databaseTimelineModel';
import { KnowledgeTable } from './KnowledgeTable';
import { useKnowledgeContext } from './knowledgeHooks';
import { documentDraft } from './knowledgeModel';
import type { changePersonalView } from './personalViewActions';

type Result<T = KnowledgeItem> =
    | { ok: true; item: T }
    | { ok: false; error: string };
type DatabaseProps = {
    parent: KnowledgeItem;
    embedded?: boolean;
    slot?: number;
    pin?: string;
    pinView?: (view?: string) => void;
    preferenceScope?: string;
    initialPersonalViews?: KnowledgeView[];
    linkedView?: string;
    personalViewAction?: typeof changePersonalView;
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

function changeColumns(
    db: KnowledgeDatabase,
    columns: KnowledgeColumn[],
): KnowledgeDatabase {
    const repair = (v: KnowledgeView) => ({
        ...v,
        ...(v.type === 'chart'
            ? chartFields(v, columns)
            : {
                  group: columns.some((c) => c.key === v.group && canGroup(c))
                      ? v.group
                      : undefined,
              }),
        monthGroup: monthColumn(v, columns),
        endDate: columns.some((c) => c.key === v.endDate && c.type === 'date')
            ? v.endDate
            : undefined,
        date: columns.some((c) => c.key === v.date && c.type === 'date')
            ? v.date
            : undefined,
    });
    return { ...db, columns, views: db.views.map(repair) };
}

const noPersonalViews: KnowledgeView[] = [];

export function DatabaseWorkspace({
    parent,
    embedded = false,
    slot = -1,
    pin,
    pinView,
    preferenceScope,
    initialPersonalViews = noPersonalViews,
    linkedView,
    personalViewAction,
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
    const context = useKnowledgeContext();
    const scope = preferenceScope ?? context?.preferenceScope;
    const hostId = embedded ? context?.currentId : parent.id;
    const sessionKey = scope
        ? `gredice:view:${scope}:${parent.id}:${hostId}:${slot}`
        : '';
    const prefs = useDatabaseViews(
        db,
        sessionKey,
        embedded,
        initialPersonalViews,
        pin,
        linkedView,
    );
    const { view, draft, mine, shared } = prefs;
    const displayColumns = layoutColumns(db.columns, view);
    const mobile = useDatabaseMobile();
    const [spreadsheet, setSpreadsheet] = useState(false);
    const [expanded, setExpanded] = useState(false);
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

    const groupColumns = db.columns.filter(canGroup);
    const group =
        groupColumns.find((c) => c.key === view.group) ??
        groupColumns.find((c) => c.type === 'select') ??
        groupColumns[0];
    const dates = db.columns.filter((c) => c.type === 'date');
    const chartView =
        view.type === 'chart' ? chartFields(view, db.columns) : undefined;
    const date = dates.find((c) => c.key === view.date) ?? dates[0];
    const endKey = dates.find(
        (c) => c.key === view.endDate && c.key !== date?.key,
    )?.key;
    const columns = displayColumns.filter(
        (c) => !c.hidden && !view.hidden?.includes(c.key),
    );
    const allRows = projectRows(records, db.columns, relations);
    const manual = orderBy(view).length === 0;
    const rows = visibleRows(
        allRows,
        db.columns,
        view,
        query,
        today,
        relations,
    );
    if (manual && view.type === 'table') rows.sort(compareCards);
    const count = ruleCount(view);
    const canDelete =
        canEdit &&
        !embedded &&
        shared &&
        !draft &&
        !mine &&
        db.views.length > 1;
    const compact = embedded && !expanded;
    const mobileList = mobile && view.type === 'table' && !spreadsheet;
    const months = tableMonths(rows, view, db.columns);
    const ordered = () => {
        if (months) return months.flatMap((month) => month.rows);
        if (view.type !== 'board' || !group) return rows;
        const groups = Map.groupBy(
            manual ? [...rows].sort(compareCards) : rows,
            (row) => property(row, group.key),
        );
        return [...optionsFor(group, allRows).filter(Boolean), ''].flatMap(
            (key) => groups.get(key) ?? [],
        );
    };
    function open(next?: Dialog) {
        setError('');
        setNote('');
        setDialog(next);
    }
    function edit(changes: Partial<KnowledgeView>) {
        if (busy.current) return;
        setNote('');
        prefs.edit({ ...view, ...changes });
    }
    function newView(type: KnowledgeView['type'], source?: KnowledgeView) {
        const label = source ? `${source.name} (kopija)` : viewLabels[type];
        let name = label;
        let number = 2;
        while (prefs.views.some((v) => v.name === name))
            name = `${label} ${number++}`;
        prefs.edit({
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

    async function run<T>(
        action: () => Promise<Result<T>>,
        message: string,
        personal = false,
    ) {
        if ((!canEdit && !personal) || busy.current) return;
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
                  if (c.key === next.key) return { ...next, width: c.width };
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
        const columns = displayColumns.slice();
        const [item] = columns.splice(index, 1);
        columns.splice(index + delta, 0, item);
        edit({ layout: columns.map(({ key, width }) => ({ key, width })) });
    }
    const headers: HeaderActions = {
        onColumn: (initial) => open({ type: 'column', initial }),
        onMoveColumn(source, target) {
            const from = displayColumns.findIndex(
                (column) => column.key === source,
            );
            const to = displayColumns.findIndex(
                (column) => column.key === target,
            );
            if (from >= 0 && to >= 0 && from !== to) shift(from, to - from);
        },
        async onResize(key, width) {
            if (!key) edit({ titleWidth: width });
            else
                edit({
                    layout: displayColumns.map((c) => ({
                        key: c.key,
                        width: c.key === key ? width : c.width,
                    })),
                });
            return true;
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
            const column = displayColumns.find((c) => c.key === key);
            const filter = newFilter(key);
            if (column) filter.operator = filterChoices(column)[0];
            edit({ filters: [...(view.filters ?? []), filter] });
        },
    };
    async function changePersonal(change: PersonalViewChange) {
        const action = personalViewAction ?? context?.personalViewAction;
        if (!action || !scope || !hostId) {
            setError(
                'Spremanje osobnih prikaza nije dostupno. Osvježite stranicu.',
            );
            return false;
        }
        const updated = await run(
            () =>
                action(
                    scope,
                    {
                        sectionId: parent.sectionId,
                        databaseId: parent.id,
                        hostId,
                        slot,
                    },
                    change,
                ),
            '',
            true,
        );
        if (!updated) return false;
        prefs.updatePersonal(updated);
        return true;
    }
    async function saveView(everyone: boolean, makeDefault = false) {
        const next = {
            ...view,
            name: view.name.trim(),
            group: view.type === 'board' ? group?.key : chartView?.group,
            chart: chartView?.chart,
            date:
                view.type === 'calendar' || view.type === 'timeline'
                    ? date?.key
                    : undefined,
            endDate: view.type === 'timeline' ? endKey : undefined,
            monthGroup: monthColumn(view, db.columns),
        };
        if (
            !next.name ||
            prefs.views.some((v) => v.id !== next.id && v.name === next.name)
        ) {
            setError('Odaberite jedinstven naziv prikaza.');
            return;
        }
        setError('');
        if (!everyone) {
            if (!(await changePersonal({ save: next }))) return;
            prefs.discard(next.id);
            prefs.select(next.id, false);
            setNote('Osobni prikaz spremljen je na vašem računu.');
            setSettings(false);
            return;
        }
        if (!canEdit) return;
        const views = shared
            ? db.views.map((v) => (v.id === next.id ? next : v))
            : [...db.views, next];
        if (
            await saveSchema({
                ...db,
                views,
                defaultView: makeDefault ? next.id : db.defaultView,
            })
        ) {
            prefs.discard(next.id);
            if (mine && !(await changePersonal({ remove: next.id }))) {
                setError(
                    'Prikaz je spremljen za sve. Osobni prikaz nije uklonjen. Pokušajte ga ukloniti ponovno.',
                );
                return;
            }
            prefs.select(next.id, true);
            setNote('Prikaz je spremljen za sve.');
            setSettings(false);
        }
    }
    async function removeView() {
        if (!canDelete) return;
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
            prefs.discard();
            prefs.select(views[0].id);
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
                        (f.operator === 'equals' ||
                            f.operator === 'has' ||
                            f.operator === 'today') &&
                        db.columns.some((c) => c.key === f.key && !computed(c)),
                )
                .map((f) => [f.key, f.operator === 'today' ? today : f.value]),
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
    async function resetView() {
        if (draft) prefs.discard();
        else if (mine && !(await changePersonal({ remove: view.id }))) return;
        if (shared && !draft) prefs.select(view.id, true);
        if (!shared && (!draft || !mine))
            prefs.select(db.defaultView ?? db.views[0].id);
        setSettings(false);
        open();
    }
    async function copyLink() {
        const url = new URL(`/knowledge/${parent.id}`, location.origin);
        url.searchParams.set('dbView', view.id);
        try {
            await navigator.clipboard.writeText(url.href);
            setNote('Poveznica na zajednički prikaz je kopirana.');
        } catch {
            setError('Kopiranje poveznice nije uspjelo.');
        }
    }
    const actions = (
        <DatabaseViewActions
            draft={!!draft}
            personal={mine}
            shared={shared}
            pending={pending}
            canEdit={canEdit}
            embedded={embedded}
            save={saveView}
            reset={resetView}
        />
    );
    const controls = (
        <div className="min-w-0 space-y-3">
            <DatabaseViewSettings
                view={view}
                columns={displayColumns}
                rows={allRows}
                relations={relations}
                canEdit={canEdit}
                pending={pending}
                editColumn={(initial) => open({ type: 'column', initial })}
                update={edit}
                moveColumn={shift}
            />
            {canEdit && !embedded && shared && !draft && !mine && (
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        size="sm"
                        variant="plain"
                        disabled={pending}
                        onClick={() => saveView(true, true)}
                    >
                        Postavi kao zadani prikaz za sve
                    </Button>
                    {canDelete && (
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
        </div>
    );
    const common = {
        canEdit,
        compact,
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
            data-record-order={JSON.stringify(ordered().map((row) => row.id))}
            aria-label={`Baza · ${parent.title}`}
            className="ph-no-capture min-w-0 space-y-3"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <DatabaseViewTabs
                    view={view}
                    views={prefs.views}
                    personal={prefs.personal}
                    canDelete={canDelete}
                    copyLink={shared && !draft && !mine ? copyLink : undefined}
                    pinned={pin === view.id}
                    pinView={
                        pinView && shared && canEdit && !draft && !mine
                            ? () =>
                                  pinView(pin === view.id ? undefined : view.id)
                            : undefined
                    }
                    pending={pending}
                    canEdit={canEdit}
                    select={(id) => {
                        prefs.select(id);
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
                {mobile && view.type === 'table' && (
                    <Button
                        size="sm"
                        variant="plain"
                        onClick={() => setSpreadsheet(!spreadsheet)}
                    >
                        {spreadsheet ? 'Sažeti popis' : 'Široka tablica'}
                    </Button>
                )}
                {embedded && (
                    <Button
                        size="sm"
                        variant="plain"
                        aria-expanded={expanded}
                        onClick={() => setExpanded(!expanded)}
                    >
                        {expanded ? 'Sažmi bazu' : 'Prikaži sve'}
                    </Button>
                )}
                {!mine && !draft && prefs.personal.has(view.id) && (
                    <Button
                        size="sm"
                        variant="outlined"
                        disabled={pending}
                        onClick={() => prefs.select(view.id, false)}
                    >
                        Moj prikaz
                    </Button>
                )}
                {(!mobile || !settings) && actions}
            </div>
            <DatabaseRuleChips
                view={view}
                columns={displayColumns}
                relations={relations}
                update={edit}
                open={() => setSettings(true)}
            />
            {settings &&
                (mobile ? (
                    <Modal
                        open
                        onOpenChange={setSettings}
                        title="Prikaz i filtri"
                        className="ph-no-capture"
                    >
                        {controls}
                        {error && !dialog && (
                            <p role="alert" className="text-sm text-red-600">
                                {error}
                            </p>
                        )}
                        <div className="sticky bottom-0 flex flex-wrap items-center gap-1 border-t bg-background py-2">
                            {actions}
                            <Button
                                size="sm"
                                onClick={() => setSettings(false)}
                            >
                                Prikaži zapise · {rows.length}
                            </Button>
                        </div>
                    </Modal>
                ) : (
                    controls
                ))}
            {error && !dialog && !(settings && mobile) && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            <div
                className={cx(
                    'min-w-0',
                    compact &&
                        (mobileList ||
                            (view.type !== 'table' && view.type !== 'board')) &&
                        'max-h-[min(24rem,55dvh)] overflow-auto rounded-md',
                )}
            >
                {mobileList || view.type === 'list' ? (
                    <DatabaseList
                        rows={rows}
                        columns={columns}
                        base={base}
                        months={months}
                    />
                ) : view.type === 'table' ? (
                    <KnowledgeTable
                        {...common}
                        months={months}
                        relations={relations}
                        view={view}
                        actions={headers}
                        titleWidth={view.titleWidth ?? db.titleWidth}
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
                ) : chartView ? (
                    <DatabaseChart
                        key={JSON.stringify([view.id, chartView.group])}
                        {...chartView}
                        fields={db.columns}
                        columns={columns}
                        rows={rows}
                        base={base}
                    />
                ) : view.type === 'timeline' && date ? (
                    <DatabaseTimeline
                        {...common}
                        column={date}
                        endKey={endKey}
                        onMove={reschedule}
                    />
                ) : (
                    <p className="p-3 text-sm">
                        {view.type === 'board'
                            ? 'Za ploču je potrebno svojstvo odabira, osobe ili teksta.'
                            : 'Za ovaj prikaz potrebno je svojstvo datuma.'}
                    </p>
                )}
            </div>
            {(view.type === 'table' ||
                view.type === 'list' ||
                view.type === 'gallery' ||
                view.type === 'chart' ||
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
                    databases={relations.filter(
                        (r) => r.columns && r.id !== parent.id,
                    )}
                    initial={dialog.initial}
                    columns={db.columns}
                    rows={records}
                    pending={pending}
                    error={error}
                    close={() => open()}
                    save={saveColumn}
                />
            )}
            {canEdit && dialog?.type === 'create' && (
                <DatabaseRecordForm
                    parent={container}
                    rows={records}
                    columns={db.columns}
                    values={dialog.values}
                    relations={relations}
                    pending={pending}
                    error={error}
                    close={() => open()}
                    add={async (title, values) => {
                        await add(title, values);
                    }}
                />
            )}
            {canEdit &&
                (dialog?.type === 'trash' || dialog?.type === 'view') && (
                    <Modal
                        open
                        onOpenChange={(visible) => {
                            if (!visible && !pending) open();
                        }}
                        title="Potvrda uklanjanja"
                        dismissible={!pending}
                        className="ph-no-capture max-w-md"
                    >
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
                        {error && (
                            <p
                                className="mt-3 text-sm text-red-600"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}
                    </Modal>
                )}
        </section>
    );
}
