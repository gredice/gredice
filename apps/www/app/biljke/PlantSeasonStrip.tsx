import {
    calendarMonthNames,
    calendarMonthShortNames,
} from '../../lib/plants/calendarActivities';
import { usesCloves } from '../../lib/plants/regionalCalendar';
import type { PlantCatalogueItem } from './plantCatalogue';
import {
    isPlantHarvestedInMonth,
    isPlantSowableInMonth,
    plantArchiveMonths,
} from './plantSeason';

function monthList(active: boolean[]) {
    const names = plantArchiveMonths
        .filter((_, index) => active[index])
        .map((month) => calendarMonthNames[month - 1]?.toLowerCase());
    return names.length ? names.join(', ') : 'nema';
}

export function PlantSeasonStrip({
    currentMonth,
    plant,
}: {
    currentMonth: number;
    plant: Pick<PlantCatalogueItem, 'calendar' | 'information'>;
}) {
    const action = usesCloves(plant.information.name) ? 'Sadnja' : 'Sijanje';
    const sowing = plantArchiveMonths.map((month) =>
        isPlantSowableInMonth(plant, month),
    );
    const harvest = plantArchiveMonths.map((month) =>
        isPlantHarvestedInMonth(plant, month),
    );

    return (
        <div
            role="img"
            aria-label={`${action}: ${monthList(sowing)}. Berba: ${monthList(harvest)}.`}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1"
        >
            <span className="text-[11px] leading-none text-tertiary-foreground">
                {action}
            </span>
            <span className="plant-season-lane plant-season-sowing">
                {plantArchiveMonths.map((month, index) => (
                    <span
                        key={month}
                        data-active={sowing[index] || undefined}
                        data-current={month === currentMonth || undefined}
                    />
                ))}
            </span>
            <span className="text-[11px] leading-none text-tertiary-foreground">
                Berba
            </span>
            <span className="plant-season-lane plant-season-harvest">
                {plantArchiveMonths.map((month, index) => (
                    <span
                        key={month}
                        data-active={harvest[index] || undefined}
                        data-current={month === currentMonth || undefined}
                    />
                ))}
            </span>
            <span />
            <span className="plant-season-months">
                {calendarMonthShortNames.map((name, index) => (
                    <span
                        key={name}
                        data-current={index + 1 === currentMonth || undefined}
                    >
                        {name.charAt(0)}
                    </span>
                ))}
            </span>
        </div>
    );
}
