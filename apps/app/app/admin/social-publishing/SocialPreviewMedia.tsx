import { validateHostedImageUrl } from '@gredice/js/urls';
import type { SocialPostType } from '@gredice/storage';
import { IconButton } from '@gredice/ui/IconButton';
import { Camera, Layers, Left, Link, Navigate, Play } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useState } from 'react';
import { isVideo } from './composerModel';
import type { SocialFrame } from './socialFrame';

const arrowStyle =
    'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/55 text-white hover:bg-black/80 focus-visible:ring-white';

export function canPreviewMedia(url: string): boolean {
    const parsed = URL.parse(url);
    return (
        !!parsed &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port &&
        !validateHostedImageUrl(url)
    );
}

export function SocialPreviewMedia({
    urls,
    postType,
    className,
    frame,
}: {
    urls: string[];
    postType: SocialPostType;
    className: string;
    frame?: SocialFrame;
}) {
    const [page, setPage] = useState(0);
    const [failedUrl, setFailedUrl] = useState('');
    const count = urls.length;
    const index = Math.max(0, Math.min(page, count - 1));
    const src = urls[index] ?? '';
    const canPreview = !!src && failedUrl !== src && canPreviewMedia(src);
    const host = src && !canPreview ? URL.parse(src)?.hostname : undefined;
    const story = postType === 'story';
    const crop = frame
        ? { objectPosition: `${frame.x}% ${frame.y}%` }
        : undefined;
    const video = src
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
                story && 'bg-black',
                className,
            )}
            style={
                frame && !story
                    ? { aspectRatio: frame.ratio.replace(':', ' / ') }
                    : undefined
            }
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
                    className={cx(
                        'absolute inset-0 size-full',
                        frame ? 'object-cover' : 'object-contain',
                    )}
                    style={crop}
                />
            ) : canPreview ? (
                <Image
                    src={src}
                    key={src}
                    alt={`Slika ${index + 1}`}
                    fill
                    unoptimized
                    onError={() => setFailedUrl(src)}
                    className={
                        story && !frame ? 'object-contain' : 'object-cover'
                    }
                    style={crop}
                />
            ) : (
                <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-emerald-800 via-teal-950 to-slate-950">
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,#adc77666,transparent_60%)]" />
                    <div
                        className={cx(
                            'relative flex w-3/5 flex-col items-center gap-2 text-center text-xs',
                            story && 'mt-[32%] self-start',
                        )}
                    >
                        <span className="grid size-12 place-items-center rounded-2xl border border-white/25 bg-white/10">
                            <Icon className="size-6" aria-hidden />
                        </span>
                        {src ? (
                            <>
                                <span>Pregled nije dostupan</span>
                                {host && (
                                    <span className="max-w-full truncate text-white/75">
                                        {host}
                                    </span>
                                )}
                            </>
                        ) : (
                            <span>
                                {story
                                    ? 'Fotografija ili video'
                                    : video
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
