import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import type { RaisedBedDetail } from '../../../../components/raised-beds/raisedBedDetailData';
import { RaisedBedStatusDisplayItems } from './RaisedBedStatusItems';

export function RaisedBedHeading({
    raisedBed,
}: {
    raisedBed: Pick<RaisedBedDetail, 'id' | 'name' | 'physicalId' | 'status'>;
}) {
    const { id, physicalId, status } = raisedBed;
    const heading = `Gredica ${physicalId || `#${id}`}`;
    const name = raisedBed.name.trim();
    const statusLabel =
        RaisedBedStatusDisplayItems.find(({ value }) => value === status)
            ?.label ?? status;
    return (
        <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="flex items-center gap-2 text-lg font-semibold">
                <RaisedBedIcon
                    aria-hidden
                    physicalId={null}
                    className="size-6 shrink-0"
                />
                {heading}
            </h1>
            <p className="text-sm text-muted-foreground">
                {name && name !== heading && name !== physicalId && (
                    <span className="font-medium text-foreground">
                        {name} ·{' '}
                    </span>
                )}
                {statusLabel}
            </p>
        </div>
    );
}
