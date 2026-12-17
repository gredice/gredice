// Call only after publication is confirmed. The direct video_reels upload
// returns a Facebook video ID. A Buffer receipt is a different identifier.
export function facebookReelPermalink(
    link: string | null | undefined,
    videoId: string | null,
) {
    const origin = 'https://www.facebook.com';
    const url = link && URL.parse(link, origin);
    if (
        url &&
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        !url.port &&
        /^(?:(?:www|m|web)\.)?facebook\.com$/.test(url.hostname)
    ) {
        // Graph may return a root-relative path. Keep the public location
        // without forwarding any tracking parameters or access tokens.
        if (/^\/(?:reels?|(?:[\w.-]+\/)?videos)\/\d+\/?$/.test(url.pathname))
            return url.origin + url.pathname;
        const id = url.searchParams.get('v');
        if (/^\/watch\/?$/.test(url.pathname) && id && /^\d+$/.test(id))
            return `${url.origin}/watch/?v=${id}`;
    }
    return videoId && /^\d+$/.test(videoId)
        ? `${origin}/reel/${videoId}/`
        : undefined;
}
