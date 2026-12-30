import { slugify } from '@gredice/js/slug';
import { Button } from '@gredice/ui/Button';
import {
    Feature1,
    MetricGrid,
    type SectionData,
    StepList,
} from '@gredice/ui/cms';
import {
    GameCalendarIcon,
    GameCameraIcon,
    GameContactIcon,
    GameDeliveryIcon,
    GameGardenPlanIcon,
    GameHarvestIcon,
    GameHealthIcon,
    GameJournalIcon,
    GameLeafIcon,
    GameLocationIcon,
    GameMarketStallIcon,
    GameSeedlingIcon,
    GameSeedPacketIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { LandingSectionHeader } from '../../../components/landing/LandingSectionHeader';
import { KnownPages } from '../../../src/KnownPages';

// Use the editor's icon name or the named step, never its position in the list.
const icons = new Map([
    ['inputs', GameSeedPacketIcon],
    ['water', GameWaterIcon],
    ['hygiene', GameHealthIcon],
    ['harvest', GameHarvestIcon],
    ['traceability', GameJournalIcon],
    ['deviation', GameContactIcon],
    ['sprout', GameSeedlingIcon],
    ['leaf', GameLeafIcon],
    ['slozi-svoju-gredicu', GameGardenPlanIcon],
    ['prati-kako-vrt-raste', GameCameraIcon],
    ['naruci-berbu', GameHarvestIcon],
    ['odaberi-dostavu-ili-preuzimanje', GameDeliveryIcon],
    ['zagreb', GameLocationIcon],
    ['osobno-preuzimanje', GameMarketStallIcon],
    ['planiranje', GameCalendarIcon],
    ['izvan-zagreba', GameDeliveryIcon],
]);

export function GuideHighlights(section: SectionData) {
    const { header, tagline, description, features, ctas } = section;
    const steps = section.component === 'StepList';
    const metrics = section.component === 'MetricGrid';
    if (
        !header ||
        !features?.length ||
        section.asset ||
        section.assetUrl ||
        features.some(
            (item) =>
                !item.header ||
                item.asset ||
                item.assetUrl ||
                (item.iconName && !icons.has(item.iconName)),
        ) ||
        ctas?.some((action) => action.icon || action.iconName)
    ) {
        const Fallback = steps ? StepList : metrics ? MetricGrid : Feature1;
        return <Fallback {...section} />;
    }
    const List = steps ? 'ol' : 'ul';
    return (
        <section className="flex flex-col gap-7 pt-12 pb-4 sm:pt-16">
            <LandingSectionHeader
                id={slugify(header)}
                eyebrow={tagline ?? ''}
                title={header}
                description={description}
            />
            <List
                className={cx(
                    'm-0 grid list-none p-0 sm:grid-cols-2',
                    metrics || steps ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
                    metrics
                        ? 'gap-px overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-border'
                        : 'gap-5',
                )}
            >
                {features.map((item, index) => {
                    const id = slugify(item.header ?? '');
                    const Icon = icons.get(
                        item.iconName ??
                            (metrics ? slugify(item.tagline ?? '') : id),
                    );
                    return (
                        <li
                            key={item.id ?? item.tagline ?? id}
                            className={cx(
                                'flex flex-col gap-3 p-5 sm:p-6',
                                metrics
                                    ? 'bg-card'
                                    : 'rounded-2xl border border-tertiary border-b-4 bg-card',
                                steps && 'relative',
                            )}
                        >
                            {steps && (
                                <span
                                    aria-hidden
                                    className="landing-step-number absolute top-5 right-5"
                                >
                                    {index + 1}
                                </span>
                            )}
                            {Icon && (
                                <Icon
                                    aria-hidden
                                    className={steps ? 'size-20' : 'size-12'}
                                />
                            )}
                            {item.tagline && (
                                <span className="text-sm font-semibold text-secondary-foreground">
                                    {item.tagline}
                                </span>
                            )}
                            <Typography
                                id={metrics ? undefined : id}
                                level={metrics ? 'h4' : 'h5'}
                                component="h3"
                            >
                                {item.header}
                            </Typography>
                            <Typography
                                level="body1"
                                secondary
                                className="text-pretty"
                            >
                                {item.description}
                            </Typography>
                        </li>
                    );
                })}
            </List>
            {ctas?.length ? (
                <div className="flex flex-wrap gap-3">
                    {ctas.map((action) => (
                        <Button
                            key={action.href}
                            color={action.secondary ? 'neutral' : 'brand'}
                            variant={action.secondary ? 'outlined' : 'solid'}
                            href={action.href}
                            navigation={
                                action.href.startsWith(`${KnownPages.News}/`)
                                    ? 'document'
                                    : action.navigation
                            }
                        >
                            {action.label}
                        </Button>
                    ))}
                </div>
            ) : null}
        </section>
    );
}
