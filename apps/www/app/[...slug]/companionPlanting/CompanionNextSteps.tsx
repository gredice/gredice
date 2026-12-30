import { slugify } from '@gredice/js/slug';
import { CtaBand as CmsCtaBand, type SectionData } from '@gredice/ui/cms';
import { CtaBand } from '../../../components/shared/CtaBand';

export function CompanionNextSteps(section: SectionData) {
    const { header, description, ctas } = section;
    const [primary, secondary] = ctas ?? [];
    if (
        !header ||
        typeof description !== 'string' ||
        section.tagline ||
        !primary ||
        primary.secondary ||
        (secondary && !secondary.secondary) ||
        (ctas && ctas.length > 2) ||
        ctas?.some(
            (action) => action.icon || action.iconName || action.navigation,
        )
    ) {
        return <CmsCtaBand {...section} />;
    }

    return (
        <CtaBand
            id={slugify(header)}
            title={header}
            description={description}
            primaryAction={primary}
            secondaryAction={secondary}
            className="mb-8 mt-6"
        />
    );
}
