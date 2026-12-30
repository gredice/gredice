import { slugify } from '@gredice/js/slug';
import { CmsMediaImage, Heading1, type SectionData } from '@gredice/ui/cms';
import { Truck } from '@gredice/ui/icons';
import { PageHero } from '../../../components/shared/PageHero';
import { PublicGardenIllustration } from '../../../components/visuals/PublicGardenIllustration';
import { DeliveryAvailabilityChecker } from '../../dostava/DeliveryAvailabilityChecker';

export function ZagrebHero(section: SectionData) {
    const {
        header,
        tagline,
        description,
        ctas,
        assetUrl,
        assetDarkUrl,
        assetAlt,
    } = section;
    const [primary, secondary] = ctas ?? [];
    if (
        !header ||
        !tagline ||
        section.asset ||
        !primary ||
        primary.secondary ||
        !secondary?.secondary ||
        ctas?.length !== 2 ||
        ctas.some(
            (action) => action.icon || action.iconName || action.navigation,
        )
    ) {
        return <Heading1 {...section} />;
    }

    return (
        <>
            <PageHero
                id={slugify(header)}
                chipIcon={<Truck aria-hidden />}
                chip={tagline}
                title={header}
                description={description}
                primaryAction={primary}
                secondaryAction={secondary}
            >
                <PublicGardenIllustration
                    kind="delivery"
                    size={448}
                    loading="eager"
                    className="mx-auto size-56 sm:size-80 lg:size-[28rem]"
                />
            </PageHero>
            <div className="mt-8 grid items-center gap-6 sm:mt-12 lg:grid-cols-2 lg:gap-10">
                <DeliveryAvailabilityChecker />
                {assetUrl && (
                    <CmsMediaImage
                        src={assetUrl}
                        darkSrc={assetDarkUrl}
                        alt={assetAlt}
                        className="aspect-[2/1] w-full rounded-3xl object-cover lg:aspect-auto lg:h-full lg:max-h-96"
                    />
                )}
            </div>
        </>
    );
}
