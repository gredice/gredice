import { resolveAvatarImage } from './farmerAvatarSources';

export type AvatarImageSize = 'sm' | 'md' | 'lg';

/** CSS pixel widths of the avatar sizes in `Avatar`. */
export const avatarSizePixels = { sm: 24, md: 36, lg: 48 };

export function AvatarImage({
    source,
    alt,
    size,
    sizes,
}: {
    source: string;
    alt: string;
    size: AvatarImageSize;
    /** `sizes` for avatars enlarged with a class, for example `"112px"`. */
    sizes?: string;
}) {
    const { src, srcSet } = resolveAvatarImage(source);
    const pixels = avatarSizePixels[size];

    return (
        // biome-ignore lint/performance/noImgElement: avatar URLs can be user-provided and should not require Next image config
        <img
            src={src}
            srcSet={srcSet}
            sizes={srcSet ? (sizes ?? `${pixels.toString()}px`) : undefined}
            width={pixels}
            height={pixels}
            alt={alt}
            decoding="async"
            className="aspect-square size-full object-cover"
        />
    );
}
