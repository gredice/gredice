import { Mobile, Sprout } from '@gredice/ui/icons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { FactRows } from '../../components/shared/FactRows';
import { StepPhotos } from '../../components/shared/StepPhotos';
import { TimelineStep } from '../../components/shared/TimelineStep';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { KnownPages } from '../../src/KnownPages';
import { SowingPricePanel } from './SowingPricePanel';

const blobOrigin = 'https://myegtvromcktt2y7.public.blob.vercel-storage.com';

const sowingPhotos = [
    {
        src: `${blobOrigin}/plants/plant-closeup-001-OgsXPDLObcprJVGx1lsaF4eeae1eov.jpg`,
        alt: 'Mlada biljka u podignutoj gredici',
    },
    {
        src: `${blobOrigin}/plants/plant-closeup-003-wXZ0Wbe70URA2ZeqhtSYEsurNInBM3.jpg`,
        alt: 'Biljka u rastu u podignutoj gredici',
    },
];

/** How far ahead a sowing can be scheduled, for the scheduling step. */
const scheduleWindows = [
    { term: 'Najraniji termin', value: 'sutra' },
    {
        term: 'Od 1. prosinca do kraja veljače',
        value: 'do 180 dana unaprijed',
    },
    {
        term: 'Od ožujka do kraja studenoga',
        value: 'do 3 kalendarska mjeseca od sutra',
    },
];

export function SowingHowItWorks({
    minPlantPrice,
}: {
    minPlantPrice: number | null;
}) {
    return (
        <section
            aria-labelledby="sowing-how-it-works-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-10">
                <div className="flex flex-wrap items-end gap-x-16 gap-y-4">
                    <LandingSectionHeader
                        id="sowing-how-it-works-title"
                        eyebrow="Kako funkcionira sjetva"
                        title={
                            <>
                                Ti biraš i zakazuješ.{' '}
                                <span className="text-brand">Mi sijemo.</span>
                            </>
                        }
                        className="min-w-0 flex-[1_1_32rem]"
                    />
                    <Typography
                        level="body1"
                        secondary
                        className="min-w-0 flex-[1_1_22rem] text-pretty text-lg leading-relaxed"
                    >
                        U{' '}
                        <a
                            href={KnownPages.GardenApp}
                            className="underline underline-offset-4"
                        >
                            aplikaciji Gredice
                        </a>{' '}
                        odaberi što želiš posijati i kada.
                    </Typography>
                </div>

                <ol aria-label="Četiri koraka sjetve" className="flex flex-col">
                    <TimelineStep
                        step={1}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Odaberi biljke"
                        media={
                            <SowingPricePanel minPlantPrice={minPlantPrice} />
                        }
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Plaćaš po sadnji, čak i kad u jednom polju raste
                            više biljaka. Cijena ovisi o biljci i sorti.
                        </Typography>
                        <NavigatingButton
                            variant="link"
                            className="w-fit"
                            href={KnownPages.Plants}
                        >
                            Biljke i njihove cijene
                        </NavigatingButton>
                    </TimelineStep>
                    <TimelineStep
                        id="zakazivanje"
                        step={2}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Zakaži termin"
                        media={<FactRows rows={scheduleWindows} />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Odaberi slobodan termin. Koliko unaprijed možeš
                            zakazati sjetvu ovisi o dobu godine.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={3}
                        actor="Tim na OPG-u"
                        actorIcon={<Sprout aria-hidden />}
                        highlighted
                        earth
                        title="Mi sijemo"
                        media={<StepPhotos photos={sowingPhotos} />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            U cijenu su uključeni sjeme, priprema tla i sjetva.
                            U aplikaciji vidiš što smo posijali.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={4}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Prati rast i planiraj dalje"
                        media={
                            <div className="flex h-56 items-center justify-center rounded-xl bg-muted dark:bg-accent">
                                <PublicGardenIllustration
                                    kind="care"
                                    className="size-48"
                                />
                            </div>
                        }
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            U aplikaciji provjeri raspored i po potrebi naruči
                            prihranu ili berbu.
                        </Typography>
                        <NavigatingButton
                            variant="link"
                            className="w-fit"
                            href={KnownPages.Operations}
                        >
                            Sve dostupne radnje
                        </NavigatingButton>
                    </TimelineStep>
                </ol>
            </div>
        </section>
    );
}
