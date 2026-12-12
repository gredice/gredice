import { Printer } from '@gredice/ui/icons';
import { markHarvestTraceLabelsPrintedAction } from './actions';
import { FieldOperationPrintModal } from './FieldOperationPrintModal';
import type {
    FarmScheduleDayData,
    getFarmScheduleOperationsData,
    getFarmSchedulePlantSorts,
} from './scheduleData';
import { formatScheduleLabelDate } from './scheduleLabelDate';
import { buildScheduleLabelPrintData } from './scheduleLabels';

interface ScheduleLabelPrintSectionProps {
    dayDataPromise: Promise<FarmScheduleDayData>;
    operationsDataPromise: ReturnType<typeof getFarmScheduleOperationsData>;
    plantSortsPromise: ReturnType<typeof getFarmSchedulePlantSorts>;
    dateKey: string;
    defaultOpen?: boolean;
}

export async function ScheduleLabelPrintSection({
    dayDataPromise,
    operationsDataPromise,
    plantSortsPromise,
    dateKey,
    defaultOpen,
}: ScheduleLabelPrintSectionProps) {
    const [dayData, operationsData, plantSorts] = await Promise.all([
        dayDataPromise,
        operationsDataPromise,
        plantSortsPromise,
    ]);
    const printData = await buildScheduleLabelPrintData(
        dayData,
        plantSorts,
        operationsData,
        dateKey,
    );
    return (
        <FieldOperationPrintModal
            title="Dnevne etikete"
            labelData={printData.labels}
            sowingLabelCount={printData.sowingLabelCount}
            defaultOpen={defaultOpen}
            triggerLabel="Etikete"
            triggerStartDecorator={
                <Printer aria-hidden className="size-[18px] shrink-0" />
            }
            triggerClassName="h-11 min-w-11 rounded-xl bg-card px-2.5 text-sm max-[480px]:gap-0 max-[480px]:[&>span:last-child]:sr-only"
            printButtonLabel="Ispiši"
            onPrintSuccess={markHarvestTraceLabelsPrintedAction}
            description={
                <p className="text-sm text-muted-foreground">
                    {formatScheduleLabelDate(dateKey)}
                </p>
            }
        />
    );
}
