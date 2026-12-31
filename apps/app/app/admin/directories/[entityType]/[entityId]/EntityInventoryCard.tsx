'use client';

import { Input } from '@gredice/ui/Input';
import { Error as ErrorIcon, ExternalLink, Warning } from '@gredice/ui/icons';
import Link from 'next/link';
import { type KeyboardEvent, useActionState, useEffect, useRef } from 'react';
import { SubmitButton } from '../../../../../components/shared/SubmitButton';
import { useStoredText } from '../../../../../components/shared/useStoredText';
import { formText } from '../../../../../lib/utils/formValues';
import { KnownPages } from '../../../../../src/KnownPages';
import type { saveEntityInventory } from '../../(actions)/saveEntityInventory';
import { EntityDetailsPanelCard } from './EntityDetailsPanelCard';

type EntityInventoryCardProps = {
    inventoryConfigId: number;
    inventoryLowCountThreshold: number | null;
    entityInventoryItem?: {
        id: number;
        quantity: number;
        lowCountThreshold: number | null;
        notes?: string | null;
    } | null;
    upsertInventoryAction: (
        formData: FormData,
    ) => ReturnType<typeof saveEntityInventory>;
};

export function EntityInventoryCard({
    inventoryConfigId,
    inventoryLowCountThreshold,
    entityInventoryItem,
    upsertInventoryAction,
}: EntityInventoryCardProps) {
    const inventoryHref = entityInventoryItem
        ? KnownPages.InventoryItem(inventoryConfigId, entityInventoryItem.id)
        : KnownPages.InventoryConfig(inventoryConfigId);
    const quantity = entityInventoryItem?.quantity ?? 0;
    const notes = entityInventoryItem?.notes ?? '';
    const itemId = entityInventoryItem?.id;
    const quantityField = useStoredText(String(quantity), itemId);
    const notesField = useStoredText(notes, itemId);
    const form = useRef<HTMLFormElement>(null);
    const isEnterWaiting = useRef(false);
    const [answer, submit, isSaving] = useActionState(
        async (_previous: unknown, formData: FormData) => {
            formData.set('openedQuantity', quantityField.untouchedText());
            formData.set('openedNotes', notesField.untouchedText());
            const undoQuantity = quantityField.markSent(
                formText(formData, 'quantity'),
            );
            const undoNotes = notesField.markSent(formText(formData, 'notes'));
            const { message, success } = await upsertInventoryAction(formData);
            if (!success) {
                undoQuantity();
                undoNotes();
            }
            return { itemId, message };
        },
        null,
    );

    // The button is locked during a save, and then the browser ignores Enter.
    function keepEnter({ key }: KeyboardEvent) {
        if (isSaving && key === 'Enter') {
            isEnterWaiting.current = true;
        }
    }

    useEffect(() => {
        if (!isSaving && isEnterWaiting.current) {
            isEnterWaiting.current = false;
            form.current?.requestSubmit();
        }
    }, [isSaving]);

    const lowCountThreshold =
        entityInventoryItem?.lowCountThreshold ?? inventoryLowCountThreshold;
    const inventoryIsEmpty = quantity === 0;
    const inventoryIsLow =
        !inventoryIsEmpty &&
        lowCountThreshold !== null &&
        quantity <= lowCountThreshold;
    const inventoryActionLabel = entityInventoryItem
        ? 'Otvori stavku zalihe'
        : 'Otvori stranicu zalihe';
    const inventoryAction = (
        <Link
            href={inventoryHref}
            title={inventoryActionLabel}
            aria-label={inventoryActionLabel}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
            <ExternalLink className="size-3.5" aria-hidden />
        </Link>
    );

    return (
        <EntityDetailsPanelCard title="Zaliha" action={inventoryAction}>
            <form
                ref={form}
                action={submit}
                className="space-y-3 px-4 pt-2"
                // React empties the form after its action, a refused one too.
                onReset={(event) => event.preventDefault()}
                onKeyDown={keepEnter}
                // Unfinished text waits for an Enter of its own.
                onInput={() => {
                    isEnterWaiting.current = false;
                }}
            >
                <div className="space-y-1.5">
                    <Input
                        ref={quantityField.field}
                        name="quantity"
                        label="Količina"
                        type="number"
                        min={0}
                        required
                        defaultValue={quantity}
                        fullWidth
                    />
                    {inventoryIsEmpty && (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <ErrorIcon
                                className="size-3.5 text-red-500"
                                aria-hidden
                            />
                            <span>Nema zalihe</span>
                        </p>
                    )}
                    {inventoryIsLow && (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Warning
                                className="size-3.5 text-amber-500"
                                aria-hidden
                            />
                            <span>Niska zaliha</span>
                        </p>
                    )}
                </div>
                <Input
                    ref={notesField.field}
                    name="notes"
                    label="Bilješka"
                    defaultValue={notes}
                    fullWidth
                />
                <SubmitButton size="sm" fullWidth pendingLabel="Spremanje…">
                    {entityInventoryItem ? 'Ažuriraj zalihu' : 'Dodaj u zalihu'}
                </SubmitButton>
                {answer?.message && answer.itemId === itemId && (
                    <p role="alert" className="text-sm text-red-600">
                        {answer.message}
                    </p>
                )}
            </form>
        </EntityDetailsPanelCard>
    );
}
