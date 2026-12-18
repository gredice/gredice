import { getGardenBaseUrl } from '@gredice/js/urls';
import { Home, Mobile, Sprout } from '@gredice/ui/icons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { getDailyLandingPricing } from '../../app/getLandingPricing';
import DeliveryTruck from '../../assets/DeliveryTruck.webp';
import RaisedBedMaintenance from '../../assets/RaisedBedMaintenance.webp';
import SeedsAndTransplants from '../../assets/SeedsAndTransplants.webp';
import { formatPrice } from '../../lib/formatPrice';
import { KnownPages } from '../../src/KnownPages';
import { landingSteps } from '../../src/landingContent';
import { LandingCheckItem } from './LandingCheckItem';
import { LandingStepCard } from './LandingStepCard';

export const landingHowItWorksId = 'kako-funkcionira';

export async function LandingHowItWorks() {
    const pricing = await getDailyLandingPricing();
    const minPlantPrice = pricing?.minPlantPrice;
    const deliveryZoneRadius = pricing?.delivery?.zoneRadius;

    return (
        <section
            aria-labelledby="landing-how-it-works-title"
            className="scroll-mt-24 py-14 sm:py-20"
            id={landingHowItWorksId}
        >
            <div className="flex flex-col gap-10">
                <div className="flex flex-wrap items-end gap-x-16 gap-y-4">
                    <div className="flex min-w-0 flex-[1_1_32rem] flex-col gap-3">
                        <Typography
                            level="body1"
                            semiBold
                            className="text-brand"
                        >
                            Kako funkcionira
                        </Typography>
                        <Typography
                            id="landing-how-it-works-title"
                            level="h2"
                            className="text-4xl sm:text-5xl"
                        >
                            <span className="whitespace-nowrap">Klikneš.</span>{' '}
                            <span className="whitespace-nowrap text-brand">
                                Mi sadimo.
                            </span>{' '}
                            <span className="whitespace-nowrap">
                                Ti uživaš.
                            </span>
                        </Typography>
                    </div>
                    <Typography
                        level="body1"
                        secondary
                        className="min-w-0 flex-[1_1_22rem] text-pretty text-lg leading-relaxed"
                    >
                        Dobivaš vlastitu podignutu gredicu od 2 m² na
                        partnerskom OPG-u. Ti u aplikaciji biraš što raste, tim
                        na OPG-u obavlja sav fizički rad, a plodove ti dostavimo
                        na kućni prag.
                    </Typography>
                </div>

                <ol
                    aria-label="Tri koraka do povrća iz tvoje gredice"
                    className="flex flex-col lg:grid lg:grid-cols-3 lg:gap-6"
                >
                    <LandingStepCard
                        step={1}
                        timing="Danas, u par klikova"
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        image={SeedsAndTransplants}
                        imageAlt="Sjeme i presadnice"
                        title={landingSteps.plan.title}
                        tagline="Složiš svoju gredicu u aplikaciji"
                        description={landingSteps.plan.description}
                        facts={
                            <>
                                <LandingCheckItem>
                                    Svih 18 polja uređuješ po svom
                                </LandingCheckItem>
                                <LandingCheckItem>
                                    Povrće, začinsko bilje i cvijeće
                                </LandingCheckItem>
                                {typeof minPlantPrice === 'number' ? (
                                    <LandingCheckItem>
                                        Jedna sadnja od{' '}
                                        {formatPrice(minPlantPrice)}
                                    </LandingCheckItem>
                                ) : null}
                            </>
                        }
                        href={KnownPages.FirstRaisedBedGuide}
                        linkLabel="Vodič za prvu gredicu"
                        showConnector
                    />
                    <LandingStepCard
                        step={2}
                        timing="Kroz cijelu sezonu"
                        actor="Tim na OPG-u"
                        actorIcon={<Sprout aria-hidden />}
                        highlighted
                        image={RaisedBedMaintenance}
                        imageAlt="Održavanje gredice"
                        title={landingSteps.grow.title}
                        tagline="Na pravoj gredici"
                        description={landingSteps.grow.description}
                        facts={
                            <>
                                <LandingCheckItem>
                                    Priprema tla, sadnja, zalijevanje i njega
                                </LandingCheckItem>
                                <LandingCheckItem>
                                    Fotografije i obavijesti s terena
                                </LandingCheckItem>
                                <LandingCheckItem>
                                    Zapis svake radnje na tvojoj gredici
                                </LandingCheckItem>
                            </>
                        }
                        href={KnownPages.Operations}
                        linkLabel="Sve radnje i cijene"
                        showConnector
                    />
                    <LandingStepCard
                        step={3}
                        timing="Kad plodovi dozriju"
                        actor="Ti, kod kuće"
                        actorIcon={<Home aria-hidden />}
                        image={DeliveryTruck}
                        imageAlt="Dostava povrća"
                        title={landingSteps.harvest.title}
                        tagline="Svježe ubrano, ravno na tvoj prag"
                        description={landingSteps.harvest.description}
                        facts={
                            <>
                                <LandingCheckItem>
                                    Besplatna{' '}
                                    <Link
                                        href={KnownPages.DeliveryZagreb}
                                        className="underline underline-offset-4"
                                    >
                                        dostava povrća u Gradu Zagrebu
                                    </Link>
                                </LandingCheckItem>
                                {typeof deliveryZoneRadius === 'number' ? (
                                    <LandingCheckItem>
                                        Dostava u Hrvatskoj do{' '}
                                        {deliveryZoneRadius.toString()} km od
                                        Gredice HQ-a
                                    </LandingCheckItem>
                                ) : null}
                                <LandingCheckItem>
                                    Ili osobno preuzimanje u Zagrebu
                                </LandingCheckItem>
                            </>
                        }
                        href={KnownPages.Delivery}
                        linkLabel="Provjeri dostavu na svoju adresu"
                    />
                </ol>

                <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 rounded-2xl bg-muted p-6 sm:p-7">
                    <div className="flex min-w-0 flex-[1_1_26rem] flex-col gap-2">
                        <Typography level="h5" component="p">
                            Gredica od 2 m², samo tvoja
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Plaćaš samo biljke i radnje koje odabereš. Ako
                            biljka ne nikne, puni iznos sadnje vraćamo na tvoj
                            saldo.
                        </Typography>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link
                            className="inline-flex items-center underline underline-offset-4"
                            href={KnownPages.Advice}
                        >
                            Savjeti i planovi sadnje
                        </Link>
                        <NavigatingButton
                            href={getGardenBaseUrl()}
                            color="brand"
                        >
                            Složi svoju gredicu
                        </NavigatingButton>
                    </div>
                </div>
            </div>
        </section>
    );
}
