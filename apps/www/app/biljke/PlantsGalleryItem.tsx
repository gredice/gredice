import { gardenActionUrl } from '@gredice/js/gardenActions';
import { isPlantingPrice } from '@gredice/js/pricing';
import { Button } from '@gredice/ui/Button';
import { Add } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { ItemCard } from '../../components/shared/ItemCard';
import { formatPrice } from '../../lib/formatPrice';
import { KnownPages } from '../../src/KnownPages';
import { PlantSowingTimeBadge } from './[alias]/PlantSowingTimeBadge';
import { PlantCardFacts } from './PlantCardFacts';
import { PlantSeasonStrip } from './PlantSeasonStrip';
import type { PlantCatalogueItem } from './plantCatalogue';
import { isPlantAvailableInStore, isPlantSowableInMonth } from './plantSeason';
import { getPlantImageViewTransitionName } from './plantViewTransition';

// The archive caps the grid at five ~243px cards inside the 1280px container.
const archiveImageSizes =
    '(min-width: 1280px) 250px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw';

export type PlantsGalleryItemProps = Omit<PlantCatalogueItem, 'id'> & {
    id: string;
    currentMonth: number;
    /** `next/image` sizes for the card image; grids with other widths pass their own. */
    imageSizes?: string;
    mediaClassName?: string;
    matchingAlternativeName?: string;
    matchingSortName?: string;
};

export function PlantsGalleryItem(props: PlantsGalleryItemProps) {
    const {
        id,
        currentMonth,
        imageSizes = archiveImageSizes,
        information,
        mediaClassName,
        prices,
        matchingAlternativeName,
        matchingSortName,
    } = props;
    const isAvailable = isPlantAvailableInStore(props);
    const isSowingTime =
        isAvailable && isPlantSowableInMonth(props, currentMonth);

    return (
        <ItemCard
            label={
                <Stack spacing={2.5}>
                    <div className="min-w-0">
                        <Typography className="font-semibold">
                            {information.name}
                        </Typography>
                        {information.latinName && (
                            <Typography
                                level="body3"
                                className="truncate italic"
                            >
                                {information.latinName}
                            </Typography>
                        )}
                        {matchingSortName && (
                            <Typography level="body3" secondary>
                                Sorta: {matchingSortName}
                            </Typography>
                        )}
                        {matchingAlternativeName && (
                            <Typography level="body3" secondary>
                                Poznato i kao: {matchingAlternativeName}
                            </Typography>
                        )}
                    </div>
                    <PlantSeasonStrip
                        plant={props}
                        currentMonth={currentMonth}
                    />
                </Stack>
            }
            footer={
                <Stack spacing={2.5} className="pt-1">
                    <PlantCardFacts plant={props} />
                    <Row
                        justifyContent="space-between"
                        spacing={2}
                        className="flex-wrap border-t pt-2"
                    >
                        {isPlantingPrice(prices?.perPlant) ? (
                            <Stack>
                                <Typography className="font-bold">
                                    {formatPrice(prices.perPlant)}
                                </Typography>
                                <Typography level="body3">po sadnji</Typography>
                            </Stack>
                        ) : props.store?.availableInStore !== false ? (
                            <Typography level="body3" secondary>
                                Cijena nije dostupna
                            </Typography>
                        ) : null}
                        {isAvailable ? (
                            <Button
                                href={gardenActionUrl(KnownPages.GardenApp, {
                                    type: 'sow',
                                    plantId: Number(id),
                                })}
                                navigation="document"
                                size="sm"
                                startDecorator={
                                    <Add
                                        aria-hidden
                                        className="size-4 shrink-0"
                                    />
                                }
                                aria-label={`Posadi u gredicu: ${information.name}`}
                                color="brand"
                                className="ml-auto shrink-0"
                            >
                                Posadi
                            </Button>
                        ) : props.store?.availableInStore === false ? (
                            <Button
                                type="button"
                                disabled
                                size="sm"
                                variant="outlined"
                                aria-label={`Nedostupno za sjetvu: ${information.name}`}
                                className="ml-auto shrink-0"
                            >
                                Nedostupno
                            </Button>
                        ) : null}
                    </Row>
                </Stack>
            }
            badge={
                isSowingTime && (
                    <PlantSowingTimeBadge
                        plantName={information.name}
                        size="sm"
                    />
                )
            }
            href={KnownPages.Plant(information.name)}
            mediaClassName={mediaClassName}
            mediaViewTransitionName={getPlantImageViewTransitionName(id)}
        >
            <PlantOrSortImage
                plant={props}
                fill
                className="object-contain"
                sizes={imageSizes}
            />
        </ItemCard>
    );
}
