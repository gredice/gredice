import type { RaisedBedPlantOccupancy } from '@gredice/storage';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';

type GreenhouseSort = {
    information?: {
        name?: string;
        plant?: { information?: { name?: string } };
    };
};

export function greenhousePlantNames(
    sort: GreenhouseSort | undefined,
    id: number,
) {
    const plant = sort?.information?.plant?.information?.name?.trim();
    const variety = sort?.information?.name?.trim() || `Nepoznata sorta #${id}`;
    return {
        name: plant || variety,
        variety: plant && plant !== variety ? variety : null,
    };
}

type GreenhouseField = Pick<
    RaisedBedPlantOccupancy,
    'plantSortId' | 'plantStatus'
>;

export function filterGreenhouseBeds<
    TBed extends { fields: GreenhouseField[] },
>(
    beds: readonly TBed[],
    sorts: ReadonlyMap<number, GreenhouseSort>,
    query: string,
    status: string,
) {
    const words = normalizeAdminNavSearch(query).split(/\s+/u).filter(Boolean);
    let plantingCount = 0;
    const visibleBeds = beds.flatMap((bed) => {
        const fields = bed.fields.filter((field) => {
            if (status && status !== 'all' && field.plantStatus !== status)
                return false;
            if (!words.length) return true;
            const { name, variety } = greenhousePlantNames(
                sorts.get(field.plantSortId),
                field.plantSortId,
            );
            const text = normalizeAdminNavSearch(`${name} ${variety ?? ''}`);
            return words.every((word) => text.includes(word));
        });
        if (!fields.length) return [];
        // A selected planting can cover multiple positions but is one result.
        plantingCount += fields.length;
        return [{ ...bed, fields }];
    });
    return { visibleBeds, plantingCount };
}
