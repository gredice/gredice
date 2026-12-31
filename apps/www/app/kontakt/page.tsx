import {
    GameContactIcon,
    GameMailboxIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import { ArrowRight } from '@gredice/ui/icons';
import { CompanyWhatsApp } from '@gredice/ui/PublicChrome';
import { Stack } from '@gredice/ui/Stack';
import { StyledHtml } from '@gredice/ui/StyledHtml';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { Card } from '../../components/shared/Card';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { FacebookCard } from '../../components/social/FacebookCard';
import { InstagramCard } from '../../components/social/InstagramCard';
import { WhatsAppCard } from '../../components/social/WhatsAppCard';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';

export const metadata = createPublicMetadata({
    title: 'Kontakt',
    description:
        'Kontaktiraj Gredice d.o.o. e-poštom ili WhatsAppom. Pronađi tehničku podršku, poštansku adresu i upute za pisani prigovor.',
    path: KnownPages.Contact,
    eyebrow: 'Kontakt',
});

const contactChannels = [
    {
        key: 'whatsapp',
        icon: <CompanyWhatsApp aria-hidden className="size-8" />,
        label: 'WhatsApp',
        description: 'Pošalji nam poruku o svojoj gredici ili narudžbi.',
        value: '+385 99 344 7418',
        href: 'https://wa.me/385993447418',
    },
    {
        key: 'info',
        icon: <GameMailboxIcon aria-hidden className="size-11" />,
        label: 'Opće informacije',
        description: 'Pitaj nas o sadnji, cijenama ili dostavi uroda.',
        value: 'info@gredice.com',
        href: 'mailto:info@gredice.com',
    },
    {
        key: 'support',
        icon: <GameToolsIcon aria-hidden className="size-11" />,
        label: 'Tehnička podrška',
        description: 'Javi nam ako imaš poteškoća s prijavom ili aplikacijom.',
        value: 'podrska@gredice.com',
        href: 'mailto:podrska@gredice.com',
    },
];

export default function ContactPage() {
    return (
        <Stack spacing={12} className="pt-4 pb-12 sm:pt-8">
            <Stack spacing={6}>
                <DirectoryHeader
                    visual={
                        <GameContactIcon aria-hidden className="size-full" />
                    }
                    tagline="Pomoć i podrška"
                    header="Kontakt"
                    subHeader={
                        <>
                            Pogledaj{' '}
                            <Link
                                href={KnownPages.FAQ}
                                className="underline underline-offset-4"
                            >
                                česta pitanja
                            </Link>{' '}
                            ili nam se javi izravno. Na poruke odgovaramo čim
                            možemo.
                        </>
                    }
                />
                <section aria-labelledby="kontakt-kanali" className="space-y-4">
                    <Typography
                        level="h4"
                        component="h2"
                        id="kontakt-kanali"
                        className="sr-only"
                    >
                        Javi nam se
                    </Typography>
                    <ul className="grid gap-3 md:grid-cols-3">
                        {contactChannels.map((channel) => (
                            <li key={channel.key}>
                                <a
                                    href={channel.href}
                                    className="group block h-full rounded-lg ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                >
                                    <Card className="flex h-full items-start gap-3 rounded-2xl p-4 transition-colors group-hover:border-brand/50 md:flex-col md:p-5">
                                        <span className="grid size-11 shrink-0 place-items-center">
                                            {channel.icon}
                                        </span>
                                        <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                                            <span className="text-lg font-semibold">
                                                {channel.label}
                                            </span>
                                            <span className="mb-2 text-sm text-pretty text-secondary-foreground">
                                                {channel.description}
                                            </span>
                                            <span className="mt-auto inline-flex items-center gap-2 font-medium wrap-anywhere underline-offset-4 group-hover:underline">
                                                {channel.value}
                                                <ArrowRight
                                                    aria-hidden
                                                    className="size-4 shrink-0"
                                                />
                                            </span>
                                        </span>
                                    </Card>
                                </a>
                            </li>
                        ))}
                    </ul>
                    <a
                        href="#pisani-prigovor"
                        className="inline-flex items-center gap-2 underline underline-offset-4"
                    >
                        Kako podnijeti pisani prigovor?
                    </a>
                </section>
            </Stack>

            <section
                aria-labelledby="pisani-prigovor"
                className="grid gap-5 rounded-2xl border border-tertiary border-b-4 bg-card p-5 text-card-foreground sm:p-8 lg:grid-cols-[1fr_2fr] lg:gap-10"
            >
                <div className="flex flex-col gap-3">
                    <Typography
                        level="h3"
                        component="h2"
                        id="pisani-prigovor"
                        className="scroll-mt-28"
                    >
                        Pisani prigovor potrošača
                    </Typography>
                    <a
                        className="w-fit font-medium underline underline-offset-4"
                        href="mailto:kontakt@gredice.com"
                    >
                        kontakt@gredice.com
                    </a>
                </div>
                <StyledHtml size="md">
                    <p>
                        Pisani prigovor na kupljeni proizvod, pruženu uslugu ili
                        naše poslovanje možeš poslati e-poštom, poštom na
                        Gredice d.o.o., Ulica Julija Knifera 3, 10000 Zagreb,
                        ili ga predati u našim poslovnim prostorijama.
                    </p>
                    <p>
                        Primitak prigovora potvrđujemo bez odgađanja. Pisani
                        odgovor šaljemo u roku od{' '}
                        <strong>15 dana od primitka</strong>, uz jasno
                        očitovanje prihvaćamo li osnovanost prigovora.
                        Evidenciju prigovora čuvamo najmanje godinu dana od
                        primitka.
                    </p>
                    <p>
                        Opiši problem i navedi kontakt za odgovor te, ako ga
                        imaš, broj narudžbe. Fotografije ili drugi podaci mogu
                        pomoći, ali ne moraš koristiti poseban obrazac za
                        podnošenje prigovora. Prigovor i dobrovoljni zahtjev za
                        povrat ne zamjenjuju zakonsko pravo na jednostrani
                        raskid ili druga prava.
                    </p>
                    <p>
                        Postupci su opisani na stranici{' '}
                        <Link href={KnownPages.Refunds}>Povrat novca</Link>. Za
                        zahtjeve vezane uz osobne podatke pročitaj{' '}
                        <Link href={KnownPages.LegalPrivacy}>
                            Politiku privatnosti
                        </Link>
                        .
                    </p>
                </StyledHtml>
            </section>

            <section aria-labelledby="kontakt-mreze" className="space-y-4">
                <Typography level="h4" component="h2" id="kontakt-mreze">
                    Prati nas na društvenim mrežama
                </Typography>
                <div className="grid gap-3 lg:grid-cols-3">
                    <WhatsAppCard />
                    <InstagramCard />
                    <FacebookCard />
                </div>
            </section>
        </Stack>
    );
}
