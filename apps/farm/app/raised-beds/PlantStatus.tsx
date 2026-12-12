import { cx } from '@gredice/ui/utils';
import { plantStatusLabel } from './plantPresentation';

function statusColor(status: string | null | undefined) {
    switch (status) {
        case 'ready':
        case 'sprouted':
            return 'bg-green-100 text-green-900 dark:bg-green-900/50 dark:text-green-200';
        case 'died':
        case 'notSprouted':
            return 'bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-200';
        case 'pendingVerification':
            return 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200';
        default:
            return 'bg-muted text-muted-foreground dark:bg-field';
    }
}

export function PlantStatus({ status }: { status?: string | null }) {
    return (
        <span
            className={cx(
                'inline-flex rounded-md px-1.5 py-1 text-[11px] font-semibold sm:text-xs',
                statusColor(status),
            )}
        >
            {plantStatusLabel(status)}
        </span>
    );
}
