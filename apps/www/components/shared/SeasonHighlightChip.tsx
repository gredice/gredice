import { Sprout } from '@gredice/ui/icons';
import {
    getDailyLandingSeasonalPlants,
    getLandingSeasonalPlants,
} from '../../app/getLandingSeasonalPlants';
import { HighlightChip, type HighlightChipHref } from './HighlightChip';

/** Names up to two plants that can be sown this month; hidden off-season. */
export async function SeasonHighlightChip({
    cacheForDay = false,
    href,
}: {
    cacheForDay?: boolean;
    href: HighlightChipHref;
}) {
    const seasonal = cacheForDay
        ? await getDailyLandingSeasonalPlants()
        : await getLandingSeasonalPlants();
    if (!seasonal?.isSeasonal) {
        return null;
    }

    const names = seasonal.sowablePlants
        .slice(0, 2)
        .map((plant) => plant.information.name.toLocaleLowerCase('hr-HR'));

    return (
        <HighlightChip href={href} icon={<Sprout aria-hidden />}>
            Sad u sezoni: {names.join(' i ')}
        </HighlightChip>
    );
}
