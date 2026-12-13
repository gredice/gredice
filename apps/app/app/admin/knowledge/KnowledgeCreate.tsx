'use client';

import { type KnowledgeView, viewTypes } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Add, LayoutGrid } from '@gredice/ui/icons';
import { DropdownMenuItem } from '@gredice/ui/Menu';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { SplitButton } from '@gredice/ui/SplitButton';
import { useRouter } from 'next/navigation';
import { useContext, useState, useTransition } from 'react';
import { saveKnowledge } from './actions';
import { defaultDatabase, viewLabels } from './databaseModel';
import { KnowledgeCreation } from './knowledgeCreation';
import { flushKnowledgeDrafts } from './knowledgeDrafts';
import { knowledgeLink, safeRelatedPath } from './knowledgeModel';

export function KnowledgeCreate({
    sectionId,
    base,
    parentId = null,
    related,
}: {
    sectionId: string;
    base: '/knowledge' | '/admin/knowledge';
    parentId?: string | null;
    related?: string;
}) {
    const create = useContext(KnowledgeCreation);
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<KnowledgeView['type']>('table');
    const [pending, start] = useTransition();
    const [error, setError] = useState('');
    const router = useRouter();
    return (
        <>
            <SplitButton
                size="sm"
                variant={parentId ? 'outlined' : 'solid'}
                startDecorator={<Add className="size-4" />}
                onClick={() => void create?.(parentId)}
                aria-keyshortcuts={
                    parentId ? undefined : 'Control+Alt+N Meta+Alt+N'
                }
                dropdownLabel={
                    parentId
                        ? 'Dodaj sadržaj ispod stranice'
                        : 'Dodaj sadržaj u prostor'
                }
                menuContent={
                    <DropdownMenuItem
                        startDecorator={<LayoutGrid className="size-4" />}
                        onSelect={() => {
                            setOpen(true);
                            setError('');
                        }}
                    >
                        Nova baza
                    </DropdownMenuItem>
                }
            >
                {parentId ? 'Podstranica' : 'Nova stranica'}
            </SplitButton>
            <Modal
                open={open}
                onOpenChange={(value) => {
                    if (!pending) setOpen(value);
                }}
                dismissible={!pending}
                title="Nova baza podataka"
                className="ph-no-capture max-w-md"
            >
                <form
                    className="space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (pending) return;
                        const title = String(
                            new FormData(event.currentTarget).get('title') ||
                                '',
                        );
                        const path = safeRelatedPath(related);
                        start(async () => {
                            try {
                                if (!(await flushKnowledgeDrafts())) {
                                    setError(
                                        'Završite spremanje promjena ili slanje komentara.',
                                    );
                                    return;
                                }
                                const result = await saveKnowledge({
                                    sectionId,
                                    parentId,
                                    kind: 'archive',
                                    title,
                                    body: path
                                        ? knowledgeLink('Povezani zapis', path)
                                        : '',
                                    fields: { database: defaultDatabase(view) },
                                    position: 0,
                                    tags: [],
                                });
                                if (!result.ok) {
                                    setError(result.error);
                                    return;
                                }
                                setOpen(false);
                                router.push(`${base}/${result.item.id}?edit=1`);
                            } catch {
                                setError('Baza nije spremljena.');
                            }
                        });
                    }}
                >
                    <h2 className="text-lg font-semibold">
                        Nova baza podataka
                    </h2>
                    <Input
                        label="Naslov"
                        name="title"
                        fullWidth
                        required
                        maxLength={512}
                    />
                    <SelectItems<KnowledgeView['type']>
                        label="Početni prikaz"
                        value={view}
                        onValueChange={setView}
                        items={viewTypes.map((value) => ({
                            value,
                            label: viewLabels[value],
                        }))}
                    />
                    {related && (
                        <p className="break-all text-sm">
                            Povezani zapis · {related}
                        </p>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-red-600">
                            {error}
                        </p>
                    )}
                    <Button type="submit" disabled={pending}>
                        Izradi bazu
                    </Button>
                </form>
            </Modal>
        </>
    );
}
