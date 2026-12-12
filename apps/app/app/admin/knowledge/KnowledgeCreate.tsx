'use client';
import { type KnowledgeView, viewTypes } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { ButtonGroup, buttonGroupItemClassName } from '@gredice/ui/ButtonGroup';
import { Input } from '@gredice/ui/Input';
import { Add } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveKnowledge } from './actions';
import { defaultDatabase, viewLabels } from './databaseModel';
import {
    knowledgeLink,
    knowledgeTemplates,
    safeRelatedPath,
} from './knowledgeModel';

export function KnowledgeCreate({
    sectionId,
    base,
    parentId = null,
    related,
    openChild = false,
    onClose,
}: {
    sectionId: string;
    base: '/knowledge' | '/admin/knowledge';
    parentId?: string | null;
    related?: string;
    openChild?: boolean;
    onClose?: () => void;
}) {
    const [open, setOpen] = useState(openChild);
    function close() {
        setOpen(false);
        onClose?.();
    }
    const [template, setTemplate] = useState('0');
    const [database, setDatabase] = useState(false);
    const [view, setView] = useState<KnowledgeView['type']>('table');
    const [pending, start] = useTransition();
    const [error, setError] = useState('');
    const router = useRouter();
    return (
        <>
            {!openChild && (
                <>
                    <Button
                        size="sm"
                        startDecorator={<Add className="size-4" />}
                        onClick={() => {
                            setDatabase(false);
                            setOpen(true);
                            setError('');
                        }}
                    >
                        {parentId ? 'Podstranica' : 'Nova stranica'}
                    </Button>
                    <Button
                        variant="outlined"
                        size="sm"
                        onClick={() => {
                            setDatabase(true);
                            setOpen(true);
                            setError('');
                        }}
                    >
                        + Nova baza
                    </Button>
                </>
            )}
            <Modal
                open={open}
                onOpenChange={(value) => {
                    if (!value && !pending) close();
                }}
                dismissible={!pending}
                title={
                    database
                        ? 'Nova baza podataka'
                        : parentId
                          ? 'Nova podstranica'
                          : 'Nova stranica'
                }
                className="ph-no-capture max-w-md"
            >
                <form
                    data-knowledge-create=""
                    className="space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (pending) return;
                        const title = String(
                            new FormData(event.currentTarget).get('title') ||
                                '',
                        );
                        const path = safeRelatedPath(related);
                        const body = [
                            path ? knowledgeLink('Povezani zapis', path) : '',
                            database
                                ? ''
                                : knowledgeTemplates[Number(template)].body,
                        ]
                            .filter(Boolean)
                            .join('\n\n');
                        start(async () => {
                            try {
                                const result = await saveKnowledge({
                                    sectionId,
                                    parentId,
                                    kind: database ? 'archive' : 'page',
                                    title,
                                    body,
                                    fields: database
                                        ? { database: defaultDatabase(view) }
                                        : {},
                                    position: 0,
                                    tags: [],
                                });
                                if (!result.ok) {
                                    setError(result.error);
                                    return;
                                }
                                close();
                                router.push(`${base}/${result.item.id}?edit=1`);
                            } catch {
                                setError('Stranica nije spremljena.');
                            }
                        });
                    }}
                >
                    <h2 className="text-lg font-semibold">
                        {database
                            ? 'Nova baza podataka'
                            : parentId
                              ? 'Nova podstranica'
                              : 'Nova stranica'}
                    </h2>
                    {openChild && (
                        <ButtonGroup legend="Vrsta sadržaja">
                            <Button
                                className={buttonGroupItemClassName()}
                                variant={database ? 'plain' : 'solid'}
                                type="button"
                                size="sm"
                                aria-pressed={!database}
                                disabled={pending}
                                onClick={() => setDatabase(false)}
                            >
                                Stranica
                            </Button>
                            <Button
                                className={buttonGroupItemClassName()}
                                variant={database ? 'solid' : 'plain'}
                                type="button"
                                size="sm"
                                aria-pressed={database}
                                disabled={pending}
                                onClick={() => setDatabase(true)}
                            >
                                Baza podataka
                            </Button>
                        </ButtonGroup>
                    )}
                    <Input
                        label="Naslov"
                        name="title"
                        fullWidth
                        required
                        maxLength={512}
                    />
                    {database ? (
                        <SelectItems<KnowledgeView['type']>
                            label="Početni prikaz"
                            value={view}
                            onValueChange={setView}
                            items={viewTypes.map((value) => ({
                                value,
                                label: viewLabels[value],
                            }))}
                        />
                    ) : (
                        <SelectItems
                            label="Predložak"
                            items={knowledgeTemplates.map((t, i) => ({
                                label: t.label,
                                value: String(i),
                            }))}
                            value={template}
                            onValueChange={setTemplate}
                        />
                    )}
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
                        {database ? 'Izradi bazu' : 'Izradi stranicu'}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
