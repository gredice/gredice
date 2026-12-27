import { Chip } from '@gredice/ui/Chip';
import { Info } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { KnownPages } from '../../src/KnownPages';

export function CalendarInfoChip({ className }: { className?: string }) {
    return (
        <Chip
            color="neutral"
            size="sm"
            href={KnownPages.SowingCalendar}
            className={cx('shrink-0 whitespace-nowrap', className)}
            title="Kalendar svih biljaka"
            aria-label="Kalendar svih biljaka"
        >
            <Info className="size-4 shrink-0" />
            <span className="hidden sm:inline">Kalendar svih biljaka</span>
        </Chip>
    );
}
