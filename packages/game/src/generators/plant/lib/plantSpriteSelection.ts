import {
    getPlantSpriteView,
    type PlantSpriteAtlas,
    type PlantSpriteLease,
    type PlantSpriteRequest,
    type PlantSpriteTile,
} from './plantSpriteAtlas';

type View = ReturnType<typeof getPlantSpriteView>;
type Source = { readonly request: PlantSpriteRequest };

/** A batch owns one pin per immutable request, independent of display order. */
export function createPlantSpriteSelection(
    atlas: Pick<PlantSpriteAtlas, 'acquire' | 'peek'>,
    cachedOnly: boolean,
    refresh: () => void,
) {
    const leases = new Map<PlantSpriteRequest, PlantSpriteLease>();
    let view = getPlantSpriteView();
    let visible: readonly Source[] = [];

    function dispose() {
        for (const lease of leases.values()) lease.release();
        leases.clear();
        visible = [];
    }

    function sameView(next: View) {
        return (
            view.azimuth === next.azimuth && view.elevation === next.elevation
        );
    }

    function sync(sources: readonly Source[], next: View) {
        if (!sameView(next)) {
            dispose();
            view = next;
        } else if (sources === visible) {
            return;
        }

        // Release departed crops first so new crops can use their slots.
        // Unavailable slots and cache-only misses can be retried on a pan.
        const incoming = new Set(sources.map(({ request }) => request));
        for (const [request, lease] of leases) {
            if (incoming.has(request) && lease.tile) continue;
            lease.release();
            leases.delete(request);
        }
        for (const request of incoming) {
            if (leases.has(request)) continue;
            leases.set(
                request,
                atlas.acquire({ ...request, ...view }, refresh, cachedOnly),
            );
        }
        visible = sources;
    }

    return {
        // Pure render-time lookup. Never take a lease for an abandoned render.
        preview(sources: readonly Source[]) {
            return sources.map(({ request }) => {
                const lease = leases.get(request);
                return lease ? lease.tile : atlas.peek({ ...request, ...view });
            });
        },
        commit(
            sources: readonly Source[],
            tiles: readonly (PlantSpriteTile | null)[],
            next: View,
        ) {
            sync(sources, next);
            // A worker, a camera turn or an eviction may have changed a slot
            // since render. Resolve any mismatch before the frame is painted.
            if (
                sources.some(
                    ({ request }, i) => leases.get(request)?.tile !== tiles[i],
                )
            )
                refresh();
        },
        rotate(next: View) {
            if (!visible.length || sameView(next)) return;
            sync(visible, next);
            refresh();
        },
        dispose,
    };
}
