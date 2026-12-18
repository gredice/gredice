import { KnownPages } from '../../../src/KnownPages';

export function isSelectedPath(
    pathname: string,
    href: string,
    strictMatch = false,
) {
    if (strictMatch) {
        return pathname === href;
    }

    if (
        href === KnownPages.SocialPlanner &&
        pathname === KnownPages.SocialPublishing
    )
        return true;

    return pathname === href || pathname.startsWith(`${href}/`);
}

export function includesSelectedPath(pathname: string, hrefs: string[]) {
    return hrefs.some((href) => isSelectedPath(pathname, href));
}
