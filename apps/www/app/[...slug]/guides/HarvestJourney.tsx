import { slugify } from '@gredice/js/slug';
import { type SectionData, TextBlock } from '@gredice/ui/cms';
import {
    GameDeliveryIcon,
    GameHarvestIcon,
    GameRaisedBedSimpleIcon,
} from '@gredice/ui/GameIcons';
import { ArrowRight } from '@gredice/ui/icons';
import { LandingSectionHeader } from '../../../components/landing/LandingSectionHeader';

const stages = [
    { title: 'Uzgoj', icon: GameRaisedBedSimpleIcon },
    { title: 'Berba', icon: GameHarvestIcon },
    { title: 'Dostava', icon: GameDeliveryIcon },
];

export function HarvestJourney(section: SectionData) {
    if (
        !section.header ||
        section.ctas?.length ||
        section.assetUrl ||
        section.asset
    ) {
        return <TextBlock {...section} />;
    }
    return (
        <section className="grid items-center gap-6 pt-10 lg:grid-cols-[3fr_2fr] lg:gap-16">
            <LandingSectionHeader
                id={slugify(section.header)}
                eyebrow={section.tagline ?? ''}
                title={section.header}
                description={section.description}
            />
            <ol className="m-0 flex list-none items-center justify-evenly gap-2 rounded-2xl border border-tertiary border-b-4 bg-card px-3 py-6 sm:px-6">
                {stages.map(({ title, icon: Icon }, index) => (
                    <li
                        key={title}
                        className="relative flex flex-1 flex-col items-center gap-2 text-sm font-semibold sm:text-base"
                    >
                        {index > 0 && (
                            <ArrowRight
                                aria-hidden
                                className="absolute -left-1 top-6 size-4 -translate-x-1/2 text-brand sm:top-10 sm:size-5"
                            />
                        )}
                        <Icon aria-hidden className="size-16 sm:size-24" />
                        {title}
                    </li>
                ))}
            </ol>
        </section>
    );
}
