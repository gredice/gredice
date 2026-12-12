import type { EntityStandardized } from '../../../lib/@types/EntityStandardized';
import type { Operation, RaisedBed, RaisedBedField } from './types';

// Resolve catalogue references on the server. In particular, a formatted sort
// includes the entire parent plant and its expanded relationships.
export function schedulePlantSort(sort: EntityStandardized) {
    const plant = sort.information?.plant;
    return {
        name: sort.information?.name,
        seedingDistance: plant?.attributes?.seedingDistance,
        coverUrl:
            sort.image?.cover?.url ??
            sort.images?.cover?.url ??
            plant?.image?.cover?.url ??
            plant?.images?.cover?.url,
    };
}

type PlantSorts = ReadonlyMap<number, ReturnType<typeof schedulePlantSort>>;

export function scheduleOperationDefinition(operation: EntityStandardized) {
    const { id, information, attributes, conditions } = operation;
    const coverUrl =
        operation.image?.cover?.url ?? operation.images?.cover?.url;
    return {
        id,
        information: { name: information?.name, label: information?.label },
        attributes: {
            application: attributes?.application,
            duration: attributes?.duration,
        },
        image: coverUrl ? { cover: { url: coverUrl } } : undefined,
        conditions: conditions && {
            completionAttachImages: conditions.completionAttachImages,
            completionAttachImagesRequired:
                conditions.completionAttachImagesRequired,
            completionAttachNotes: conditions.completionAttachNotes,
            completionAttachNotesRequired:
                conditions.completionAttachNotesRequired,
        },
    };
}

export function scheduleBedOperations(
    beds: RaisedBed[],
    operations: Operation[],
    sorts: PlantSorts,
) {
    const bedIds = new Set(beds.map((bed) => bed.id));
    const fields = beds.flatMap((bed) => bed.fields);
    const plantings = beds.flatMap((bed) => bed.plantings ?? []);
    return operations
        .filter(
            (operation) =>
                operation.raisedBedId !== null &&
                bedIds.has(operation.raisedBedId),
        )
        .map((operation) => {
            const field = fields.find(
                (field) => field.id === operation.raisedBedFieldId,
            );
            const planting = plantings.find(
                (planting) => planting.id === operation.plantingId,
            );
            const sortId = planting?.plantSortId ?? field?.plantSortId;
            const sort = sortId ? sorts.get(sortId) : undefined;
            const physicalPositionIndex = planting
                ? planting.memberships
                      .filter(
                          (membership) =>
                              !membership.isDeleted &&
                              !membership.raisedBedField.isDeleted,
                      )
                      .map(
                          (membership) =>
                              membership.raisedBedField.positionIndex + 1,
                      )
                      .sort((a, b) => a - b)
                      .join(', ')
                : field
                  ? (field.positionIndex + 1).toString()
                  : '';
            return {
                ...operation,
                physicalPositionIndex,
                plantName: sort ? (sort.name ?? 'Nepoznato') : null,
            };
        })
        .sort((a, b) =>
            a.physicalPositionIndex.localeCompare(
                b.physicalPositionIndex,
                undefined,
                { numeric: true },
            ),
        );
}

export function scheduleBedFields(
    beds: RaisedBed[],
    fields: RaisedBedField[],
    sorts: PlantSorts,
) {
    const bedIds = new Set(beds.map((bed) => bed.id));
    // groupRaisedBedsForSchedule orders the two halves by ID.
    const firstBedId = beds.at(0)?.id;
    return fields
        .filter((field) => bedIds.has(field.raisedBedId))
        .map((field) => ({
            ...field,
            physicalPositionIndex:
                field.positionIndex +
                (field.raisedBedId === firstBedId ? 1 : 10),
            plantSort: field.plantSortId
                ? sorts.get(field.plantSortId)
                : undefined,
        }))
        .sort((a, b) => a.physicalPositionIndex - b.physicalPositionIndex);
}
