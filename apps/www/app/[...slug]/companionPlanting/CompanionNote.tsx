import { slugify } from '@gredice/js/slug';
import { CalloutBlock, type SectionData } from '@gredice/ui/cms';
import { Typography } from '@gredice/ui/Typography';
import { PublicGardenIllustration } from '../../../components/visuals/PublicGardenIllustration';

export function CompanionNote(section: SectionData) {
    if (!section.header || section.ctas?.length) {
        return <CalloutBlock {...section} />;
    }

    return (
        <section className="earth-card my-6 flex items-center justify-between gap-6 rounded-2xl border border-b-4 p-6 sm:px-10">
            <div className="flex max-w-3xl flex-col gap-3">
                {section.tagline && (
                    <Typography level="body1" semiBold className="text-brand">
                        {section.tagline}
                    </Typography>
                )}
                <Typography
                    id={slugify(section.header)}
                    level="h4"
                    component="h2"
                >
                    {section.header}
                </Typography>
                <Typography level="body1" secondary className="text-pretty">
                    {section.description}
                </Typography>
            </div>
            <PublicGardenIllustration
                kind="care"
                size={160}
                className="hidden sm:block"
            />
        </section>
    );
}
