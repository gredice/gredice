'use client';

import {
    DEFAULT_HARVEST_LABEL_PRESET,
    type FieldOperationLabelData,
    getLabelPrinterAvailabilityMessage,
} from '@gredice/label-printer';
import { Button, type ButtonProps } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import {
    Add,
    Down,
    LinkOff,
    Printer,
    Remove,
    Reset,
    Warning,
} from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useState } from 'react';
import { FarmViewPicker } from '../../components/FarmViewPicker';
import { FieldOperationLabelPreviewCanvas } from '../../components/labels/FieldOperationLabelPreviewCanvas';
import { sharedLabelPrinter } from '../../components/labels/sharedLabelPrinter';
import {
    getLabelPrinterWarning,
    LabelPrinterStatusSummary,
} from './LabelPrinterStatusSummary';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import { getScheduleLocationLabel } from './scheduleEntry';
import type { SchedulePrintLabel } from './scheduleLabels';

// Keep the checkbox graphic compact while making its whole target touchable.
const selectionClassName =
    'relative inline-flex size-11 cursor-pointer items-center justify-center rounded-xl border-0 hover:bg-muted before:absolute before:size-5 before:rounded-md before:border before:border-primary data-[checked]:bg-transparent data-[checked]:before:bg-primary data-[indeterminate]:bg-transparent data-[indeterminate]:before:bg-primary [&>span]:relative';

function getErrorMessage(error: unknown) {
    if (error instanceof Error && error.message) {
        return error.message;
    }

    return 'Pisač nije odgovorio. Pokušaj ponovno.';
}

function getLabelPreviewItems(labels: SchedulePrintLabel[]) {
    const keyCounts = new Map<string, number>();
    const items: Array<{
        key: string;
        label: SchedulePrintLabel;
        position: number;
    }> = [];
    let position = 0;

    for (const label of labels) {
        position += 1;
        const baseKey = [
            label.farmId,
            label.raisedBedPhysicalId,
            label.fieldLabel,
            label.detailLabel,
            label.plantSortName,
            label.dateLabel ?? '',
            label.traceLinkIds?.join(',') ??
                label.traceLinkId ??
                label.traceUrl ??
                '',
        ].join('|');
        const count = keyCounts.get(baseKey) ?? 0;
        keyCounts.set(baseKey, count + 1);

        items.push({
            key: count === 0 ? baseKey : `${baseKey}|${count + 1}`,
            label,
            position,
        });
    }

    return items;
}

function getTraceLinkIds(labels: FieldOperationLabelData[]) {
    return Array.from(
        new Set(
            labels
                .flatMap((label) => label.traceLinkIds ?? [label.traceLinkId])
                .filter(
                    (traceLinkId): traceLinkId is number =>
                        typeof traceLinkId === 'number',
                ),
        ),
    );
}

interface FieldOperationPrintModalProps {
    title: string;
    defaultOpen?: boolean;
    sowingLabelCount?: number;
    description: ReactNode;
    labelData: SchedulePrintLabel | SchedulePrintLabel[];
    triggerLabel?: string;
    triggerStartDecorator?: ReactNode;
    triggerVariant?: ButtonProps['variant'];
    triggerSize?: ButtonProps['size'];
    triggerClassName?: string;
    printButtonLabel?: string;
    onPrintSuccess?: (traceLinkIds: number[]) => Promise<unknown>;
}

