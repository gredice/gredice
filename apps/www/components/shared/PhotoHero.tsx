import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import type { ComponentProps, ReactNode } from 'react';
import { Card, CardContent } from './Card';
import { PageHero } from './PageHero';

/**
 * `PageHero` with a framed field photo beside the copy and one compact note
 * over the photo.
 */
export function PhotoHero({
    photo,
    note,
    ...hero
}: Omit<ComponentProps<typeof PageHero>, 'children'> & {
    photo: { src: string; alt: string };
    /** Decorative `visual` in a small tile beside two short lines. */
    note: { visual: ReactNode; title: string; description: string };
}) {
    return (
        <PageHero {...hero}>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-tertiary/70 bg-muted shadow-2xl shadow-foreground/10 md:rounded-[2rem]">
                <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    preload
                    sizes="(min-width: 1280px) 700px, (min-width: 1024px) 55vw, 100vw"
                    className="object-cover"
                />
                {/* One compact card in a bottom corner keeps the photo visible. */}
                <div className="absolute right-3 bottom-3 left-3 md:right-auto md:bottom-6 md:left-6">
                    <Card className="w-full rounded-2xl border-tertiary/70 bg-card/90 shadow-lg backdrop-blur-md md:w-fit md:max-w-sm">
                        <CardContent noHeader className="p-3">
                            <div className="flex items-center gap-3">
                                <span
                                    aria-hidden
                                    className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted dark:bg-accent"
                                >
                                    {note.visual}
                                </span>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <Typography level="body1" semiBold>
                                        {note.title}
                                    </Typography>
                                    <Typography
                                        level="body2"
                                        className="text-pretty"
                                    >
                                        {note.description}
                                    </Typography>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </PageHero>
    );
}
