import { slugify } from '@gredice/js/slug';
import { Feature1, type SectionData } from '@gredice/ui/cms';
import {
    GameHeartIcon,
    GameInformationIcon,
    GameRulerIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { LandingSectionHeader } from '../../../components/landing/LandingSectionHeader';

// The published CMS features have no ids. Match the same anchors used on
// the guide so editorial reordering never changes a recommendation's meaning.
const signals = new Map([
    ['dobri-susjedi', { icon: GameHeartIcon, border: 'border-b-emerald-500' }],
    [
        'izbjegavati-blizinu',
        { icon: GameRulerIcon, border: 'border-b-amber-500' },
    ],
    [
        'neutralne-kombinacije',
        { icon: GameInformationIcon, border: 'border-b-sky-500' },
    ],
]);

export function CompanionRecommendations(section: SectionData) {
    const { features, header, tagline, description } = section;
    if (
        !header ||
        !features?.length ||
        section.assetUrl ||
        section.ctas?.length ||
        features.some((item) => item.assetUrl || item.iconName || !item.header)
    ) {
        return <Feature1 {...section} />;
    }

    return (
        <section className="flex flex-col gap-7 pb-6">
            <LandingSectionHeader
                id={slugify(header)}
                eyebrow={tagline ?? ''}
                title={header}
                description={description}
            />
            <div className="grid gap-5 lg:grid-cols-3">
                {features.map((feature) => {
                    const id = slugify(feature.header ?? '');
                    const signal = signals.get(id);
                    return (
                        <div
                            key={id}
                            className={cx(
                                'flex flex-col gap-3',
                                signal
                                    ? [
                                          'rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-6',
                                          signal.border,
                                      ]
                                    : 'col-span-full max-w-3xl pt-3',
                            )}
                        >
                            <Typography
                                id={id}
                                level="h5"
                                component="h3"
                                className="flex items-center gap-3"
                            >
                                {signal && (
                                    <signal.icon
                                        aria-hidden
                                        className="size-12 shrink-0"
                                    />
                                )}
                                {feature.header}
                            </Typography>
                            <Typography
                                level="body1"
                                secondary
                                className="text-pretty"
                            >
                                {feature.description}
                            </Typography>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
