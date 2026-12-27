import { PlantOrSortImage } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { getCalendarRangeSegments } from '../../app/biljke/calendarRangePosition';
import type { PlantCatalogueItem } from '../../app/biljke/plantCatalogue';
import {
    isPlantAvailableInStore,
    isPlantSowableInMonth,
} from '../../app/biljke/plantSeason';
import {
    type CalendarActivity,
    calendarActivities,
} from '../../lib/plants/calendarActivities';
import {
    calendarActivityName,
    formatCalendarPeriod,
} from '../../lib/plants/regionalCalendar';
import { KnownPages } from '../../src/KnownPages';

export function RegionalCalendarRow({
    plant,
    currentMonth,
    activities,
}: {
    plant: PlantCatalogueItem;
    currentMonth: number;
    activities: CalendarActivity[];
}) {
    const name = plant.information.name;
    const isAvailable = isPlantAvailableInStore(plant);
    const lanes = activities.map((key) => ({
        key,
        label: calendarActivityName(name, key),
        period: formatCalendarPeriod(plant.calendar[key]),
        segments: getCalendarRangeSegments(plant.calendar[key]),
    }));
    const periods = lanes.filter(({ period }) => period);
    return (
        <tr className="group/row border-b transition-colors last:border-b-0 hover:bg-muted/50">
            <th
                scope="row"
                className="sticky left-0 z-10 border-r bg-card px-2 py-1 text-left font-medium md:px-4"
            >
                <Link
                    href={KnownPages.Plant(name)}
                    className="flex flex-wrap items-center gap-x-1.5 gap-y-1 after:absolute after:inset-0 md:gap-x-2.5"
                >
                    <PlantOrSortImage
                        plant={plant}
                        width={28}
                        height={28}
                        alt=""
                    />
                    <span className="break-words group-hover/row:underline">
                        {name}
                    </span>
                    {!isAvailable ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                            Nedostupno
                        </span>
                    ) : (
                        isPlantSowableInMonth(plant, currentMonth) && (
                            <span className="shrink-0 rounded-full bg-lime-100 px-2 py-0.5 text-[11px] font-semibold text-lime-800 dark:bg-lime-950 dark:text-lime-300">
                                {name === 'Češnjak'
                                    ? 'Sadnja sada'
                                    : 'Sijanje sada'}
                            </span>
                        )
                    )}
                </Link>
            </th>
            <td className="p-0">
                <div aria-hidden className="relative h-10">
                    {lanes.flatMap(
                        ({ key, label, period, segments }, laneIndex) =>
                            segments.map((segment) => (
                                <span
                                    key={`${key}-${segment.start}-${segment.width}`}
                                    title={`${label} · ${period}`}
                                    className={cx(
                                        'absolute h-1.5 rounded-full',
                                        calendarActivities[key].color,
                                    )}
                                    style={{
                                        top:
                                            17 +
                                            (laneIndex -
                                                (lanes.length - 1) / 2) *
                                                8,
                                        left: `${segment.start * 100}%`,
                                        width: `${segment.width * 100}%`,
                                    }}
                                />
                            )),
                    )}
                </div>
                <ul className="sr-only">
                    {periods.map(({ key, label, period }) => (
                        <li key={key}>
                            {label} · {period}
                        </li>
                    ))}
                    {periods.length === 0 && <li>Nema upisanih termina.</li>}
                </ul>
            </td>
        </tr>
    );
}
