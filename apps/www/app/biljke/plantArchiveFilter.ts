import { seasonActivity } from '../../lib/plants/calendarActivities';
import { normalizeSearchText } from '../../lib/search/normalizeSearchText';
import { normalizeRange } from './calendarRangePosition';
import {
    cataloguePlantMatchesSearch,
    compareCataloguePlantNames,
    type PlantCatalogueItem,
} from './plantCatalogue';
import { isPlantInSeason, type PlantSeasonActivity } from './plantSeason';

/**
 * `searched` ignores the month filter so the month chart can show what each
 * month would add; `filtered` is what the list and calendar render.
 */
export function filterPlantArchive(
    plants: readonly PlantCatalogueItem[],
    {
        activity,
        month,
        search,
    }: {
        activity: PlantSeasonActivity;
        month: number | null;
        search: string;
    },
) {
    const normalizedSearch = normalizeSearchText(search);
    const searched = plants
        .filter((plant) => cataloguePlantMatchesSearch(plant, normalizedSearch))
        .sort(compareCataloguePlantNames);
    const { singleActivity } = seasonActivity(activity);
    const filtered = searched.filter((plant) => {
        if (month) return isPlantInSeason(plant, activity, month);
        // The default chart counts sowing, but an unfiltered year shows the full catalogue.
        return (
            !singleActivity ||
            plant.calendar[singleActivity]?.some(normalizeRange)
        );
    });

    return { filtered, normalizedSearch, searched };
}
