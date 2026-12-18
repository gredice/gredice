import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { CtaBand } from '../../components/shared/CtaBand';
import { FactStrip } from '../../components/shared/FactStrip';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { ServicePageHeader } from '../../components/shared/seo/ServicePageHeader';
import { formatPrice } from '../../lib/formatPrice';
import { getOperationsData } from '../../lib/plants/getOperationsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { getLandingPricing } from '../getLandingPricing';
import { SowingCalendars } from './SowingCalendars';
import { SowingHero } from './SowingHero';
import { SowingHowItWorks } from './SowingHowItWorks';
import { SowingSeasonalBenefits } from './SowingSeasonalBenefits';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Sjetva biljaka',
    description:
        'Saznaj kako funkcionira sjetva biljaka u Gredicama, koliko košta i koje sezonske pogodnosti dobivaš.',
    path: KnownPages.Sowing,
    eyebrow: 'Planiranje vrta',
});

const DEFAULT_FREE_WATERING_OPERATION_LABEL = 'Površinsko zalijevanje (20 L)';
const FREE_WATERING_OPERATION_ID = 274;

export default async function SowingPage() {
    const [operationsData, pricing] = await Promise.all([
        getOperationsData(),
        getLandingPricing(),
    ]);
    // Same starting price the landing page and /cjenik quote.
    const minPlantPrice = pricing?.minPlantPrice ?? null;
    const freeWateringOperationLabel =
        operationsData.find(
            (operation) => operation.id === FREE_WATERING_OPERATION_ID,
        )?.information.label ?? DEFAULT_FREE_WATERING_OPERATION_LABEL;

    return (
        <>
            <ServicePageHeader service="sowing" label="Sjetva" />
            <SowingHero />
            <div className="mt-6 sm:mt-10">
                <FactStrip
                    label="Sjetva u brojkama"
                    facts={[
                        minPlantPrice === null
                            ? {
                                  key: 'price',
                                  value: 'Po sadnji',
                                  label: 'tako se naplaćuje sjetva',
                                  compact: true,
                              }
                            : {
                                  key: 'price',
                                  value: formatPrice(minPlantPrice),
                                  label: 'najniža cijena sadnje',
                              },
                        {
                            key: 'earliest',
                            value: 'Sutra',
                            label: 'najraniji termin sjetve',
                        },
                        {
                            key: 'latest',
                            value: '180 dana',
                            label: 'unaprijed, od 1. prosinca do kraja veljače',
                            compact: true,
                        },
                        {
                            key: 'waterings',
                            value: '3 ili 5',
                            label: 'besplatnih zalijevanja po gredici',
                        },
                    ]}
                />
            </div>
            <SowingHowItWorks minPlantPrice={minPlantPrice} />
            <SowingCalendars />
            <SowingSeasonalBenefits
                freeWateringOperationLabel={freeWateringOperationLabel}
            />
            <RelatedFaq placement="sowing" layout="split" />
            <CtaBand
                id="sowing-cta-title"
                title="Posij prvu biljku u svoju gredicu."
                description="Odaberi biljke i zakaži sjetvu u aplikaciji."
                secondaryAction={{
                    href: KnownPages.Plants,
                    label: 'Pogledaj biljke',
                }}
                className="mt-14 sm:mt-20"
            />
            <Row spacing={4} className="mt-12">
                <Typography level="body1">
                    Jesu li ti informacije korisne?
                </Typography>
                <FeedbackModal topic="www/sowing" />
            </Row>
        </>
    );
}
