import { FIELD_SIZE_LABEL } from '@gredice/js/plants';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import RaisedBedMaintenance from '../../assets/RaisedBedMaintenance.webp';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { CtaBand } from '../../components/shared/CtaBand';
import { FactStrip } from '../../components/shared/FactStrip';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { ServicePageHeader } from '../../components/shared/seo/ServicePageHeader';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { gardenCareDescription } from '../../src/landingContent';
import { RaisedBedBilling } from './RaisedBedBilling';
import { RaisedBedHero } from './RaisedBedHero';
import { RaisedBedHowItWorks } from './RaisedBedHowItWorks';
import { RaisedBedLocation } from './RaisedBedLocation';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Podignuta gredica',
    description:
        'Kako funkcionira tvoja podignuta gredica u Gredicama: tlo, sadnja, održavanje, berba i dostava.',
    path: KnownPages.RaisedBeds,
    eyebrow: 'Vrt po tvom',
});

export default function RaisedBedPage() {
    return (
        <>
            <ServicePageHeader service="garden" label="Podignuta gredica" />
            <RaisedBedHero />
            <div className="mt-6 sm:mt-10">
                <FactStrip
                    label="Gredica u brojkama"
                    facts={[
                        {
                            key: 'area',
                            value: '2 m²',
                            label: 'površina gredice (2\u00A0×\u00A01\u00A0m)',
                        },
                        {
                            key: 'fields',
                            value: '18',
                            label: 'polja za planiranje sadnje',
                        },
                        {
                            key: 'field-size',
                            value: FIELD_SIZE_LABEL,
                            label: 'veličina jednog polja',
                            compact: true,
                        },
                        {
                            key: 'height',
                            value: '20 cm',
                            label: 'visina podignute gredice',
                        },
                    ]}
                />
            </div>
            <RaisedBedHowItWorks />
            <RaisedBedBilling />
            <RaisedBedLocation />
            <RelatedFaq placement="raisedBed" layout="split" />
            <CtaBand
                id="raised-bed-cta-title"
                title="Tvoja gredica od 2 m² čeka."
                description={gardenCareDescription}
                secondaryAction={{
                    href: KnownPages.Pricing,
                    label: 'Pogledaj cjenik',
                }}
                image={RaisedBedMaintenance}
                className="mt-14 sm:mt-20"
            />
            <Row spacing={4} className="mt-12">
                <Typography level="body1">
                    Jesu li ti informacije korisne?
                </Typography>
                <FeedbackModal topic="www/raised-beds" />
            </Row>
        </>
    );
}
