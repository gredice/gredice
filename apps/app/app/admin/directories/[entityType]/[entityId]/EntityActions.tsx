'use client';

import type { SelectEntity } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Delete,
    Edit,
    ExternalLink,
    Megaphone,
    MoreHorizontal,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { Row } from '@gredice/ui/Row';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { KnownPages } from '../../../../../src/KnownPages';
import { updateEntityStateAction } from '../../../../(actions)/entityActions';
import {
    type EntityImportResult,
    failedEntityImport,
} from '../../(actions)/entityImportResult';
import { EntityDeleteDialog } from './EntityDeleteDialog';
import { useEntityDetailsSave } from './EntityDetailsSaveContext';
import { EntityImportForm } from './EntityImportForm';
import { EntityImportSummary } from './EntityImportSummary';

export function EntityActions({
    entity,
    entityName,
    entityType,
    importAction,
    deleteAction,
}: {
    entity: SelectEntity;
    entityName: string;
    entityType: string;
    importAction: (formData: FormData) => Promise<EntityImportResult>;
    deleteAction: () => Promise<void>;
}) {
    const [state, setState] = useState(entity.state);
    const [error, setError] = useState<string | null>(null);
    const [asksToDelete, setAsksToDelete] = useState(false);
    const [isDeleting, startDeleting] = useTransition();
    // The form goes away with the menu, so its answer is kept and shown here.
    const [importResult, runImport, isImporting] = useActionState(
        async (_previous: EntityImportResult | null, formData: FormData) => {
            try {
                return await importAction(formData);
            } catch (caught) {
                unstable_rethrow(caught);
                console.error('Failed to import entity', caught);
                return {
                    ...failedEntityImport,
                    message:
                        'Uvoz nije potvrđen. Osvježi stranicu i provjeri zapis prije novog pokušaja.',
                };
            }
        },
        null,
    );
    const { trackSave } = useEntityDetailsSave();

    async function changeState(newState: string) {
        const previousState = state;
        setState(newState);
        setError(null);
        try {
            await trackSave(async () => {
                const result = await updateEntityStateAction({
                    id: entity.id,
                    state: newState,
                });
                if (!result.success) {
                    throw new Error(
                        result.message ?? 'Promjena statusa nije uspjela.',
                    );
                }
            });
        } catch (caught) {
            setState(previousState);
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Promjena statusa nije uspjela.',
            );
        }
    }

    function handleDelete() {
        setError(null);
        startDeleting(async () => {
            try {
                await deleteAction();
            } catch (caught) {
                // A redirect after the deletion also arrives as an error.
                unstable_rethrow(caught);
                console.error('Failed to delete entity', caught);
                setError(
                    'Zapis nije obrisan. Osvježi stranicu i pokušaj ponovno.',
                );
            }
        });
    }

    const isPublished = state === 'published';
    const shownImport = isImporting ? null : importResult;

    return (
        <Row
            spacing={2}
            className={cx(
                'items-center',
                shownImport && 'flex-1 flex-wrap justify-end',
            )}
        >
            {error && (
                <span className="text-sm text-red-600" role="alert">
                    {error}
                </span>
            )}
            {shownImport && (
                <div className="max-w-md">
                    <EntityImportSummary result={shownImport} />
                </div>
            )}
            <Link
                href={KnownPages.DirectoryEntityPreview(entityType, entity.id)}
                target="_blank"
            >
                <Button
                    variant="outlined"
                    size="sm"
                    startDecorator={<ExternalLink className="size-4" />}
                >
                    Preview
                </Button>
            </Link>
            {!isPublished && (
                <Button
                    variant="solid"
                    size="sm"
                    startDecorator={<Megaphone className="size-4" />}
                    onClick={() => changeState('published')}
                >
                    Objavi
                </Button>
            )}
            <DropdownMenu>
                <DropdownMenuTrigger asChild disabled={isDeleting}>
                    <IconButton
                        variant="plain"
                        title="Više opcija"
                        loading={isDeleting}
                    >
                        {!isDeleting && <MoreHorizontal className="size-5" />}
                    </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                    {isPublished && (
                        <>
                            <DropdownMenuLabel className="text-muted-foreground text-xs">
                                Status
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                                onSelect={() => changeState('draft')}
                                startDecorator={
                                    <Edit className="size-4 shrink-0" />
                                }
                            >
                                Vrati u izradu
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                        </>
                    )}
                    <DropdownMenuLabel className="text-muted-foreground text-xs">
                        Uvoz podataka
                    </DropdownMenuLabel>
                    <div className="px-2 pb-2 pt-1">
                        <EntityImportForm
                            importAction={runImport}
                            isImporting={isImporting}
                        />
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onSelect={() => setAsksToDelete(true)}
                        className="text-red-600 focus:bg-red-50 focus:text-red-700"
                    >
                        <Row spacing={2} className="items-center">
                            <Delete className="size-4 shrink-0" />
                            <span>Obriši</span>
                        </Row>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {asksToDelete && (
                <EntityDeleteDialog
                    entityId={entity.id}
                    entityName={entityName}
                    onClose={() => setAsksToDelete(false)}
                    onConfirm={handleDelete}
                />
            )}
        </Row>
    );
}
