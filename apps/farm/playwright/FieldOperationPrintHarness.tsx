import type { FieldOperationLabelData } from '@gredice/label-printer';
import { useEffect, useState } from 'react';
import { FieldOperationPrintModal } from '../app/schedule/FieldOperationPrintModal';
import { sharedLabelPrinter } from '../components/labels/sharedLabelPrinter';

export function FieldOperationPrintHarness({
    labels,
    failFirstTrace = false,
    sowingLabelCount,
}: {
    failFirstTrace?: boolean;
    sowingLabelCount?: number;
    labels: FieldOperationLabelData[];
}) {
    const [printCalls, setPrintCalls] = useState(0);
    const [recordCalls, setRecordCalls] = useState(0);
    const [printedLabels, setPrintedLabels] = useState<
        FieldOperationLabelData[]
    >([]);
    const [printedTraceIds, setPrintedTraceIds] = useState<number[]>([]);
    const [originals] = useState(() => {
        const methods = {
            getSnapshot: sharedLabelPrinter.getSnapshot,
            subscribe: sharedLabelPrinter.subscribe,
            refresh: sharedLabelPrinter.refresh,
            printFieldOperationLabel:
                sharedLabelPrinter.printFieldOperationLabel,
            printFieldOperationLabels:
                sharedLabelPrinter.printFieldOperationLabels,
        };
        sharedLabelPrinter.getSnapshot = () => ({
            availability: { supported: true },
            isConnected: true,
            isConnecting: false,
            isPrinting: false,
            paperInserted: true,
            lidClosed: true,
        });
        sharedLabelPrinter.subscribe = () => () => {};
        sharedLabelPrinter.refresh = async () =>
            sharedLabelPrinter.getSnapshot();
        sharedLabelPrinter.printFieldOperationLabel = async (label) => {
            setPrintCalls((value) => value + 1);
            setPrintedLabels([label]);
        };
        sharedLabelPrinter.printFieldOperationLabels = async (items) => {
            setPrintCalls((value) => value + 1);
            setPrintedLabels(items);
        };
        return methods;
    });
    useEffect(
        () => () => {
            Object.assign(sharedLabelPrinter, originals);
        },
        [originals],
    );
    return (
        <>
            <FieldOperationPrintModal
                title="Ispis grupe berbe"
                description="Odaberite etikete i broj primjeraka."
                labelData={labels}
                sowingLabelCount={sowingLabelCount}
                triggerLabel="Otvori ispis grupe"
                onPrintSuccess={async (ids) => {
                    setRecordCalls((value) => value + 1);
                    if (failFirstTrace && recordCalls === 0)
                        throw new Error('test trace error');
                    setPrintedTraceIds(ids);
                }}
            />
            <output aria-label="Broj ispisa">{printCalls}</output>
            <output aria-label="Broj pokušaja evidencije">{recordCalls}</output>
            <output aria-label="Poslane etikete">
                {JSON.stringify(printedLabels.map((label) => label.fieldLabel))}
            </output>
            <output aria-label="Evidentirani tragovi">
                {JSON.stringify(printedTraceIds)}
            </output>
        </>
    );
}
