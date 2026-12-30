import { slugify } from '@gredice/js/slug';
import { Button } from '@gredice/ui/Button';
import type { SectionData } from '@gredice/ui/cms';
import {
    GameCalendarIcon,
    GameDeliveryIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

const illustrations = new Map([
    [
        'aktualna-dostupnost-biljaka',
        { icon: GameSeedlingIcon, border: 'border-b-emerald-500' },
    ],
    [
        'vrijeme-do-berbe',
        { icon: GameCalendarIcon, border: 'border-b-amber-500' },
    ],
    ['pravila-dostave', { icon: GameDeliveryIcon, border: 'border-b-sky-500' }],
]);

export function DeliveryGuideSection({
    tagline,
    header,
    description,
    features,
    ctas,
    component,
    children,
}: SectionData & { children?: ReactNode }) {
    return (
        <section className="flex min-w-0 flex-col items-start gap-5">
            <div className="flex max-w-3xl flex-col gap-3">
                {tagline && (
                    <Typography semiBold className="text-brand">
                        {tagline}
                    </Typography>
                )}
                {header && (
                    <Typography
                        level="h2"
                        id={slugify(header)}
                        className="text-3xl sm:text-4xl"
                    >
                        {header}
                    </Typography>
                )}
                {description && (
                    <Typography
                        level="body1"
                        secondary
                        className="text-pretty text-lg leading-relaxed"
                    >
                        {description}
                    </Typography>
                )}
            </div>
            {children}
            {component === 'Feature1' && features?.length ? (
                <div className="grid w-full gap-5 lg:grid-cols-3">
                    {features.map((feature) => {
                        const id = slugify(feature.header ?? '');
                        const illustration = illustrations.get(id);
                        return (
                            <div
                                className={cx(
                                    'flex flex-col gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-6',
                                    illustration?.border,
                                )}
                                key={id}
                            >
                                <Typography
                                    level="h5"
                                    component="h3"
                                    id={id}
                                    className="flex items-center gap-3"
                                >
                                    {illustration && (
                                        <illustration.icon
                                            aria-hidden
                                            className="size-12 shrink-0"
                                        />
                                    )}
                                    {feature.header}
                                </Typography>
                                <Typography
                                    level="body1"
                                    secondary
                                    className="text-pretty leading-relaxed"
                                >
                                    {feature.description}
                                </Typography>
                            </div>
                        );
                    })}
                </div>
            ) : null}
            {ctas?.length ? (
                <div className="flex max-w-full flex-wrap gap-3">
                    {ctas.map((cta) => (
                        <Button
                            key={cta.href}
                            color={cta.secondary ? 'neutral' : 'brand'}
                            variant={cta.secondary ? 'outlined' : 'solid'}
                            size="lg"
                            className="h-auto min-h-11 whitespace-normal py-2 text-center"
                            href={cta.href}
                            navigation={cta.navigation}
                        >
                            {cta.label}
                        </Button>
                    ))}
                </div>
            ) : null}
        </section>
    );
}
