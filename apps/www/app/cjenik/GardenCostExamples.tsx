import {
    GameDeliveryIcon,
    GameHarvestIcon,
    GameSeedlingIcon,
    GameToolsIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { Down } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { formatPrice } from '../../lib/formatPrice';
import { KnownPages } from '../../src/KnownPages';
import type { getPricingExamples } from './pricingExamples';

export function GardenCostExamples({
    planting,
    care,
    publishedAt,
}: ReturnType<typeof getPricingExamples>) {
    const examples = [
        {
            title: 'Početna sadnja',
            example: planting,
            detail:
                'lines' in planting
                    ? `${planting.lines.reduce((sum, line) => sum + line.quantity, 0)} sadnji na prvoj gredici`
                    : undefined,
            description: (
                <>
                    U cijenu sadnje ulaze postavljanje prve gredice, priprema
                    tla, sjeme i sjetva. Uz prvu sjetvu u sezoni možeš dobiti i{' '}
                    <Link
                        className="underline underline-offset-2"
                        href={KnownPages.Sowing}
                    >
                        besplatna zalijevanja
                    </Link>
                    . Dodatnu njegu naručuješ zasebno.
                </>
            ),
        },
        {
            title: 'Briga tijekom odabranog mjeseca',
            example: care,
            detail: 'lines' in care ? 'Lipanj, jedna gredica' : undefined,
            description:
                'Obje radnje naručuješ zajedno za već postavljenu gredicu. Uključena zalijevanja ne plaćaš dodatno.',
        },
    ];

    return (
        <div
            className="grid scroll-mt-28 items-start gap-6 lg:grid-cols-2"
            id="primjeri"
        >
            <section aria-labelledby="primjeri-naslov">
                <Typography component="h2" id="primjeri-naslov" level="h4">
                    Primjeri troškova
                </Typography>
                <div className="mt-3 divide-y overflow-hidden rounded-xl border border-tertiary bg-card text-card-foreground">
                    {examples.map(({ title, detail, example, description }) => (
                        <details className="group" key={title}>
                            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 p-4 font-semibold hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                                <span className="flex-1">
                                    {title}
                                    <span className="block text-sm font-normal text-muted-foreground">
                                        {detail ?? 'Izračun nije dostupan'}
                                    </span>
                                </span>
                                {'totalCents' in example && (
                                    <span className="whitespace-nowrap tabular-nums">
                                        <span className="sr-only">Ukupno </span>
                                        {formatPrice(example.totalCents / 100)}
                                    </span>
                                )}
                                <Down
                                    aria-hidden
                                    className="size-4 shrink-0 group-open:rotate-180"
                                />
                            </summary>
                            <div className="px-4 pb-4 text-sm">
                                {'error' in example ? (
                                    <p>{example.error}</p>
                                ) : (
                                    <>
                                        <dl className="mb-3 divide-y border-y">
                                            {example.lines.map((line) => (
                                                <div
                                                    key={line.key}
                                                    className="flex items-center justify-between gap-2 py-2"
                                                >
                                                    <dt>
                                                        {line.label}
                                                        <span className="block text-muted-foreground tabular-nums">
                                                            {line.quantity} ×{' '}
                                                            {formatPrice(
                                                                line.price,
                                                            )}{' '}
                                                            {line.unit ===
                                                            'sadnja'
                                                                ? 'po sadnji'
                                                                : 'po radnji za gredicu'}
                                                        </span>
                                                    </dt>
                                                    <dd className="whitespace-nowrap font-medium tabular-nums">
                                                        {formatPrice(
                                                            line.quantity *
                                                                line.price,
                                                        )}
                                                    </dd>
                                                </div>
                                            ))}
                                        </dl>
                                        <p>{description}</p>
                                    </>
                                )}
                            </div>
                        </details>
                    ))}
                </div>
                {publishedAt && ('lines' in planting || 'lines' in care) && (
                    <Typography level="body2" secondary className="mt-2">
                        Cjenik od{' '}
                        <time dateTime={publishedAt.toISOString()}>
                            {publishedAt.toLocaleDateString('hr-HR', {
                                timeZone: 'Europe/Zagreb',
                            })}
                        </time>{' '}
                        Bez berbe, dostave i osobnih popusta.
                    </Typography>
                )}
            </section>
            <section aria-labelledby="dijelovi-troska">
                <Typography component="h2" id="dijelovi-troska" level="h4">
                    Od čega se sastoji trošak?
                </Typography>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm leading-6 sm:gap-x-5">
                    <dt className="flex items-start gap-2 font-semibold">
                        <GameSeedlingIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        Sadnja
                    </dt>
                    <dd>Cijenu odabrane sorte pomnoži s brojem sadnji.</dd>
                    <dt className="flex items-start gap-2 font-semibold">
                        <GameWaterIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        Njega
                    </dt>
                    <dd>
                        Provjeri što je uključeno i koliko puta naručuješ
                        dodatne radnje.
                    </dd>
                    <dt className="flex items-start gap-2 font-semibold">
                        <GameHarvestIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        Berba
                    </dt>
                    <dd>
                        Možeš odabrati berbu pojedine biljke ili cijele gredice.
                    </dd>
                    <dt className="flex items-start gap-2 font-semibold">
                        <GameDeliveryIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        Dostava
                    </dt>
                    <dd>
                        <Link
                            className="underline underline-offset-2"
                            href={KnownPages.Delivery}
                        >
                            Provjeri cijenu za svoju adresu
                        </Link>{' '}
                        ili besplatno preuzmi urod.
                    </dd>
                    <dt className="flex items-start gap-2 font-semibold">
                        <GameToolsIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        Dodaci
                    </dt>
                    <dd>Potpornje i zaštitu plaćaš ako ih naručiš.</dd>
                </dl>
            </section>
        </div>
    );
}
