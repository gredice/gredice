import { getGardenBaseUrl } from '@gredice/js/urls';
import { Button } from '@gredice/ui/Button';
import { ArrowRight } from '@gredice/ui/icons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';
import { HighlightChip } from './HighlightChip';

/**
 * Landing-style hero of a public content page: a chip, the page title and
 * the main actions, with the page's own visual beside them from `lg`.
 * `PhotoHero` fills that side with a field photo.
 */
export function PageHero({
    chip,
    chipIcon,
    id,
    title,
    description,
    primaryAction = { href: getGardenBaseUrl(), label: 'Složi svoju gredicu' },
    secondaryAction,
    children,
}: {
    chip: string;
    chipIcon: ReactNode;
    id?: string;
    /** Content of the page `h1`. */
    title: ReactNode;
    /** The lead paragraph; inline links here come before the actions. */
    description: ReactNode;
    primaryAction?: { href: string; label: string };
    secondaryAction: { href: string; label: string };
    /** The visual beside the copy: a photo frame or the page's main tool. */
    children: ReactNode;
}) {
    return (
        <div className="grid items-center gap-8 pt-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:pt-6">
            <div className="flex flex-col gap-6">
                <HighlightChip icon={chipIcon}>{chip}</HighlightChip>
                <Typography
                    id={id}
                    level="h1"
                    className="text-4xl leading-tight sm:text-5xl xl:text-6xl"
                >
                    {title}
                </Typography>
                <Typography
                    level="body1"
                    secondary
                    className="max-w-xl text-pretty text-lg leading-relaxed"
                >
                    {description}
                </Typography>
                <div className="flex flex-wrap gap-3">
                    <NavigatingButton
                        href={primaryAction.href}
                        size="lg"
                        color="brand"
                        endDecorator={
                            <ArrowRight aria-hidden className="size-4" />
                        }
                    >
                        {primaryAction.label}
                    </NavigatingButton>
                    <Button
                        href={secondaryAction.href}
                        prefetch={false}
                        size="lg"
                        color="neutral"
                        variant="outlined"
                        className="bg-background text-primary"
                    >
                        {secondaryAction.label}
                    </Button>
                </div>
            </div>
            {children}
        </div>
    );
}
