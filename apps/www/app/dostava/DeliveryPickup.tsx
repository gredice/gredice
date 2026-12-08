import { GameLocationIcon } from '@gredice/ui/GameIcons';
import { MapPin } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { KnownPages } from '../../src/KnownPages';

/** Free pickup in Zagreb, framed like the location card of the bed page. */
export function DeliveryPickup() {
    return (
        <section
            aria-labelledby="osobno-preuzimanje"
            className="py-14 sm:py-20"
        >
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-4 sm:p-5 md:grid-cols-2 md:gap-8">
                <div className="flex min-w-0 flex-col justify-center gap-3 px-1 sm:p-3 lg:p-6">
                    <Typography level="body1" semiBold className="text-brand">
                        Besplatno u Zagrebu
                    </Typography>
                    <Typography
                        id="osobno-preuzimanje"
                        level="h3"
                        component="h2"
                    >
                        Osobno preuzimanje
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Ako ti više odgovara osobno preuzeti svoje povrće,
                        uvijek možeš doći do jedne od naših{' '}
                        <strong>lokacija u Zagrebu</strong>. Ova opcija je
                        potpuno <strong>besplatna</strong>, a točne adrese i
                        slobodne termine možeš pronaći u aplikaciji.
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Samo prilikom narudžbe odaberi opciju &quot;Osobno
                        preuzimanje&quot; i odaberi lokaciju i termin koji ti
                        najviše odgovara.
                    </Typography>
                </div>
                <div className="flex min-w-0 flex-col justify-center gap-4 rounded-xl bg-muted p-5 sm:p-7 dark:bg-accent">
                    <span className="landing-step-actor w-fit">
                        <MapPin aria-hidden />
                        Lokacije za osobno preuzimanje
                    </span>
                    <ul className="m-0 flex list-none flex-col gap-3 p-0">
                        <li className="flex items-center gap-4 rounded-xl border border-tertiary bg-card p-4">
                            <GameLocationIcon
                                aria-hidden
                                className="size-10 shrink-0"
                            />
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <Typography level="h5" component="h3">
                                    Gredice HQ
                                </Typography>
                                <a
                                    href={KnownPages.GoogleMapsGrediceHQ}
                                    target="_blank"
                                    rel="noopener"
                                    className="underline underline-offset-4"
                                >
                                    Ulica Julija Knifera 3, Zagreb
                                </a>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>
        </section>
    );
}
