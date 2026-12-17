import { PageHeader } from '@gredice/ui/PageHeader';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { FaqCategorySection } from '../../components/faq/FaqCategorySection';
import { FaqCategoryVisual } from '../../components/faq/FaqCategoryVisual';
import { groupFaqCategories } from '../../components/faq/groupFaqCategories';
import { CtaBand } from '../../components/shared/CtaBand';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PageSectionNav } from '../../components/shared/PageSectionNav';
import { NoDataPlaceholder } from '../../components/shared/placeholders/NoDataPlaceholder';
import { WhatsAppCard } from '../../components/social/WhatsAppCard';
import { getFaqData } from '../../lib/plants/getFaqData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { gardenCareDescription } from '../../src/landingContent';

export const revalidate = 86400;
/** Category sections that can render in the first viewport load their artwork eagerly. */
const eagerFaqSectionCount = 2;
const pageEyebrow = 'Pomoć i podrška';

export const metadata = createPublicMetadata({
    title: 'Česta pitanja',
    description:
        'Od prve sadnje do dostave: pronađi odgovor za svoj sljedeći korak.',
    path: KnownPages.FAQ,
    eyebrow: pageEyebrow,
});

export default async function FaqPage() {
    const faq = await getFaqData();
    const sections = groupFaqCategories(faq);

    return (
        <Stack>
            <div className="pt-8 md:pt-12">
                <PageHeader
                    tagline={pageEyebrow}
                    header="Česta pitanja"
                    subHeader="Od prve sadnje do dostave: pronađi odgovor za svoj sljedeći korak."
                />
            </div>
            <PageSectionNav
                label="Kategorije čestih pitanja"
                items={sections.map(({ category }) => ({
                    id: category.information.name,
                    label: category.information.label,
                    icon: (
                        <FaqCategoryVisual
                            category={category}
                            size={24}
                            className="size-6"
                            loading="eager"
                        />
                    ),
                }))}
                className="mt-6"
            />
            <Stack spacing={8} className="mt-8">
                {!faq?.length && (
                    <div className=" border rounded py-4 md:col-span-2">
                        <NoDataPlaceholder>
                            Nema dostupnih pitanja
                        </NoDataPlaceholder>
                    </div>
                )}
                {sections.map(({ category, entries }, sectionIndex) => (
                    <FaqCategorySection
                        key={category.information.name}
                        category={category}
                        entries={entries}
                        imageLoading={
                            sectionIndex < eagerFaqSectionCount
                                ? 'eager'
                                : 'lazy'
                        }
                    />
                ))}
                <Stack spacing={4}>
                    <Typography level="h4" component="h2">
                        Nema tvojeg pitanja?
                    </Typography>
                    <Typography>
                        Za pitanje o svojoj gredici ili narudžbi{' '}
                        <Link className="underline" href={KnownPages.Contact}>
                            javi nam se izravno
                        </Link>
                        . Za razmjenu iskustava pridruži se zajednici.
                    </Typography>
                    <WhatsAppCard />
                </Stack>
            </Stack>
            <CtaBand
                id="faq-cta-title"
                title="Sve jasno? Složi prvu gredicu."
                description={gardenCareDescription}
                secondaryAction={{
                    href: KnownPages.Pricing,
                    label: 'Pogledaj cjenik',
                }}
                className="mt-12"
            />
            <Row spacing={4} className="mt-8">
                <Typography level="body1">
                    Jesu li ti informacije korisne?
                </Typography>
                <FeedbackModal topic="www/faq" />
            </Row>
        </Stack>
    );
}
