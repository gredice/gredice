import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import DeliveryTruck from '../../assets/DeliveryTruck.webp';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { CtaBand } from '../../components/shared/CtaBand';
import { FactStrip } from '../../components/shared/FactStrip';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { ServicePageHeader } from '../../components/shared/seo/ServicePageHeader';
import { WhatsAppCard } from '../../components/social/WhatsAppCard';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { DeliveryFailedDelivery } from './DeliveryFailedDelivery';
import { DeliveryHero } from './DeliveryHero';
import { DeliveryHowItWorks } from './DeliveryHowItWorks';
import { DeliveryPickup } from './DeliveryPickup';
import { DeliverySummaryCard } from './DeliverySummaryCard';
import { DeliveryZones } from './DeliveryZones';
import { deliveryFacts } from './deliverySummary';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Dostava',
    description: 'Sve informacije o dostavi povrća iz tvojih gredica.',
    path: KnownPages.Delivery,
    eyebrow: 'Dostava uroda',
});

export default function DeliveryPage() {
    const googleMapsApiKey =
        process.env.NEXT_PUBLIC_GREDICE_GOOGLE_MAPS_API_KEY?.trim() ?? '';

    return (
        <>
            <ServicePageHeader service="delivery" label="Dostava" />
            <DeliveryHero />
            <div className="mt-6 sm:mt-10">
                <FactStrip label="Dostava u brojkama" facts={deliveryFacts} />
            </div>
            <DeliverySummaryCard />
            <DeliveryZones googleMapsApiKey={googleMapsApiKey} />
            <DeliveryHowItWorks />
            <DeliveryPickup />
            <DeliveryFailedDelivery />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <Typography level="h4" component="h2">
                    Imaš dodatna pitanja?
                </Typography>
                <WhatsAppCard />
            </div>
            <RelatedFaq placement="delivery" layout="split" />
            <CtaBand
                id="delivery-cta-title"
                title="Svježe iz tvoje gredice, ravno na prag."
                description="Kad povrće dozrije, naruči berbu i odaberi termin dostave."
                secondaryAction={{
                    href: KnownPages.Pricing,
                    label: 'Pogledaj cjenik',
                }}
                image={DeliveryTruck}
                className="mt-14 sm:mt-20"
            />
            <Row spacing={4} className="mt-12">
                <Typography level="body1">
                    Jesu li ti informacije korisne?
                </Typography>
                <FeedbackModal topic="www/delivery" />
            </Row>
        </>
    );
}
