'use client';

import dynamic from 'next/dynamic';
import { useHasOpened } from '../hooks/useHasOpened';
import { useWoodenSignParam } from '../useUrlState';

const WoodenSignPanel = dynamic(
    () => import('./WoodenSignPanel').then((module) => module.WoodenSignPanel),
    { loading: () => null },
);

export function WoodenSignModal() {
    const [woodenSignParam, setWoodenSignParam] = useWoodenSignParam();
    const hasOpened = useHasOpened(Boolean(woodenSignParam));
    return hasOpened ? (
        <WoodenSignPanel
            woodenSignParam={woodenSignParam}
            onClose={() => void setWoodenSignParam(null)}
        />
    ) : null;
}
