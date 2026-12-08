import { FIELD_SIZE_LABEL } from '@gredice/js/plants';
import { Home, Mobile, Sprout } from '@gredice/ui/icons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import DeliveryTruck from '../../assets/DeliveryTruck.webp';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { StepPhotos } from '../../components/shared/StepPhotos';
import { TimelineStep } from '../../components/shared/TimelineStep';
import { KnownPages } from '../../src/KnownPages';
import { RaisedBedSoilLayers } from './RaisedBedSoilLayers';

const blobOrigin = 'https://myegtvromcktt2y7.public.blob.vercel-storage.com';

const sowingPhotos = [
    {
        src: `${blobOrigin}/plants/plant-closeup-001-OgsXPDLObcprJVGx1lsaF4eeae1eov.jpg`,
        alt: 'Mlada biljka u podignutoj gredici',
    },
    {
        src: `${blobOrigin}/plants/plant-closeup-002-3mIj5S8iEa1qKDmhferRTomx0OZRMX.jpg`,
        alt: 'Detalj biljke u podignutoj gredici',
    },
    {
        src: `${blobOrigin}/plants/plant-closeup-003-wXZ0Wbe70URA2ZeqhtSYEsurNInBM3.jpg`,
        alt: 'Biljka u rastu u podignutoj gredici',
    },
];

const maintenancePhotos = [
    {
        src: `${blobOrigin}/plants/plant-growing-001-z0VGjFxT0SPRhiJdHFLMyA3hhz0uRd.jpg`,
        alt: 'Održavana podignuta gredica s biljkama',
    },
    {
        src: `${blobOrigin}/plants/plant-growing-002-8ev5nCKH203QY9WX8C3AdUNND55xsM.jpg`,
        alt: 'Biljke u rastu u podignutoj gredici',
    },
];

export function RaisedBedHowItWorks() {
    return (
        <section
            aria-labelledby="raised-bed-how-it-works-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-10">
                <div className="flex flex-wrap items-end gap-x-16 gap-y-4">
                    <LandingSectionHeader
                        id="raised-bed-how-it-works-title"
                        eyebrow="Kako funkcionira tvoja gredica"
                        title={
                            <>
                                Četiri koraka od tla do tvog praga.{' '}
                                <span className="text-brand">
                                    Fizički rad je na OPG-u.
                                </span>
                            </>
                        }
                        className="min-w-0 flex-[1_1_32rem]"
                    />
                    <Typography
                        level="body1"
                        secondary
                        className="min-w-0 flex-[1_1_22rem] text-pretty text-lg leading-relaxed"
                    >
                        Ti planiraš što želiš posaditi u aplikaciji, partnerski
                        OPG obavlja radnje na gredici, a Gredice ti omogućuju
                        praćenje stanja, fotografije i dostavu ubranih plodova.
                    </Typography>
                </div>

                <ol
                    aria-label="Četiri koraka od tla do tvog praga"
                    className="flex flex-col"
                >
                    <TimelineStep
                        step={1}
                        actor="Tim na OPG-u"
                        actorIcon={<Sprout aria-hidden />}
                        highlighted
                        earth
                        title="Tlo i priprema"
                        media={<RaisedBedSoilLayers />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Sastav tla dio je usluge jer utječe na rast, vlagu i
                            hranjivost. Gredica se priprema u slojevima kako bi
                            biljke imale stabilan prostor za razvoj.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            U aplikaciji ne moraš upravljati zemljom ručno, ali
                            možeš pratiti radnje koje se odnose na tvoju
                            gredicu.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={2}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Sadnja biljaka"
                        media={<StepPhotos photos={sowingPhotos} />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Gredica je podijeljena na polja veličine{' '}
                            {FIELD_SIZE_LABEL}. U svako polje stane različit
                            broj biljaka, ovisno o vrsti i razmaku sadnje. Zato
                            je planiranje u aplikaciji važno prije nego što se
                            sadnja provede na OPG-u.
                        </Typography>
                        <div className="flex flex-wrap gap-x-6 gap-y-2">
                            <NavigatingButton
                                variant="link"
                                className="w-fit"
                                href={KnownPages.Sowing}
                            >
                                Kako funkcionira sjetva
                            </NavigatingButton>
                            <NavigatingButton
                                variant="link"
                                className="w-fit"
                                href={KnownPages.Plants}
                            >
                                Dostupne biljke
                            </NavigatingButton>
                        </div>
                    </TimelineStep>
                    <TimelineStep
                        step={3}
                        actor="Tim na OPG-u"
                        actorIcon={<Sprout aria-hidden />}
                        highlighted
                        title="Održavanje i praćenje"
                        media={<StepPhotos photos={maintenancePhotos} />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Održavanje uključuje radnje koje biljke trebaju kroz
                            sezonu: zalijevanje, prihranu, kontrolu korova,
                            zaštitu i druge zahvate ovisno o stanju biljaka. Te
                            radnje su dio usluge, a u aplikaciji možeš pratiti
                            što se događa s tvojom gredicom.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Fotografije i statusi pomažu ti razumjeti kako vrt
                            napreduje bez odlaska na lokaciju OPG-a.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={4}
                        actor="Ti, kod kuće"
                        actorIcon={<Home aria-hidden />}
                        title="Berba i dostava"
                        media={
                            <div className="flex h-56 items-center justify-center rounded-xl bg-muted dark:bg-accent">
                                <Image
                                    src={DeliveryTruck}
                                    alt="Dostavno vozilo s ubranim povrćem"
                                    sizes="192px"
                                    className="size-48 object-contain"
                                />
                            </div>
                        }
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Kada su biljke spremne, berba se provodi za tvoju
                            gredicu. Nakon berbe možeš naručiti dostavu ubranih
                            plodova kroz Gredice prema dostupnim terminima.
                        </Typography>
                        <div className="flex flex-wrap gap-x-6 gap-y-2">
                            <NavigatingButton
                                variant="link"
                                className="w-fit"
                                href={KnownPages.DeliveryZagreb}
                            >
                                Dostava povrća u Zagrebu
                            </NavigatingButton>
                            <NavigatingButton
                                variant="link"
                                className="w-fit"
                                href={KnownPages.Delivery}
                            >
                                Pravila, zone i termini
                            </NavigatingButton>
                        </div>
                    </TimelineStep>
                </ol>
            </div>
        </section>
    );
}
