import { validateHostedImageUrl } from '@gredice/js/urls';
import type { SocialPostType } from '@gredice/storage';
import { IconButton } from '@gredice/ui/IconButton';
import { Camera, Layers, Left, Link, Navigate, Play } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useState } from 'react';
import { isVideo } from './composerModel';

const arrowStyle =
    'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/55 text-white hover:bg-black/80 focus-visible:ring-white';

export function SocialPreviewMedia({
    urls,
    postType,
    className,
}: {
    urls: string[];
    postType: SocialPostType;
    className: string;
}) {
    const [page, setPage] = useState(0);
    const [failedUrl, setFailedUrl] = useState('');
    const count = urls.length;
    const index = Math.max(0, Math.min(page, count - 1));
    const src = urls[index];
    const url = src && URL.parse(src);
    const canPreview =
        url &&
        !url.username &&
        !url.password &&
        !url.port &&
        !validateHostedImageUrl(src) &&
        failedUrl !== src;
    const video = url
        ? isVideo(src)
        : postType === 'video' || postType === 'reel';
    const Icon = src
        ? Link
        : video
          ? Play
          : postType === 'carousel'
            ? Layers
            : Camera;

    return (
        <div
            className={cx(
                'relative isolate grid min-w-0 place-items-center overflow-hidden bg-zinc-950 text-white',
                className,
            )}
        >
            {canPreview && video ? (
                <video
                    src={src}
                    key={src}
                    aria-label={`Video ${index + 1}`}
                    controls
                    playsInline
                    muted
                    preload="metadata"
                    onError={() => setFailedUrl(src)}
                    className="absolute inset-0 size-full object-contain"
                />
            ) : canPreview ? (
                <Image
                    src={src}
                    key={src}
                    alt={`Slika ${index + 1}`}
                    fill
                    unoptimized
                    onError={() => setFailedUrl(src)}
                    className="object-cover"
                />
            ) : (
                <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-emerald-800 via-teal-950 to-slate-950">
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,#adc77666,transparent_60%)]" />
                    <div className="relative flex w-3/5 flex-col items-center gap-2 text-center text-xs">
                        <span className="grid size-12 place-items-center rounded-2xl border border-white/25 bg-white/10">
                            <Icon className="size-6" aria-hidden />
                        </span>
                        {src ? (
                            <>
                                <span>Pregled nije dostupan</span>
                                {url && (
                                    <span className="max-w-full truncate text-white/75">
                                        {url.hostname}
                                    </span>
                                )}
                            </>
                        ) : (
                            <span>
                                {video
                                    ? 'Video'
                                    : postType === 'carousel'
                                      ? 'Galerija'
                                      : 'Fotografija'}
                            </span>
                        )}
                    </div>
                </div>
            )}
            {count > 1 && (
                <>
                    <span
                        aria-live="polite"
                        className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs tabular-nums"
                    >
                        {index + 1} / {count}
                    </span>
                    <IconButton
                        type="button"
                        title="Prethodni medij"
                        className={cx(arrowStyle, 'left-2')}
                        size="sm"
                        onClick={() => setPage((index + count - 1) % count)}
                    >
                        <Left className="size-4" aria-hidden />
                    </IconButton>
                    <IconButton
                        type="button"
                        title="Sljedeći medij"
                        className={cx(arrowStyle, 'right-2')}
                        size="sm"
                        onClick={() => setPage((index + 1) % count)}
                    >
                        <Navigate className="size-4" aria-hidden />
                    </IconButton>
                </>
            )}
        </div>
    );
}
