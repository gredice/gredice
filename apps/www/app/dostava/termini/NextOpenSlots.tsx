import { GameDeliveryIcon, GameLocationIcon } from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { type NextOpenSlot, NextOpenSlotItem } from './NextOpenSlotItem';

/** The first bookable delivery and pickup slot, shown above the full schedule. */
export function NextOpenSlots({
    delivery,
    pickup,
}: {
    delivery: NextOpenSlot | null;
    pickup: NextOpenSlot | null;
}) {
    if (!delivery && !pickup) {
        return null;
    }

    return (
        <section aria-labelledby="sljedeci-slobodan-termin">
            <Typography
                id="sljedeci-slobodan-termin"
                level="h4"
                component="h2"
                className="mb-3"
            >
                Sljedeći slobodan termin
            </Typography>
            <dl className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
                {delivery ? (
                    <NextOpenSlotItem
                        icon={
                            <GameDeliveryIcon
                                aria-hidden
                                className="size-10 shrink-0 sm:size-12"
                            />
                        }
                        label="Dostava na adresu"
                        slot={delivery}
                    />
                ) : null}
                {pickup ? (
                    <NextOpenSlotItem
                        icon={
                            <GameLocationIcon
                                aria-hidden
                                className="size-10 shrink-0 sm:size-12"
                            />
                        }
                        label="Osobno preuzimanje"
                        slot={pickup}
                        showLocation
                    />
                ) : null}
            </dl>
        </section>
    );
}
