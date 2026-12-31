import type { SectionData } from '@gredice/ui/cms';
import { Sprout } from '@gredice/ui/icons';
import { PageHeaderSection } from '@gredice/ui/PageHeader';
import Image from 'next/image';
import { PageHero } from '../../../components/shared/PageHero';
import { KnownPages } from '../../../src/KnownPages';

export function HarvestHero(section: SectionData) {
    if (section.assetUrl || section.asset) {
        return <PageHeaderSection {...section} />;
    }
    return (
        <PageHero
            chipIcon={<Sprout aria-hidden />}
            chip={section.tagline ?? 'Od gredice do stola'}
            title={section.header}
            description={section.description}
            primaryAction={{
                href: KnownPages.Contact,
                label: 'Pitaj nas o urodu',
            }}
            secondaryAction={{
                href: KnownPages.Delivery,
                label: 'Kako dostavljamo',
            }}
        >
            <Image
                src="/assets/faq-categories/harvest-safety.webp"
                alt=""
                width={512}
                height={512}
                preload
                sizes="(min-width: 1024px) 448px, (min-width: 640px) 320px, 224px"
                className="mx-auto size-56 object-contain sm:size-80 lg:size-[28rem]"
            />
        </PageHero>
    );
}
