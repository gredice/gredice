'use client';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Add } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveKnowledge } from './actions';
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
}: {
    sectionId: string;
    base: '/knowledge' | '/admin/knowledge';
    parentId?: string | null;
    related?: string;
}) {
    const [open, setOpen] = useState(false);
    const [template, setTemplate] = useState('0');
    const [pending, start] = useTransition();
    const [error, setError] = useState('');
    const router = useRouter();
    return (
        <>
            <Button
                startDecorator={<Add className="size-4" />}
                onClick={() => {
                    setOpen(true);
                    setError('');
                }}
            >
                {parentId ? 'Podstranica' : 'Nova stranica'}
            </Button>
            <Modal
                open={open}
                onOpenChange={setOpen}
                dismissible={!pending}
                title="Nova stranica"
                className="ph-no-capture max-w-md"
            >
                <form
                    data-knowledge-create=""
                    className="space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        const title = String(
                            new FormData(event.currentTarget).get('title') ||
                                '',
                        );
                        const path = safeRelatedPath(related);
                        const body = [
                            path ? knowledgeLink('Povezani zapis', path) : '',
                            knowledgeTemplates[Number(template)].body,
                        ]
                            .filter(Boolean)
                            .join('\n\n');
                        start(async () => {
                            try {
                                const result = await saveKnowledge({
                                    sectionId,
                                    parentId,
                                    kind: 'page',
                                    title,
                                    body,
                                    fields: {},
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
                                setError('Stranica nije spremljena.');
                            }
                        });
                    }}
                >
                    <h2 className="text-lg font-semibold">Nova stranica</h2>
                    <Input
                        label="Naslov"
                        name="title"
                        fullWidth
                        required
                        maxLength={512}
                    />
                    <SelectItems
                        label="Predložak"
                        items={knowledgeTemplates.map((t, i) => ({
                            label: t.label,
                            value: String(i),
                        }))}
                        value={template}
                        onValueChange={setTemplate}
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
                        Izradi stranicu
                    </Button>
                </form>
            </Modal>
        </>
    );
}
