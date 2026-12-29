import { GameCalendarIcon, GameSeedPacketIcon } from '@gredice/ui/GameIcons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { calendarMonthLocativeNames } from '../../lib/plants/calendarActivities';
import { KnownPages } from '../../src/KnownPages';
import { plantArchivePath } from '../biljke/plantArchivePath';
import type { PlantCatalogueItem } from '../biljke/plantCatalogue';
import { AdviceLink } from './AdviceLink';

export function AdviceSeason({
    month,
    plants,
}: {
    month: number;
    plants: PlantCatalogueItem[];
}) {
    const [first] = plants;
    return (
        <div className="grid overflow-hidden divide-y rounded-2xl border border-tertiary border-b-4 bg-card md:auto-cols-fr md:grid-flow-col md:divide-x md:divide-y-0">
            {first && (
                <AdviceLink
                    href={plantArchivePath({
                        month,
                        search: '',
                        view: 'popis',
                    })}
                    title={`Izbor biljaka u ${calendarMonthLocativeNames[month - 1]}`}
                    description={plants
                        .map((plant) => plant.information.name)
                        .join(' · ')}
                >
                    {first.image.cover.url ? (
                        <PlantOrSortImage
                            plant={first}
                            width={80}
                            height={80}
                            alt=""
                            className="size-14 shrink-0 object-contain sm:size-20"
                        />
                    ) : (
                        <GameSeedPacketIcon
                            aria-hidden
                            className="size-14 shrink-0 sm:size-20"
                        />
                    )}
                </AdviceLink>
            )}
            <AdviceLink
                href={KnownPages.SowingCalendar}
                title="Sjetva i berba po mjesecima"
                description="Termini za kontinentalnu Hrvatsku."
            >
                <GameCalendarIcon
                    aria-hidden
                    className="size-14 shrink-0 sm:size-20"
                />
            </AdviceLink>
        </div>
    );
}