export function FieldOperationPrintModal({
    title,
    defaultOpen = false,
    sowingLabelCount,
    description,
    labelData,
    triggerLabel = 'Etiketa',
    triggerStartDecorator,
    triggerVariant = 'outlined',
    triggerSize = 'lg',
    triggerClassName,
    printButtonLabel,
    onPrintSuccess,
}: FieldOperationPrintModalProps) {
    const labels = Array.isArray(labelData) ? labelData : [labelData];
    const multipleFarms = new Set(labels.map((label) => label.farmId)).size > 1;
    const labelPreviewItems = getLabelPreviewItems(labels);
    const [isOpen, setIsOpen] = useState(defaultOpen);
    const [view, setView] = useState<'all' | 'sowing' | 'harvest'>('all');
    const [preview, setPreview] = useState<string | null>(null);
    const [pendingTraces, setPendingTraces] = useState<number[] | null>(null);
    const [busy, setBusy] = useState(false);
    const groups = new Map<
        string,
        { bed: string; kind: string; items: typeof labelPreviewItems }
    >();
    for (const item of labelPreviewItems) {
        const sowing = item.position <= (sowingLabelCount ?? 0);
        if ((view === 'sowing' && !sowing) || (view === 'harvest' && sowing))
            continue;
        const kind =
            sowingLabelCount === undefined ? '' : sowing ? 'Sijanje' : 'Berba';
        const { farmId, raisedBedPhysicalId } = item.label;
        const bed = getScheduleLocationLabel(
            multipleFarms,
            farmId ?? null,
            raisedBedPhysicalId,
        );
        const key = `${kind}|${farmId}|${raisedBedPhysicalId}`;
        const group = groups.get(key) ?? { bed, kind, items: [] };
        group.items.push(item);
        groups.set(key, group);
    }
    const visibleItems = [...groups.values()].flatMap((group) => group.items);
    const [excludedLabelKeys, setExcludedLabelKeys] = useState<Set<string>>(
        () => new Set(),
    );
    const [labelCopies, setLabelCopies] = useState<Record<string, number>>({});
    const [snapshot, setSnapshot] = useState(() =>
        sharedLabelPrinter.getSnapshot(),
    );
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isDisconnecting, setIsDisconnecting] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const selectedLabelPreviewItems = visibleItems.filter(
        (item) => !excludedLabelKeys.has(item.key),
    );
    const selectedLabels = selectedLabelPreviewItems.flatMap((item) =>
        Array.from({ length: labelCopies[item.key] ?? 1 }, () => item.label),
    );
    const allLabelsSelected =
        selectedLabelPreviewItems.length > 0 &&
        selectedLabelPreviewItems.length === visibleItems.length;
    const someLabelsSelected = selectedLabels.length > 0 && !allLabelsSelected;

    useEffect(() => {
        return sharedLabelPrinter.subscribe(setSnapshot);
    }, []);

    const handleOpenChange = (open: boolean) => {
        setIsOpen(open);
        if (open && snapshot.isConnected) {
            void sharedLabelPrinter.refresh().catch(() => undefined);
        }
    };

    const handleConnect = async () => {
        setActionError(null);
        setSuccessMessage(null);

        try {
            await sharedLabelPrinter.connect();
        } catch (error) {
            setActionError(getErrorMessage(error));
        }
    };

    const handleRefresh = async () => {
        setActionError(null);
        setSuccessMessage(null);
        setIsRefreshing(true);

        try {
            await sharedLabelPrinter.refresh();
        } catch (error) {
            setActionError(getErrorMessage(error));
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleDisconnect = async () => {
        setActionError(null);
        setSuccessMessage(null);
        setIsDisconnecting(true);

        try {
            await sharedLabelPrinter.disconnect();
        } catch (error) {
            setActionError(getErrorMessage(error));
        } finally {
            setIsDisconnecting(false);
        }
    };

    const locked = busy || snapshot.isPrinting || pendingTraces !== null;
    function changeSelection(
        items: typeof labelPreviewItems,
        included: boolean,
    ) {
        setSuccessMessage(null);
        setExcludedLabelKeys((previous) => {
            const next = new Set(previous);
            for (const item of items) {
                if (included) next.delete(item.key);
                else next.add(item.key);
            }
            return next;
        });
    }
    function changeCopies(key: string, value: number) {
        setSuccessMessage(null);
        setLabelCopies((current) => ({
            ...current,
            [key]: Number.isFinite(value)
                ? Math.min(99, Math.max(1, Math.floor(value)))
                : 1,
        }));
    }
    async function recordTraces(ids: number[]) {
        if (!onPrintSuccess) return;
        setBusy(true);
        setActionError(null);
        try {
            await onPrintSuccess(ids);
            setPendingTraces(null);
            setSuccessMessage('Etikete su poslane na pisač.');
        } catch {
            setPendingTraces(ids);
            setActionError(
                'Etikete su poslane na pisač, ali evidencija ispisa nije spremljena.',
            );
        } finally {
            setBusy(false);
        }
    }

    const handlePrint = async () => {
        if (locked) return;
        setActionError(null);
        setSuccessMessage(null);

        if (selectedLabels.length === 0) {
            setActionError('Odaberite barem jednu etiketu za ispis.');
            return;
        }

        try {
            setBusy(true);
            if (selectedLabels.length === 1) {
                const firstLabel = selectedLabels.at(0);
                if (!firstLabel) {
                    setActionError('Nema etiketa za ispis.');
                    return;
                }

                await sharedLabelPrinter.printFieldOperationLabel(firstLabel, {
                    preset: DEFAULT_HARVEST_LABEL_PRESET,
                });
            } else {
                await sharedLabelPrinter.printFieldOperationLabels(
                    selectedLabels,
                    {
                        preset: DEFAULT_HARVEST_LABEL_PRESET,
                    },
                );
            }

            const traceLinkIds = getTraceLinkIds(selectedLabels);
            if (traceLinkIds.length > 0 && onPrintSuccess) {
                await recordTraces(traceLinkIds);
                return;
            }
            setSuccessMessage(
                selectedLabels.length === 1
                    ? 'Etiketa je poslana na pisač.'
                    : 'Etikete su poslane na pisač.',
            );
        } catch (error) {
            setActionError(
                `Ispis je prekinut. Provjeri što je već ispisano prije ponovnog slanja. ${getErrorMessage(error)}`,
            );
        } finally {
            setBusy(false);
        }
    };

    const availabilityMessage = snapshot.availability.supported
        ? null
        : getLabelPrinterAvailabilityMessage(snapshot.availability);
    const printerWarning = getLabelPrinterWarning(snapshot);
    const canPrint =
        snapshot.isConnected &&
        !snapshot.isConnecting &&
        !locked &&
        selectedLabels.length > 0 &&
        snapshot.paperInserted !== false &&
        snapshot.lidClosed !== false;
    const resolvedPrintButtonLabel =
        printButtonLabel ??
        (labels.length === 1
            ? selectedLabels.length === 1
                ? 'Ispiši etiketu'
                : 'Ispiši etikete'
            : 'Ispiši odabrane etikete');
    const printButtonText =
        labels.length > 1 || selectedLabels.length > 1
            ? `${resolvedPrintButtonLabel} (${selectedLabels.length})`
            : resolvedPrintButtonLabel;

    return (
        <Modal
            title={title}
            open={isOpen}
            dismissible={!busy && !snapshot.isPrinting}
            onOpenChange={handleOpenChange}
            className="md:max-w-xl md:rounded-2xl"
            trigger={
                <Button
                    variant={triggerVariant}
                    size={triggerSize}
                    type="button"
                    className={cx(
                        'min-h-11 rounded-xl px-3 text-sm',
                        triggerClassName,
                    )}
                    startDecorator={triggerStartDecorator}
                >
                    <span>{triggerLabel}</span>
                </Button>
            }
        >
            <div className="space-y-4">
                <header className="flex items-center justify-between gap-2 md:pr-6">
                    <div className="min-w-0 flex-1">
                        <h2 className="farm-dialog-title">{title}</h2>
                        <div className="mt-1 text-sm text-muted-foreground">
                            {description}
                        </div>
                    </div>
                    {sowingLabelCount !== undefined &&
                        labels.length > 0 &&
                        !locked && (
                            <FarmViewPicker
                                className="shrink-0 max-[359px]:px-2 max-[359px]:text-xs"
                                value={view}
                                label="Vrsta etikete"
                                options={[
                                    {
                                        value: 'all',
                                        label: 'Sve',
                                        icon: 'tags',
                                    },
                                    {
                                        value: 'sowing',
                                        label: 'Sijanje',
                                        icon: 'sprout',
                                    },
                                    {
                                        value: 'harvest',
                                        label: 'Berba',
                                        icon: 'basket',
                                    },
                                ]}
                                onValueChange={(value) => {
                                    setView(value);
                                    setSuccessMessage(null);
                                }}
                            />
                        )}
                </header>
                {labels.length > 0 &&
                    (availabilityMessage ? (
                        <p className="farm-empty">{availabilityMessage}</p>
                    ) : snapshot.isConnected ? (
                        <details className="farm-panel group">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                                {printerWarning ? (
                                    <Warning
                                        aria-hidden
                                        className="size-4 shrink-0 text-amber-900 dark:text-amber-200"
                                    />
                                ) : (
                                    <Printer
                                        aria-hidden
                                        className="size-4 shrink-0 text-green-800 dark:text-green-200"
                                    />
                                )}
                                {printerWarning ?? 'Pisač povezan'}
                                <Down
                                    aria-hidden
                                    className="ml-auto size-4 shrink-0 group-open:rotate-180"
                                />
                            </summary>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
                                <LabelPrinterStatusSummary
                                    snapshot={snapshot}
                                />
                                <div className="flex items-center gap-1">
                                    <Button
                                        variant="plain"
                                        size="lg"
                                        type="button"
                                        aria-label="Osvježi stanje"
                                        title="Osvježi stanje"
                                        className="size-11 rounded-xl px-0"
                                        onClick={handleRefresh}
                                        loading={isRefreshing}
                                        disabled={
                                            isRefreshing ||
                                            locked ||
                                            isDisconnecting
                                        }
                                    >
                                        <Reset aria-hidden className="size-4" />
                                    </Button>
                                    <Button
                                        variant="plain"
                                        size="lg"
                                        type="button"
                                        aria-label="Prekini vezu"
                                        title="Prekini vezu"
                                        className="size-11 rounded-xl px-0"
                                        onClick={handleDisconnect}
                                        loading={isDisconnecting}
                                        disabled={
                                            isDisconnecting ||
                                            locked ||
                                            isRefreshing
                                        }
                                    >
                                        <LinkOff
                                            aria-hidden
                                            className="size-4"
                                        />
                                    </Button>
                                </div>
                            </div>
                        </details>
                    ) : (
                        <div className="farm-panel flex min-h-11 items-center gap-2 px-3 text-sm font-semibold">
                            <LinkOff
                                aria-hidden
                                className="size-4 shrink-0 text-muted-foreground"
                            />
                            Pisač nije povezan
                        </div>
                    ))}
                {visibleItems.length === 0 ? (
                    <p className="farm-empty text-center">
                        {labels.length === 0
                            ? 'Za odabrani dan nema etiketa.'
                            : 'Nema etiketa odabrane vrste.'}
                    </p>
                ) : (
                    <>
                        {labels.length > 1 && (
                            <div className="flex min-h-11 flex-wrap items-center justify-between gap-1 text-sm">
                                <span className="font-semibold">
                                    Odabrano {selectedLabelPreviewItems.length}{' '}
                                    od {visibleItems.length}
                                </span>
                                <Checkbox
                                    className={selectionClassName}
                                    checked={
                                        allLabelsSelected
                                            ? true
                                            : someLabelsSelected
                                              ? 'indeterminate'
                                              : false
                                    }
                                    disabled={locked}
                                    label={
                                        allLabelsSelected
                                            ? 'Poništi sve'
                                            : 'Odaberi sve'
                                    }
                                    onCheckedChange={(value) =>
                                        changeSelection(
                                            visibleItems,
                                            value === true,
                                        )
                                    }
                                />
                            </div>
                        )}
                        {[...groups].map(([key, { bed, kind, items }]) => {
                            const selected = items.filter(
                                (item) => !excludedLabelKeys.has(item.key),
                            ).length;
                            return (
                                <section key={key} className="farm-list">
                                    <header className="flex min-h-12 items-center justify-between gap-2 bg-muted/50 pr-3 pl-1">
                                        <Checkbox
                                            className={selectionClassName}
                                            aria-label={`${bed} ${kind}`.trim()}
                                            label={bed}
                                            disabled={locked}
                                            checked={
                                                selected === items.length
                                                    ? true
                                                    : selected === 0
                                                      ? false
                                                      : 'indeterminate'
                                            }
                                            onCheckedChange={(value) =>
                                                changeSelection(
                                                    items,
                                                    value === true,
                                                )
                                            }
                                        />
                                        <span className="text-xs font-semibold text-primary">
                                            {kind}
                                        </span>
                                    </header>
                                    {items.map((item) => {
                                        const included = !excludedLabelKeys.has(
                                            item.key,
                                        );
                                        const copies =
                                            labelCopies[item.key] ?? 1;
                                        const expanded = preview === item.key;
                                        return (
                                            <div
                                                key={item.key}
                                                className="px-1 py-1.5"
                                            >
                                                <div className="flex items-center gap-1">
                                                    <Checkbox
                                                        aria-label={`Uključi etiketu #${item.position}`}
                                                        className={
                                                            selectionClassName
                                                        }
                                                        checked={included}
                                                        disabled={locked}
                                                        onCheckedChange={(
                                                            value,
                                                        ) =>
                                                            changeSelection(
                                                                [item],
                                                                value === true,
                                                            )
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        aria-expanded={expanded}
                                                        className="min-h-11 min-w-0 grow rounded-lg px-1 text-left hover:bg-muted [overflow-wrap:anywhere]"
                                                        onClick={() =>
                                                            setPreview(
                                                                expanded
                                                                    ? null
                                                                    : item.key,
                                                            )
                                                        }
                                                    >
                                                        <span className="block text-sm font-semibold">
                                                            {
                                                                item.label
                                                                    .plantSortName
                                                            }
                                                        </span>
                                                        <span className="block text-xs text-muted-foreground">
                                                            Polje{' '}
                                                            {
                                                                item.label
                                                                    .fieldLabel
                                                            }{' '}
                                                            ·{' '}
                                                            {
                                                                item.label
                                                                    .detailLabel
                                                            }{' '}
                                                            ·{' '}
                                                            {expanded
                                                                ? 'sakrij'
                                                                : 'pregled'}
                                                        </span>
                                                    </button>
                                                    <div className="flex shrink-0 items-center">
                                                        <Button
                                                            type="button"
                                                            size="lg"
                                                            variant="soft"
                                                            className="size-11 rounded-xl p-0"
                                                            aria-label={`Smanji broj primjeraka etikete #${item.position}`}
                                                            disabled={
                                                                !included ||
                                                                locked ||
                                                                copies <= 1
                                                            }
                                                            onClick={() =>
                                                                changeCopies(
                                                                    item.key,
                                                                    copies - 1,
                                                                )
                                                            }
                                                        >
                                                            <Remove
                                                                aria-hidden
                                                                className="size-4"
                                                            />
                                                        </Button>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={99}
                                                            step={1}
                                                            inputMode="numeric"
                                                            aria-label={`Broj primjeraka etikete #${item.position}`}
                                                            value={copies}
                                                            disabled={
                                                                !included ||
                                                                locked
                                                            }
                                                            className="size-11 min-w-0 appearance-none rounded-xl text-center text-base font-semibold tabular-nums focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [appearance:textfield] disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none"
                                                            onChange={(event) =>
                                                                changeCopies(
                                                                    item.key,
                                                                    event.target
                                                                        .valueAsNumber,
                                                                )
                                                            }
                                                        />
                                                        <Button
                                                            type="button"
                                                            size="lg"
                                                            variant="soft"
                                                            className="size-11 rounded-xl p-0"
                                                            aria-label={`Povećaj broj primjeraka etikete #${item.position}`}
                                                            disabled={
                                                                !included ||
                                                                locked ||
                                                                copies >= 99
                                                            }
                                                            onClick={() =>
                                                                changeCopies(
                                                                    item.key,
                                                                    copies + 1,
                                                                )
                                                            }
                                                        >
                                                            <Add
                                                                aria-hidden
                                                                className="size-4"
                                                            />
                                                        </Button>
                                                    </div>
                                                </div>
                                                {expanded && (
                                                    <FieldOperationLabelPreviewCanvas
                                                        labelData={item.label}
                                                        className="mx-auto my-2 block w-full max-w-sm rounded-xl border bg-white shadow-xs"
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </section>
                            );
                        })}
                        <ScheduleDialogFooter className="space-y-2">
                            {snapshot.isPrinting && snapshot.progress && (
                                <p role="status" className="text-xs">
                                    Ispis u tijeku · {snapshot.progress.page}/
                                    {snapshot.progress.pagesTotal} ·{' '}
                                    {snapshot.progress.pagePrintProgress}%
                                </p>
                            )}
                            {(actionError || snapshot.lastError) && (
                                <p
                                    role="alert"
                                    className="text-sm text-red-700 dark:text-red-300"
                                >
                                    {actionError ?? snapshot.lastError}
                                </p>
                            )}
                            {successMessage && (
                                <p
                                    role="status"
                                    className="text-sm text-green-700 dark:text-green-300"
                                >
                                    {successMessage}
                                </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p
                                        className="text-sm font-semibold"
                                        aria-live="polite"
                                    >
                                        Ukupno primjeraka ·{' '}
                                        {selectedLabels.length}
                                    </p>
                                </div>
                                {pendingTraces ? (
                                    <Button
                                        type="button"
                                        size="lg"
                                        disabled={busy}
                                        loading={busy}
                                        className="rounded-xl px-3 text-sm"
                                        onClick={() =>
                                            recordTraces(pendingTraces)
                                        }
                                    >
                                        Ponovi samo evidenciju
                                    </Button>
                                ) : !snapshot.isConnected ? (
                                    <Button
                                        size="lg"
                                        className="rounded-xl px-3 text-sm"
                                        type="button"
                                        startDecorator={
                                            <Printer
                                                aria-hidden
                                                className="size-4"
                                            />
                                        }
                                        onClick={handleConnect}
                                        loading={snapshot.isConnecting}
                                        disabled={
                                            !!availabilityMessage ||
                                            snapshot.isConnecting ||
                                            busy
                                        }
                                    >
                                        Poveži pisač
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        size="lg"
                                        className="rounded-xl px-3 text-sm"
                                        startDecorator={
                                            <Printer
                                                aria-hidden
                                                className="size-4"
                                            />
                                        }
                                        onClick={handlePrint}
                                        loading={busy || snapshot.isPrinting}
                                        disabled={!canPrint}
                                    >
                                        {printButtonText}
                                    </Button>
                                )}
                            </div>
                        </ScheduleDialogFooter>
                    </>
                )}
            </div>
        </Modal>
    );
}

export default FieldOperationPrintModal;
