'use client';

import dynamic from 'next/dynamic';
import { useHasOpened } from '../hooks/useHasOpened';
import { useGiftBoxParam } from '../useUrlState';

const GiftBoxPanel = dynamic(
    () => import('./GiftBoxPanel').then((module) => module.GiftBoxPanel),
    { loading: () => null },
);

export function GiftBoxModal() {
    const [giftBoxParam, setGiftBoxParam] = useGiftBoxParam();
    const hasOpened = useHasOpened(Boolean(giftBoxParam));
    return hasOpened ? (
        <GiftBoxPanel
            giftBoxParam={giftBoxParam}
            onClose={() => void setGiftBoxParam(null)}
        />
    ) : null;
}
