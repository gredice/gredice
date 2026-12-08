import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import Link from 'next/link';
import { KnownPages } from '../../../src/KnownPages';

export function RaisedBedTaskLink({
    raisedBedId,
    physicalId,
    label,
}: {
    raisedBedId: number;
    physicalId?: string | null;
    label?: string;
}) {
    const name = label ?? `Gredica ${physicalId || `#${raisedBedId}`}`;

    return (
        <Link
            href={KnownPages.RaisedBed(raisedBedId)}
            prefetch={false}
            aria-label={label ? undefined : `Otvori detalje: ${name}`}
            title={`Otvori detalje: ${name}`}
            className={
                label
                    ? 'inline-flex items-center gap-2 rounded-sm hover:underline'
                    : 'inline-flex h-8 min-w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground'
            }
        >
            <RaisedBedIcon
                aria-hidden="true"
                physicalId={label ? null : (physicalId ?? null)}
                containerClassName="h-8 min-w-8"
                className={label ? 'size-5 shrink-0' : 'size-7'}
            />
            {label}
        </Link>
    );
}
