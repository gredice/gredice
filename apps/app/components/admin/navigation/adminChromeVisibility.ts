export function isAdminChromeHiddenPath(pathname: string) {
    return (
        /^\/admin\/knowledge(?:\/|$)/u.test(pathname) ||
        /^\/admin\/cms\/pages\/[^/]+\/preview\/?$/u.test(pathname)
    );
}
