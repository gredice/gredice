import Image from 'next/image';
import Link from 'next/link';
import { useMemo } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useOutletOffers } from '../hooks/useOutletOffers';
import { gameHoverHopClassName } from '../shared-ui/game-motion';
import { GameBadge, GameMedallion } from '../shared-ui/game-pieces/GamePieces';
import { HudListItemPresence } from './components/HudListItemPresence';
import railStyles from './HudRail.module.css';

const outletIconSrc = '/assets/hud/outlet-seedling-price-tag.webp';

export function OutletHud({
    className,
    enabled = true,
}: {
    className?: string;
    enabled?: boolean;
} = {}) {
    const { data: offers, isPending } = useOutletOffers({ enabled });
    const { track } = useGameAnalytics();
    const availableItemsCount = useMemo(
        () =>
            offers?.reduce(
                (total, offer) => total + offer.remainingQuantity,
                0,
            ) ?? 0,
        [offers],
    );

    const visible = enabled && !isPending && Boolean(offers?.length);

    // The Outlet opens its own route, so this medallion is a link rather
    // than a `GameMedallionButton`.
    return (
        <HudListItemPresence className={className} visible={visible}>
            <Link
                aria-label="Outlet sadnica"
                className={railStyles.medallionLink}
                data-outlet-hud-shell="true"
                draggable={false}
                href={{ pathname: '/outlet' }}
                title="Outlet sadnica"
                onClick={() =>
                    track('game_outlet_garden_entry_clicked', {
                        outlet_offer_count: offers?.length ?? 0,
                    })
                }
            >
                <GameMedallion className="md:size-14" size="md" tone="carrot">
                    <Image
                        alt=""
                        aria-hidden="true"
                        className={gameHoverHopClassName}
                        data-outlet-trigger-icon="true"
                        draggable={false}
                        height={44}
                        loading="eager"
                        src={outletIconSrc}
                        unoptimized
                        width={48}
                    />
                </GameMedallion>
                {availableItemsCount > 0 ? (
                    <GameBadge>
                        <span data-outlet-availability-badge>
                            {availableItemsCount > 99
                                ? '99+'
                                : availableItemsCount}
                        </span>
                    </GameBadge>
                ) : null}
            </Link>
        </HudListItemPresence>
    );
}
