import { slugify } from '@gredice/js/slug';
import { type SectionData, TextBlock } from '@gredice/ui/cms';
import {
    GameCalendarIcon,
    GameRulerIcon,
    GameSunIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { LandingSectionHeader } from '../../../components/landing/LandingSectionHeader';

const conditions = [
    {
        icon: GameRulerIcon,
        name: 'Razmak',
        question: 'Koliko mjesta treba svakoj biljci?',
    },
    {
        icon: GameSunIcon,
        name: 'Svjetlo',
        question: 'Hoće li viša biljka zasjeniti nižu?',
    },
    {
        icon: GameWaterIcon,
        name: 'Voda',
        question: 'Koliko često treba zalijevati svaku biljku?',
    },
    {
        icon: GameCalendarIcon,
        name: 'Sezona',
        question: 'Kada će obje biljke biti na gredici?',
    },
];

export function CompanionBasics(section: SectionData) {
    if (!section.header || section.ctas?.length) {
        return <TextBlock {...section} />;
    }

    return (
        <section className="grid items-center gap-6 py-12 sm:py-16 lg:grid-cols-2 lg:gap-12">
            <LandingSectionHeader
                id={slugify(section.header)}
                eyebrow={section.tagline ?? ''}
                title={section.header}
                description={section.description}
            />
            <dl className="m-0 grid gap-px overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-border sm:grid-cols-2">
                {conditions.map(({ icon: Icon, name, question }) => (
                    <div
                        key={name}
                        className="flex flex-col gap-1 bg-card p-4 sm:p-5"
                    >
                        <dt className="flex items-center gap-3 font-semibold">
                            <Icon aria-hidden className="size-10" />
                            {name}
                        </dt>
                        <dd className="m-0 text-pretty pl-[3.25rem] text-sm text-secondary-foreground">
                            {question}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
