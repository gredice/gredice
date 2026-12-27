'use client';

import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { Close } from '@gredice/ui/icons';
import {
    calendarMonthLocativeNames,
    seasonActivity,
} from '../../lib/plants/calendarActivities';
import {
    type PlantArchiveFilterDefaults,
    usePlantArchiveFilters,
} from './usePlantArchiveFilters';

export function PlantsActiveFilters({
    filters,
}: {
    filters: PlantArchiveFilterDefaults;
}) {
    const {
        activity,
        clearFilters,
        month,
        search,
        setActivity,
        setMonthFilter,
    } = usePlantArchiveFilters(filters);
    const selected = seasonActivity(activity);
    if (!month && !selected.singleActivity) {
        return null;
    }

    const label = month
        ? `${selected.name} u ${calendarMonthLocativeNames[month - 1] ?? ''}`
        : selected.name;
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Chip
                variant="outlined"
                onClick={() => {
                    setMonthFilter(null);
                    setActivity('sijanje');
                }}
                aria-label={`Ukloni filter: ${label}`}
            >
                {label}
                <Close aria-hidden className="size-3.5" />
            </Chip>
            {search && (
                <Button variant="link" size="sm" onClick={clearFilters}>
                    Očisti sve
                </Button>
            )}
        </div>
    );
}
