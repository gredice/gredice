import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { formatPrice } from '../../lib/formatPrice';
import { sunflowersPerEuro } from '../../lib/sunflowerRate';

const sunflowerFormatter = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 0,
});

/** Sowing artwork beside the starting price, for the first sowing step. */
export function SowingPricePanel({
    minPlantPrice,
}: {
    minPlantPrice: number | null;
}) {
    return (
        <div className="flex min-h-56 flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-xl bg-muted p-5 dark:bg-accent">
            <PublicGardenIllustration
                kind="sowing"
                size={176}
                className="size-36 sm:size-44"
            />
            {minPlantPrice === null ? null : (
                <p className="m-0 flex flex-col gap-0.5">
                    <span className="text-sm text-secondary-foreground">
                        sjetva po biljci, već od
                    </span>
                    <strong className="whitespace-nowrap font-[family-name:var(--font-montserrat)] text-4xl font-medium tabular-nums sm:text-5xl">
                        {formatPrice(minPlantPrice)}
                    </strong>
                    <span className="text-sm text-secondary-foreground">
                        ili{' '}
                        {sunflowerFormatter.format(
                            minPlantPrice * sunflowersPerEuro,
                        )}{' '}
                        <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                    </span>
                </p>
            )}
        </div>
    );
}
