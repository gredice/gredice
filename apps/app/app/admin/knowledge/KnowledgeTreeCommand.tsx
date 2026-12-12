import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { useState, useTransition } from 'react';
import type { PageCommand } from './KnowledgeTreeMenu';
import { hasKnowledgeDraft } from './knowledgeDrafts';
import type { Summary } from './knowledgeModel';
import { blockedPage } from './useKnowledgeTreeMove';

type Result = Promise<
    { ok: true; item: { id: string } } | { ok: false; error: string }
>;
export type TreeCommands = {
    rename: (id: string, version: number, title: string) => Result;
    duplicate: (id: string, version: number) => Result;
    trash: (id: string, version: number) => Result;
};

const labels = {
    rename: 'Preimenuj',
    duplicate: 'Dupliciraj',
    trash: 'Premjesti u smeće',
};

export function KnowledgeTreeCommand({
    action,
    row,
    commands,
    close,
}: {
    row: Summary;
    action: PageCommand;
    commands: TreeCommands;
    close: (copy?: string) => void;
}) {
    const [error, setError] = useState('');
    const [pending, start] = useTransition();
    const [title, setTitle] = useState(row.title);
    return (
        <Modal
            open
            title={labels[action]}
            className="ph-no-capture max-w-md"
            dismissible={!pending}
            onOpenChange={(open) => {
                if (!pending && !open) close();
            }}
        >
            <form
                className="space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (pending) return;
                    if (action === 'trash' && hasKnowledgeDraft()) {
                        setError(
                            'Najprije spremite promjene i dovršite komentar.',
                        );
                        return;
                    }
                    if (blockedPage(row.id)) {
                        setError(
                            'Najprije spremite promjene na ovoj stranici.',
                        );
                        return;
                    }
                    setError('');
                    start(async () => {
                        try {
                            const result =
                                action === 'rename'
                                    ? await commands.rename(
                                          row.id,
                                          row.version,
                                          title.trim(),
                                      )
                                    : await commands[action](
                                          row.id,
                                          row.version,
                                      );
                            if (!result.ok) setError(result.error);
                            else
                                close(
                                    action === 'duplicate'
                                        ? result.item.id
                                        : undefined,
                                );
                        } catch {
                            setError(
                                'Promjena nije spremljena. Pokušajte ponovno.',
                            );
                        }
                    });
                }}
            >
                <h2 className="pr-8 text-base font-semibold [overflow-wrap:anywhere]">
                    {labels[action]} · {row.title}
                </h2>
                {action === 'rename' && (
                    <Input
                        label="Naziv stranice"
                        fullWidth
                        required
                        maxLength={512}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        disabled={pending}
                    />
                )}
                {action === 'duplicate' && (
                    <p className="text-sm text-muted-foreground">
                        {row.isDatabase
                            ? 'Kopira se struktura baze bez zapisa.'
                            : 'Podstranice se neće kopirati.'}
                    </p>
                )}
                {action === 'trash' && (
                    <p className="text-sm text-muted-foreground">
                        Stranicu možete vratiti iz smeća.
                    </p>
                )}
                {error && (
                    <p className="text-sm text-red-600" role="alert">
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        type="button"
                        variant="plain"
                        disabled={pending}
                        onClick={() => close()}
                    >
                        Odustani
                    </Button>
                    <Button
                        type="submit"
                        color={action === 'trash' ? 'error' : 'primary'}
                        loading={pending}
                        disabled={
                            action === 'rename' &&
                            (!title.trim() || title.trim() === row.title)
                        }
                    >
                        {labels[action]}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
