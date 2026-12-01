import type { BlockData, GardenPackCatalogueOffer } from '@gredice/client';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { getAutumnArrangementPreviewUrl } from '../arrangements/autumnArrangements';
import {
    GameCandyButton,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { GardenPackOfferContents } from './GardenPackOfferContents';
import {
    getGardenPackComparison,
    getReviewedGardenPackPreview,
} from './gardenPackStorefrontProjection';

export function GardenPackOfferCard({
    offer,
    blockData,
    onReview,
}: {
    offer: GardenPackCatalogueOffer;
    blockData: BlockData[] | null | undefined;
    onReview: () => void;
}) {
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const name =
        offer.name.hr ?? Object.values(offer.name)[0] ?? 'Paket za vrt';
    const description =
        offer.description.hr ?? Object.values(offer.description)[0];
    const preview = getReviewedGardenPackPreview(offer);
    const comparison = getGardenPackComparison(offer);
    return (
        <article
            className="min-w-0 space-y-3 rounded-2xl border-2 border-tertiary/50 bg-tertiary/10 p-3"
            data-pack-offer={offer.productId}
        >
            <h3 className="text-lg font-extrabold break-words">{name}</h3>
            {preview && (
                <figure className="space-y-2">
                    <Image
                        src={getAutumnArrangementPreviewUrl(
                            preview.arrangement,
                            appBaseUrl,
                        )}
                        width={780}
                        height={600}
                        unoptimized
                        alt={`Prijedlog uređenja: ${name}`}
                        className="h-auto w-full rounded-xl border-2 border-tertiary/60"
                    />
                    <figcaption className="text-sm font-semibold text-muted-foreground">
                        Okolina nije dio paketa:{' '}
                        {preview.scenery
                            .map(
                                (item) =>
                                    `${item.quantity} × ${blockData?.find((block) => block.information.name === item.entityName)?.information.label ?? { Block_Grass: 'trava', Tree: 'drvo', Pine: 'bor', StoneWalkway: 'kamena staza' }[item.entityName] ?? item.entityName}`,
                            )
                            .join(', ')}
                        .
                    </figcaption>
                </figure>
            )}
            {description && (
                <p className="text-sm break-words">{description}</p>
            )}
            <p
                className={cx(
                    gameChipClassName,
                    'inline-flex items-center gap-1 px-2.5 py-0.5 text-sm',
                )}
            >
                Paket: {offer.quote.chargedSunflowers} suncokreta
                <GameSunflowerIcon aria-hidden className="size-4" />
            </p>
            {comparison && (
                <p className="text-sm font-semibold text-muted-foreground">
                    Isti predmeti pojedinačno: {comparison.total} suncokreta.
                    {comparison.saving > 0
                        ? ` Razlika: ${comparison.saving} suncokreta manje za paket.`
                        : ''}
                </p>
            )}
            {!offer.available && (
                <p role="status">
                    {offer.unavailableReason === 'expired'
                        ? 'Ponuda je završila.'
                        : offer.unavailableReason === 'scheduled'
                          ? 'Ponuda još nije počela.'
                          : 'Paket trenutačno nije dostupan.'}
                </p>
            )}
            <details>
                <summary className="cursor-pointer rounded-xl py-2 font-bold focus-visible:outline-2">
                    Sadržaj i pojedinačni predmeti
                </summary>
                <GardenPackOfferContents
                    offer={offer}
                    blockData={blockData}
                    individualItems
                />
            </details>
            <GameCandyButton
                disabled={!offer.available}
                tone="grass"
                onClick={onReview}
                aria-label={`Pregledaj kupnju: ${name}`}
            >
                Pregledaj kupnju
            </GameCandyButton>
        </article>
    );
}
