import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { CtaBand } from '../../components/shared/CtaBand';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { WhatsAppCard } from '../../components/social/WhatsAppCard';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { AboutHero } from './AboutHero';
import { AboutStory } from './AboutStory';
import { AboutValues } from './AboutValues';

export const metadata = createPublicMetadata({
    title: 'O nama',
    description:
        'Upoznaj Gredice d.o.o. i saznaj kako na partnerskom OPG-u u Bosiljevu uzgajamo povrće iz tvojeg vrta.',
    path: KnownPages.AboutUs,
    eyebrow: 'O Gredicama',
});

export default function AboutUsPage() {
    return (
        <>
            <AboutHero />
            <AboutStory />
            <AboutValues />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <Typography level="h4" component="h2">
                    Imaš pitanja ili želiš surađivati?
                </Typography>
                <WhatsAppCard />
            </div>
            <CtaBand
                id="about-cta-title"
                title="Zasadi svoj vrt s nama."
                description="Složi svoju gredicu u aplikaciji, a tim na partnerskom OPG-u pobrinut će se za sve ostalo."
                secondaryAction={{
                    href: `${KnownPages.Landing}#kako-funkcionira`,
                    label: 'Kako funkcionira',
                }}
                className="mt-14 sm:mt-20"
            />
            <Row spacing={4} className="mt-12">
                <Typography level="body1">
                    Jesu li ti informacije korisne?
                </Typography>
                <FeedbackModal topic="www/about-us" />
            </Row>
        </>
    );
}
