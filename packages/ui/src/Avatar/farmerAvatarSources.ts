import { builtInAvatars } from './avatarCatalog';

export { farmerAvatarUrls } from './avatarCatalog';

type AvatarArtwork = (typeof builtInAvatars)[number]['artwork'];

const avatarsByUrl = new Map(
    builtInAvatars.map((avatar) => [avatar.avatarUrl, avatar]),
);

// Next.js imports image metadata; Storybook and component tests import URLs.
function artworkUrl(artwork: AvatarArtwork) {
    return typeof artwork === 'string' ? artwork : artwork.src;
}

/** Look up the built-in avatar selected for a stored profile URL. */
export function getBuiltInAvatarId(source: string) {
    return avatarsByUrl.get(source)?.id;
}

/** Resolve built-in avatars locally while preserving custom image URLs. */
export function resolveAvatarSource(source: string) {
    const avatar = avatarsByUrl.get(source);
    return avatar ? artworkUrl(avatar.artwork) : source;
}

/** Pixel widths of the bundled avatar files. */
export const avatarArtworkWidths = { thumbnail: 128, full: 512 };

/**
 * Image attributes for an avatar. Built-in avatars offer a 128px thumbnail
 * next to the 512px original so small avatars do not download the full file.
 */
export function resolveAvatarImage(source: string) {
    const avatar = avatarsByUrl.get(source);
    if (!avatar) {
        return { src: source, srcSet: undefined };
    }

    const thumbnail = artworkUrl(avatar.thumbnail);
    const full = artworkUrl(avatar.artwork);
    return {
        src: thumbnail,
        srcSet: `${thumbnail} ${avatarArtworkWidths.thumbnail.toString()}w, ${full} ${avatarArtworkWidths.full.toString()}w`,
    };
}
