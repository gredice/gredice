import 'server-only';
import { unstable_cache } from 'next/cache';

export function cacheLandingData<Args extends unknown[], Result>(
    key: string,
    load: (...args: Args) => Promise<Result>,
) {
    return unstable_cache(load, ['landing', key], { revalidate: 86_400 });
}
