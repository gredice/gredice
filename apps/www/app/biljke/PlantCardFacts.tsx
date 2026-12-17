import { calculatePlantsPerField, FIELD_SIZE_LABEL } from '@gredice/js/plants';
import { PlantGridIcon } from '@gredice/ui/GridIcons';
import { PlantYieldTooltip } from '@gredice/ui/plants';
import type { PlantCatalogueItem } from './plantCatalogue';

/**
 * Fixed three-cell row so card facts line up card to card.
 * Values stay on one line at normal spacing but may wrap when the reader
 * widens text spacing (WCAG 1.4.12), so they never spill out of their cell.
 * Positioned so its titles and yield tooltip sit above the card link overlay.
 */
export function PlantCardFacts({
    plant,
}: {
    plant: Pick<PlantCatalogueItem, 'information' | 'attributes'>;
}) {
    const { information, attributes } = plant;
    const { totalPlants } = calculatePlantsPerField(
        attributes?.seedingDistance,
        information.name,
    );
    const growthMin = attributes?.growthWindowMin;
    const growthMax = attributes?.growthWindowMax;
    const growth =
        growthMin && growthMax
            ? `${growthMin}–${growthMax} d`
            : growthMin || growthMax
              ? `${growthMin || growthMax} d`
              : '—';

    return (
        <dl className="plant-card-facts">
            <div title={`Očekivani prinos po polju ${FIELD_SIZE_LABEL}`}>
                <dt>Prinos</dt>
                <dd>
                    <PlantYieldTooltip plant={{ information, attributes }} />
                </dd>
            </div>
            <div
                title={`Procjena broja biljaka u polju aplikacije ${FIELD_SIZE_LABEL}`}
            >
                <dt>Biljaka</dt>
                <dd className="inline-flex flex-wrap items-center justify-center gap-1">
                    <PlantGridIcon
                        totalPlants={totalPlants}
                        className="size-5 shrink-0"
                    />
                    {totalPlants}
                </dd>
            </div>
            <div title="Vrijeme rasta">
                <dt>Rast</dt>
                <dd>{growth}</dd>
            </div>
        </dl>
    );
}
