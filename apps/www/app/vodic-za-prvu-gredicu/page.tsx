import { adviceLabel } from '@gredice/js/advice';
import { firstRaisedBedTutorialPath } from '@gredice/js/raisedBedTutorial';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { CtaBand } from '../../components/shared/CtaBand';
import { FactStrip } from '../../components/shared/FactStrip';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { FirstBedGuideHelp } from './FirstBedGuideHelp';
import { FirstBedGuideHero } from './FirstBedGuideHero';
import { FirstBedGuideOverview } from './FirstBedGuideOverview';
import { FirstBedGuideTasks } from './FirstBedGuideTasks';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Vodič za prvu gredicu',
    description:
        'Korak-po-korak vodič kroz prvi plan sadnje u Gredicama: od odabira obroka do popunjavanja praznih polja.',
    path: firstRaisedBedTutorialPath,
    eyebrow: 'Vodič',
});

export default function FirstRaisedBedGuidePage() {
    return (
        <>
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel, href: KnownPages.Advice },
                    { label: 'Vodič za prvu gredicu' },
                ]}
            />
            <FirstBedGuideHero />
            <div className="mt-6 sm:mt-10">
                <FactStrip
                    label="Prvi plan sadnje u brojkama"
                    facts={[
                        {
                            key: 'questions',
                            value: '2',
                            label: 'kratka koraka do prijedloga sadnje',
                        },
                        {
                            key: 'planted',
                            value: '12',
                            label: 'predloženih sadnji u košari',
                        },
                        {
                            key: 'empty',
                            value: '6',
                            label: 'praznih polja za tvoj odabir',
                        },
                        {
                            key: 'fields',
                            value: '18',
                            label: 'polja u cijeloj gredici',
                        },
                    ]}
                />
            </div>
            <FirstBedGuideOverview />
            <FirstBedGuideTasks />
            <FirstBedGuideHelp />
            <RelatedFaq placement="firstGarden" layout="split" />
            <CtaBand
                id="first-bed-guide-cta-title"
                title="Složi prvi plan sadnje u svojoj gredici."
                description="Aplikacija predloži raspored za 12 polja, a preostalih šest uređuješ po svome."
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
                <FeedbackModal topic="www/first-raised-bed-guide" />
            </Row>
        </>
    );
}
