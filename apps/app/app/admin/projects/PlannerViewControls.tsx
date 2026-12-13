import type { KnowledgeView } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { useState } from 'react';
import { DatabaseViewActions } from '../knowledge/DatabaseViewActions';
import { DatabaseViewTabs } from '../knowledge/DatabaseViewTabs';
import { viewLabels } from '../knowledge/databaseModel';
import { documentDraft } from '../knowledge/knowledgeModel';
import type { usePlannerView } from './usePlannerView';

type PlannerState = ReturnType<typeof usePlannerView>;

export function PlannerViewControls({ state }: { state: PlannerState }) {
    const {
        source,
        parent,
        shared,
        current,
        prefs,
        activeSort,
        pending,
        dirty,
    } = state;
    const [settings, setSettings] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const project = state.planner === 'project';
    const canDelete =
        !!source?.canEdit &&
        prefs.shared &&
        !prefs.mine &&
        !dirty &&
        shared.length > 1;

    function select(id: string, publicView?: boolean) {
        setError('');
        setNote('');
        setSettings(false);
        state.select(id, publicView);
    }
    function create(type: KnowledgeView['type'], original?: KnowledgeView) {
        const label = original ? `${original.name} (kopija)` : viewLabels[type];
        let name = label;
        let index = 2;
        while (prefs.views.some((v) => v.name === name))
            name = `${label} ${index++}`;
        setError('');
        setNote('');
        state.edit({ ...original, type, id: crypto.randomUUID(), name });
        setSettings(true);
    }

    async function run(action: () => Promise<void>) {
        if (pending) return;
        setError('');
        setNote('');
        state.setPending(true);
        try {
            await action();
        } catch {
            setError(
                'Promjena nije spremljena. Provjerite vezu i pokušajte ponovno.',
            );
        } finally {
            state.setPending(false);
        }
    }

    async function personal(save?: KnowledgeView) {
        if (!source || !parent || !state.personalViewAction) {
            setError('Spremanje osobnih prikaza nije dostupno.');
            return false;
        }
        const result = await state.personalViewAction(
            source.scope,
            {
                sectionId: parent.sectionId,
                hostId: parent.id,
                databaseId: parent.id,
                slot: -1,
            },
            save ? { save } : { remove: current.id },
        );
        if (!result.ok) {
            setError(result.error);
            return false;
        }
        prefs.updatePersonal(result.item);
        return true;
    }

    async function publish(views: KnowledgeView[]) {
        if (!source?.canEdit || !parent || !state.save) return false;
        if (
            Array.from(
                document.querySelectorAll('[data-knowledge-draft]'),
            ).some(
                (node) =>
                    node.getAttribute('data-knowledge-draft') === parent.id,
            )
        ) {
            setError(
                'Najprije spremite promjene na stranici pa pokušajte ponovno.',
            );
            return false;
        }
        const result = await state.save({
            ...documentDraft(parent),
            fields: { ...parent.fields, plannerViews: views },
        });
        if (!result.ok) {
            setError(result.error);
            return false;
        }
        state.setSaved(result.item);
        return true;
    }

    async function save(everyone: boolean) {
        const next = { ...current, name: current.name.trim() };
        if (
            !next.name ||
            prefs.views.some((v) => v.id !== next.id && v.name === next.name)
        ) {
            setError('Odaberite jedinstven naziv prikaza.');
            return;
        }
        if (everyone) {
            const views = prefs.shared
                ? shared.map((v) => (v.id === next.id ? next : v))
                : [...shared, next];
            if (!(await publish(views))) return;
            if (prefs.mine && !(await personal())) {
                setError(
                    'Prikaz je spremljen za sve. Osobni prikaz nije uklonjen.',
                );
                return;
            }
        } else if (!(await personal(next))) return;
        state.discard();
        select(next.id, everyone);
        setNote(
            everyone
                ? 'Prikaz je spremljen za sve.'
                : 'Osobni prikaz spremljen je na vašem računu.',
        );
    }

    async function reset() {
        if (!dirty && prefs.mine && !(await personal())) return;
        state.discard();
        if (!prefs.shared && (!dirty || !prefs.mine)) select(shared[0].id);
        else select(current.id, !dirty || !prefs.mine);
    }
    async function remove() {
        if (!canDelete) return;
        const remaining = shared.filter((view) => view.id !== current.id);
        setConfirm(false);
        if (await publish(remaining)) select(remaining[0].id);
    }

    async function copyLink() {
        if (!parent) return;
        const url = new URL(`/knowledge/${parent.id}`, location.origin);
        url.searchParams.set('dbView', current.id);
        try {
            await navigator.clipboard.writeText(url.href);
            setNote('Poveznica na zajednički prikaz je kopirana.');
        } catch {
            setError('Kopiranje poveznice nije uspjelo.');
        }
    }

    return (
        <div className="min-w-0 space-y-2 border-b pb-2">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <DatabaseViewTabs
                    view={current}
                    views={prefs.views}
                    personal={prefs.personal}
                    types={
                        project
                            ? ['board', 'list']
                            : ['calendar', 'board', 'list']
                    }
                    canEdit={!!source?.canEdit}
                    canDelete={canDelete}
                    pinned={false}
                    pending={pending}
                    settings={() => setSettings(!settings)}
                    select={select}
                    create={create}
                    remove={() => setConfirm(true)}
                    copyLink={
                        prefs.shared && !prefs.mine && !dirty
                            ? copyLink
                            : undefined
                    }
                />
                <div className="flex flex-wrap items-center gap-1">
                    <select
                        aria-label="Poredaj prikaz prema"
                        className="h-8 max-w-full rounded-md border bg-card px-2 text-sm"
                        disabled={pending}
                        value={activeSort?.key ?? ''}
                        onChange={(e) =>
                            state.edit({
                                sorts: e.target.value
                                    ? [{ key: e.target.value }]
                                    : [],
                            })
                        }
                    >
                        <option value="">Zadani redoslijed</option>
                        <option value="title">Naslov</option>
                        {project ? (
                            <>
                                <option value="priority">Prioritet</option>
                                <option value="dueDate">Rok</option>
                            </>
                        ) : (
                            <option value="plannedDate">Planirani datum</option>
                        )}
                    </select>
                    {activeSort && (
                        <Button
                            variant="outlined"
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                                state.edit({
                                    sorts: [
                                        {
                                            ...activeSort,
                                            descending: !activeSort.descending,
                                        },
                                    ],
                                })
                            }
                        >
                            {activeSort.descending ? 'Silazno ↓' : 'Uzlazno ↑'}
                        </Button>
                    )}
                </div>
            </div>
            {settings && (
                <Input
                    label="Naziv prikaza"
                    maxLength={80}
                    fullWidth={false}
                    value={current.name}
                    disabled={pending}
                    onChange={(e) => state.edit({ name: e.target.value })}
                />
            )}
            {!prefs.mine && !dirty && prefs.personal.has(current.id) && (
                <Button
                    size="sm"
                    variant="outlined"
                    onClick={() => select(current.id, false)}
                >
                    Moj prikaz
                </Button>
            )}
            <DatabaseViewActions
                draft={dirty}
                personal={prefs.mine}
                shared={prefs.shared}
                canEdit={!!source?.canEdit}
                embedded={false}
                pending={pending}
                save={(everyone) => void run(() => save(everyone))}
                reset={() => void run(reset)}
            />
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            {note && !dirty && (
                <p role="status" className="text-xs text-muted-foreground">
                    {note}
                </p>
            )}
            {confirm && (
                <Modal open onOpenChange={setConfirm} title="Ukloni prikaz">
                    <p>
                        Ukloniti prikaz „{current.name}”? Zapisi ostaju u bazi.
                    </p>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button
                            variant="plain"
                            onClick={() => setConfirm(false)}
                        >
                            Odustani
                        </Button>
                        <Button onClick={() => void run(remove)}>
                            Potvrdi uklanjanje
                        </Button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
