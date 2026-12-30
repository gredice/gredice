'use client';

import { ZoomIn } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { type ReactNode, useRef, useState } from 'react';

const ImageViewer = dynamic(() =>
    import('@gredice/ui/ImageViewer').then((module) => module.ImageViewer),
);

export function ChangelogImage({
    src,
    alt,
    children,
    preview,
}: {
    src: string;
    alt: string;
    children: ReactNode;
    preview: 'original' | 'seasonal' | 'topics';
}) {
    const [open, setOpen] = useState(false);
    const link = useRef<HTMLAnchorElement>(null);

    return (
        <>
            <a
                ref={link}
                href={src}
                aria-haspopup="dialog"
                className={cx(
                    'group relative flex w-full cursor-zoom-in flex-col items-center gap-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
                    preview !== 'topics' &&
                        'overflow-hidden border border-tertiary bg-card',
                )}
                onClick={(event) => {
                    if (
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                    ) {
                        return;
                    }
                    event.preventDefault();
                    setOpen(true);
                }}
            >
                {children}
                <span
                    className={cx(
                        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-card px-3 text-sm font-medium shadow-md group-hover:text-brand',
                        preview === 'topics'
                            ? 'px-4'
                            : 'absolute right-3 bottom-3',
                    )}
                >
                    <ZoomIn aria-hidden className="size-5" />
                    {preview !== 'original' ? (
                        <>
                            Pogledaj prilog
                            <span className="sr-only"> {alt}</span>
                        </>
                    ) : (
                        <span className="sr-only">Povećaj sliku</span>
                    )}
                </span>
            </a>
            {open && (
                <ImageViewer
                    src={src}
                    alt={alt}
                    open
                    showPreview={false}
                    onOpenChange={(next) => {
                        setOpen(next);
                        if (!next) link.current?.focus({ preventScroll: true });
                    }}
                />
            )}
        </>
    );
}
