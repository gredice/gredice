import {
    GameControllerIcon,
    GameDeliveryIcon,
    GameGardenIcon,
    GameGiftIcon,
    GameLockIcon,
    GameMailboxIcon,
    GameProfileIcon,
    GameReceiptIcon,
    GameSettingsIcon,
    GameSpeakerIcon,
    GameSunflowerIcon,
    GameTrophyIcon,
} from '@gredice/ui/GameIcons';
import type { ReactElement } from 'react';
import {
    gameHoverHopClassName,
    gameHoverSpinClassName,
    gameHoverSwingClassName,
    gameHoverWiggleClassName,
} from '../shared-ui/game-motion';

type OverviewNavItem = {
    nodeId: string;
    icon: ReactElement;
    label: string;
    value: string;
    href?: '/racun/naplata';
};

type OverviewNavGroup = {
    label: string;
    items: OverviewNavItem[];
};

// Each section's artwork plays one detail when its row is hovered or
// focused: the gear turns, the mailbox swings, pieces that receive things
// hop, the rest wiggle.
export const overviewNavGroups: OverviewNavGroup[] = [
    {
        label: 'Profil',
        items: [
            {
                nodeId: 'profile-general',
                icon: (
                    <GameSettingsIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverSpinClassName}`}
                    />
                ),
                label: 'Generalno',
                value: 'generalno',
            },
            {
                nodeId: 'profile-achievements',
                icon: (
                    <GameTrophyIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Postignuća',
                value: 'postignuca',
            },
            {
                nodeId: 'profile-sunflowers',
                icon: (
                    <GameSunflowerIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Suncokreti',
                value: 'suncokreti',
            },
            {
                nodeId: 'profile-delivery',
                icon: (
                    <GameDeliveryIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverHopClassName}`}
                    />
                ),
                label: 'Dostava',
                value: 'dostava',
            },
            {
                nodeId: 'profile-notifications',
                icon: (
                    <GameMailboxIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverSwingClassName}`}
                    />
                ),
                label: 'Obavijesti',
                value: 'obavijesti',
            },
            {
                nodeId: 'profile-referrals',
                icon: (
                    <GameGiftIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverHopClassName}`}
                    />
                ),
                label: 'Preporuke',
                value: 'preporuke',
            },
        ],
    },
    {
        label: 'Račun',
        items: [
            {
                nodeId: 'account-garden',
                icon: (
                    <GameGardenIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverHopClassName}`}
                    />
                ),
                label: 'Vrt',
                value: 'vrt',
            },
            {
                nodeId: 'account-users',
                icon: (
                    <GameProfileIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverHopClassName}`}
                    />
                ),
                label: 'Korisnici',
                value: 'korisnici',
            },
            {
                nodeId: 'account-billing',
                icon: (
                    <GameReceiptIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Računi i plaćanja',
                value: 'racuni',
                href: '/racun/naplata',
            },
        ],
    },
    {
        label: 'Postavke',
        items: [
            {
                nodeId: 'settings-game',
                icon: (
                    <GameControllerIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Igra',
                value: 'igra',
            },
            {
                nodeId: 'profile-security',
                icon: (
                    <GameLockIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Sigurnost',
                value: 'sigurnost',
            },
            {
                nodeId: 'profile-sound',
                icon: (
                    <GameSpeakerIcon
                        aria-hidden
                        className={`size-6 shrink-0 ${gameHoverWiggleClassName}`}
                    />
                ),
                label: 'Zvuk',
                value: 'zvuk',
            },
        ],
    },
];

export const overviewNavItems = overviewNavGroups.flatMap((g) => g.items);
