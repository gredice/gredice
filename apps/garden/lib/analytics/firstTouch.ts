import {
    allowsAcquisition,
    firstTouch,
    gardenTouch,
} from '@gredice/js/acquisition';

export function gardenAcquisition(
    posthog: Parameters<typeof allowsAcquisition>[0],
) {
    const allowed = allowsAcquisition(posthog, navigator);
    const incoming = gardenTouch(window.location.hash);
    try {
        if (incoming)
            history.replaceState(
                history.state,
                '',
                location.pathname + location.search,
            );
        return firstTouch(window.sessionStorage, incoming, allowed);
    } catch {
        return allowed ? incoming : undefined;
    }
}
