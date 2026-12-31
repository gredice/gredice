import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Delete, FileText } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useId, useState } from 'react';
import { useUnsavedChangesGuard } from '../../../components/shared/useUnsavedChangesGuard';
import { KnownPages } from '../../../src/KnownPages';
import {
    projectParents,
    projectPriorities,
    projectStatus,
    projectStatuses,
} from './projectModel';

export function ProjectForm({
    initial,
    items,
    sections,
    owners,
    categories,
    pending,
    error,
    onSubmit,
    onCancel,
    onTrash,
}: {
    initial: KnowledgeSave;
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    owners: string[];
    categories: string[];
    pending: boolean;
    error: string;
    onSubmit: (draft: KnowledgeSave) => void;
    onCancel: () => void;
    onTrash: (id: string, version: number) => void;
}) {
    const [sectionId, setSectionId] = useState(initial.sectionId);
    const [parentId, setParentId] = useState(initial.parentId);
    const [isChanged, setIsChanged] = useState(false);
    const [isDiscarding, setIsDiscarding] = useState(false);
    const ownerList = useId();
    const categoryList = useId();
    const { fields, id, version } = initial;
    const title = id
        ? 'Uredi zadatak'
        : initial.parentId
          ? 'Novi podzadatak'
          : 'Novi projekt';
    const parents = projectParents(items, { ...initial, sectionId });
    const hasChildren = id && items.some((item) => item.parentId === id);
    const markChanged = () => setIsChanged(true);
    useUnsavedChangesGuard(isChanged);

    function close() {
        if (isChanged) setIsDiscarding(true);
        else onCancel();
    }

    return (
        <Modal
            open
            onOpenChange={(open) => {
                if (!open) close();
            }}
            dismissible={!pending}
            title={title}
            className="ph-no-capture max-md:[&_input]:text-base max-md:[&_textarea]:text-base max-md:[&_select]:text-base max-w-2xl"
        >
            <form
                onChange={(event) => {
                    // Searching inside a list lands here too, from outside.
                    if (event.currentTarget.contains(event.target))
                        markChanged();
                }}
                onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const field = (name: string) =>
                        String(data.get(name) ?? '').trim();
                    onSubmit({
                        ...initial,
                        title: field('title'),
                        body: String(data.get('body') ?? ''),
                        sectionId,
                        parentId,
                        fields: {
                            ...fields,
                            status: projectStatus(field('status')).value,
                            priority: projectPriorities.find(
                                (p) => p.value === field('priority'),
                            )?.value,
                            owner: field('owner'),
                            category: field('category'),
                            startDate: field('startDate'),
                            dueDate: field('dueDate'),
                            issueUrl: field('issueUrl'),
                        },
                    });
                }}
            >
                <fieldset disabled={pending} className="min-w-0 space-y-3">
                    <h2 className="pr-10 text-lg font-semibold">{title}</h2>
                    <Input
                        label="Naziv"
                        fullWidth
                        required
                        maxLength={512}
                        name="title"
                        defaultValue={initial.title}
                    />
                    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                        <SelectItems
                            label="Odjeljak"
                            disabled={!!id}
                            value={sectionId}
                            onValueChange={(next) => {
                                setSectionId(next);
                                setParentId(null);
                                markChanged();
                            }}
                            items={sections.map((s) => ({
                                value: s.id,
                                label: s.name,
                            }))}
                        />
                        <SelectItems
                            label="Nadređeni zadatak"
                            value={parentId ?? ''}
                            onValueChange={(next) => {
                                setParentId(next || null);
                                markChanged();
                            }}
                            items={[
                                { value: '', label: 'Bez nadređenog zadatka' },
                                ...parents.map((p) => ({
                                    value: p.id,
                                    label: p.title,
                                })),
                            ]}
                        />
                        <SelectItems
                            label="Status"
                            name="status"
                            defaultValue={projectStatus(fields.status).value}
                            onValueChange={markChanged}
                            items={[...projectStatuses]}
                        />
                        <SelectItems
                            label="Prioritet"
                            name="priority"
                            defaultValue={fields.priority ?? ''}
                            onValueChange={markChanged}
                            items={[
                                { value: '', label: 'Nije postavljen' },
                                ...projectPriorities,
                            ]}
                        />
                        <Input
                            label="Zadužena osoba"
                            name="owner"
                            defaultValue={fields.owner}
                            list={ownerList}
                            fullWidth
                            maxLength={512}
                        />
                        <datalist id={ownerList}>
                            {owners.map((name) => (
                                <option key={name} value={name} />
                            ))}
                        </datalist>
                        <Input
                            label="Kategorija"
                            name="category"
                            defaultValue={fields.category}
                            list={categoryList}
                            fullWidth
                            maxLength={512}
                        />
                        <datalist id={categoryList}>
                            {categories.map((name) => (
                                <option key={name} value={name} />
                            ))}
                        </datalist>
                        <Input
                            type="date"
                            label="Početak"
                            name="startDate"
                            defaultValue={fields.startDate}
                            fullWidth
                        />
                        <Input
                            type="date"
                            label="Rok"
                            name="dueDate"
                            defaultValue={fields.dueDate}
                            fullWidth
                        />
                    </div>
                    <Input
                        label="Poveznica na GitHub"
                        name="issueUrl"
                        type="url"
                        pattern="https?://.+"
                        maxLength={2048}
                        defaultValue={fields.issueUrl}
                        fullWidth
                    />
                    <label className="block text-sm font-medium">
                        Opis (Markdown)
                        <textarea
                            className="mt-1 block w-full rounded-md border border-input bg-field px-3 py-2 font-normal"
                            name="body"
                            maxLength={500000}
                            rows={5}
                            defaultValue={initial.body}
                        />
                    </label>
                    {id && (
                        <Button
                            variant="link"
                            href={KnownPages.KnowledgePage(id)}
                            startDecorator={<FileText className="size-4" />}
                        >
                            Dokumentacija i privitci
                        </Button>
                    )}
                    {error && (
                        <p
                            role="alert"
                            className="text-sm text-red-700 dark:text-red-300"
                        >
                            {error}
                        </p>
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-2 max-md:sticky max-md:bottom-0 max-md:bg-background max-md:py-2 max-md:[&_button]:min-h-11">
                        {id && version !== undefined && !hasChildren && (
                            <ModalConfirm
                                trigger={
                                    <Button
                                        type="button"
                                        className="mr-auto"
                                        variant="plain"
                                        color="error"
                                        startDecorator={
                                            <Delete className="size-4" />
                                        }
                                    >
                                        U koš
                                    </Button>
                                }
                                header="Premjestiti zadatak u koš?"
                                title="Premjesti u koš"
                                confirmLabel="Premjesti u koš"
                                onConfirm={() => onTrash(id, version)}
                            >
                                {initial.title}
                            </ModalConfirm>
                        )}
                        <Button
                            type="button"
                            variant="outlined"
                            onClick={close}
                        >
                            Odustani
                        </Button>
                        <Button type="submit" loading={pending}>
                            Spremi
                        </Button>
                    </div>
                </fieldset>
            </form>
            {isDiscarding && (
                <ModalConfirm
                    open
                    title="Potvrda"
                    header="Odbaciti nespremljene promjene?"
                    confirmLabel="Odbaci"
                    onOpenChange={setIsDiscarding}
                    onConfirm={onCancel}
                />
            )}
        </Modal>
    );
}
