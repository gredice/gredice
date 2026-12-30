'use client';

import { Chip } from '@gredice/ui/Chip';
import { SeedTimeInformationBadge } from '@gredice/ui/plants';
import { useEffect, useState } from 'react';
import {
    type PlantCalendar,
    usesCloves,
} from '../../../lib/plants/regionalCalendar';
import { isPlantSowableInMonth, plantCalendarMonth } from '../plantSeason';

export function PlantSowingTimeBadge({
    plantName,
    season,
    size = 'md',
}: {
    plantName: string;
    season?: { calendar: PlantCalendar; month: number };
    size?: 'sm' | 'md';
}) {
    const [month, setMonth] = useState(season?.month);
    useEffect(() => {
        if (season) setMonth(plantCalendarMonth(new Date()));
    }, [season]);
    if (season && !isPlantSowableInMonth(season, month ?? season.month))
        return null;
    return usesCloves(plantName) ? (
        <Chip color="success" size={size}>
            Sadnja sada
        </Chip>
    ) : (
        <SeedTimeInformationBadge size={size} />
    );
}
