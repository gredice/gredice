import { clientAuthenticated } from '@gredice/client';
import { getAchievementDefinition } from '@gredice/js/achievements';
import { AchievementAward } from '@gredice/ui/AchievementAwards';
import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import {
    GameBasketIcon,
    GameBirthdayIcon,
    GameBlocksIcon,
    GameCalendarIcon,
    GameCommunityIcon,
    GameGiftIcon,
    GameHistoryIcon,
    GameReceiptIcon,
    GameRefundIcon,
    GameSunflowerIcon,
    GameTasksIcon,
} from '@gredice/ui/GameIcons';
import { List } from '@gredice/ui/List';
import { ListItem } from '@gredice/ui/ListItem';
import { SunflowerPackageVisual } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import { useInfiniteQuery } from '@tanstack/react-query';
import Image from 'next/image';
import type { ReactNode } from 'react';
import {
    currentAccountKeys,
    useCurrentAccount,
} from '../../hooks/useCurrentAccount';
import { formatSunflowers } from '../../utils/sunflowerPricing';
import { gameChipClassName } from '../game-pieces/GamePieces';
import { NoSunflowersPlaceholder } from './NoSunflowersPlaceholder';
import {
    gardenBlockReasonLabels,
    getGardenBlockReasonKind,
    getSunflowerHistoryReasonGroup,
} from './sunflowerReasonKind';

const recycleBadgeSrc = 'https://vrt.gredice.com/assets/textures/recycle.png';

function sunflowerRefundToLabel(reason: string) {
    switch (reason.split(':')[1]) {
        case 'operation':
            return 'Povrat sredstava za radnju';
        case 'raisedBedField':
        case 'selectedRaisedBedPlanting':
            return 'Povrat za otkazano sijanje';
        case 'not-sprouted':
            return 'Povrat za neproklijalu biljku';
        default:
            return 'Povrat sredstava';
    }
}

function sunflowerReasonToDescription(reason: string) {
    if (reason === 'registration') {
        return {
            icon: (
                <AchievementAward
                    achievementKey="registration"
                    className="size-10"
                    aria-hidden
                />
            ),
            label: 'Nagrada za registraciju',
        };
    }

    if (reason.startsWith('achievement')) {
        const key = reason.split(':')[1];
        const definition = key ? getAchievementDefinition(key) : undefined;
        return {
            icon: (
                <AchievementAward
                    achievementKey={key ?? 'unknown'}
                    className="size-10"
                    aria-hidden
                />
            ),
            label: definition
                ? `Postignuće: ${definition.title}`
                : 'Nagrada za postignuće',
        };
    }

    if (reason.startsWith('block')) {
        return {
            icon: (
                <BlockImage
                    blockName={reason.split(':')[1]}
                    className="size-10"
                    width={40}
                    height={40}
                />
            ),
            label: 'Postavljanje bloka',
        };
    }
    if (reason.startsWith('recycle')) {
        return {
            icon: (
                <div className="relative size-10">
                    <BlockImage
                        blockName={reason.split(':')[1]}
                        className="absolute inset-0 size-10"
                        width={40}
                        height={40}
                    />
                    <Image
                        src={recycleBadgeSrc}
                        alt="Recikliranje"
                        width={20}
                        height={20}
                        className="absolute top-0 right-0 size-5 opacity-50"
                    />
                </div>
            ),
            label: 'Recikliranje bloka',
        };
    }
    // `gardenBlock:<gardenId>:<kind>:<id>`: the second segment is a garden
    // id, not a block name, so these use the generic block icon.
    const gardenBlockKind = getGardenBlockReasonKind(reason);
    if (gardenBlockKind === 'recycle') {
        return {
            icon: (
                <div className="relative size-10 shrink-0">
                    <GameBlocksIcon
                        className="absolute inset-0 size-10"
                        aria-hidden
                    />
                    <Image
                        src={recycleBadgeSrc}
                        alt=""
                        width={20}
                        height={20}
                        className="absolute top-0 right-0 size-5 opacity-50"
                    />
                </div>
            ),
            label: gardenBlockReasonLabels.recycle,
        };
    }
    if (gardenBlockKind) {
        return {
            icon: <GameBlocksIcon className="size-10 shrink-0" aria-hidden />,
            label: gardenBlockReasonLabels[gardenBlockKind],
        };
    }
    if (reason === 'gift') {
        return {
            icon: <GameGiftIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Poklon',
        };
    }
    if (reason.startsWith('advent:')) {
        return {
            icon: <GameGiftIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Adventska nagrada',
        };
    }
    if (reason.startsWith('daily')) {
        return {
            icon: <GameCalendarIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Dnevna aktivnost',
        };
    }
    if (reason.startsWith('tutorial')) {
        return {
            icon: <GameTasksIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Zadaci za novi vrt',
        };
    }
    if (reason === 'sunflowerDrop') {
        return {
            icon: (
                <GameSunflowerIcon className="size-10 shrink-0" aria-hidden />
            ),
            label: 'Suncokret iz vrta',
        };
    }
    if (reason === 'payment') {
        return {
            icon: <GameReceiptIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Plaćanje',
        };
    }
    if (reason.startsWith('sunflowerPackage:')) {
        return {
            icon: (
                <SunflowerPackageVisual
                    packageCode={reason.split(':')[1]}
                    className="size-10 shrink-0"
                    aria-hidden
                />
            ),
            label: 'Kupnja paketa suncokreta',
        };
    }
    if (
        reason.startsWith('shoppingCart:') ||
        reason.startsWith('shoppingCartItem:')
    ) {
        return {
            icon: <GameBasketIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Kupnja',
        };
    }
    if (reason === 'refund' || reason.startsWith('refund:')) {
        return {
            icon: <GameRefundIcon className="size-10 shrink-0" aria-hidden />,
            label: sunflowerRefundToLabel(reason),
        };
    }

    if (reason.startsWith('referral')) {
        return {
            icon: (
                <GameCommunityIcon className="size-10 shrink-0" aria-hidden />
            ),
            label: 'Referral nagrada',
        };
    }

    if (reason.startsWith('birthday')) {
        return {
            icon: <GameBirthdayIcon className="size-10 shrink-0" aria-hidden />,
            label: 'Rođendanski poklon',
        };
    }

    console.warn('Unknown sunflower reason:', reason);
    return {
        icon: <GameHistoryIcon className="size-10 shrink-0" aria-hidden />,
        label: 'Nepoznato',
    };
}

/**
 * A sunflower chip with a signed history amount: green for sunflowers
 * earned, red for sunflowers spent or reserved. The number sits in its own
 * element so it reads on its own next to the artwork.
 */
function SunflowerHistoryAmount({ amount }: { amount: number }) {
    return (
        <span
            className={cx(
                gameChipClassName,
                'inline-flex shrink-0 items-center gap-1 whitespace-nowrap py-0.5 pr-1 pl-2 text-sm',
            )}
        >
            <span className={amount > 0 ? 'text-green-800' : 'text-red-700'}>
                {amount > 0
                    ? `+${formatSunflowers(amount)}`
                    : formatSunflowers(amount)}
            </span>
            <GameSunflowerIcon aria-hidden className="size-5 shrink-0" />
        </span>
    );
}

function SunflowerHistoryRow({
    amount,
    count,
    date,
    icon,
    label,
}: {
    amount: number;
    count?: number;
    date: string;
    icon: ReactNode;
    label: string;
}) {
    return (
        <ListItem
            className="rounded-2xl py-1.5 hover:bg-transparent"
            label={
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                        {icon}
                        <div className="flex min-w-0 flex-col">
                            <div className="flex min-w-0 items-center gap-2">
                                <span className="min-w-0 text-sm font-bold">
                                    {label}
                                </span>
                                {count && count > 1 ? (
                                    <span className="shrink-0 text-xs font-extrabold text-muted-foreground">
                                        {`x${count}`}
                                    </span>
                                ) : null}
                            </div>
                            <span className="text-xs font-semibold text-muted-foreground">
                                {date}
                            </span>
                        </div>
                    </div>
                    <SunflowerHistoryAmount amount={amount} />
                </div>
            }
        />
    );
}

export function SunflowersList({
    limit,
    pendingSunflowers = 0,
}: {
    limit?: number;
    pendingSunflowers?: number;
}) {
    const { data: account } = useCurrentAccount();
    const nextCursor = account?.sunflowers.nextCursor ?? null;
    const historyQuery = useInfiniteQuery({
        queryKey: [
            ...currentAccountKeys,
            'sunflowers-history',
            account?.id,
            nextCursor,
        ],
        queryFn: async ({ pageParam }) => {
            const response =
                await clientAuthenticated().api.accounts.current.sunflowers.$get(
                    { query: { cursor: pageParam ?? undefined } },
                );
            if (!response.ok)
                throw new Error('Failed to load sunflower history');
            return response.json();
        },
        initialPageParam: nextCursor,
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        enabled: false,
    });
    const more = historyQuery.data?.pages;
    const history = [
        ...(account?.sunflowers.history ?? []),
        ...(more?.flatMap((page) => page.items) ?? []),
    ];
    const canLoadMore =
        typeof limit === 'undefined' &&
        (more ? historyQuery.hasNextPage : Boolean(nextCursor));
    const hasPendingSunflowers = pendingSunflowers > 0;

    if (!history.length && !hasPendingSunflowers) {
        return (
            <div className="px-3 py-4">
                <NoSunflowersPlaceholder />
            </div>
        );
    }

    // Group similar items on a daily basis
    const historyGrouped = history.reduce((acc, event) => {
        const eventDate = new Date(event.createdAt).toLocaleDateString('hr-HR');
        const eventReasonGroup = getSunflowerHistoryReasonGroup(event.reason);
        const key = `${eventDate}-${eventReasonGroup}-${event.amount}`;

        if (!acc.has(key)) {
            acc.set(key, {
                ...event,
                totalAmount: event.amount,
                count: 1,
            });
        } else {
            const existingEvent = acc.get(key);
            if (!existingEvent) {
                return acc;
            }
            existingEvent.totalAmount += event.amount;
            existingEvent.count += 1;
        }

        return acc;
    }, new Map<
        string,
        (typeof history)[0] & { count: number; totalAmount: number }
    >());
    const historyGroupedArray = Array.from(historyGrouped.values());
    const actualLimit =
        typeof limit === 'number' && hasPendingSunflowers
            ? Math.max(limit - 1, 0)
            : (limit ?? historyGroupedArray.length);

    return (
        <List className="gap-0.5 px-1.5">
            {hasPendingSunflowers && (
                <SunflowerHistoryRow
                    amount={-pendingSunflowers}
                    date="Privremeno rezervirano"
                    icon={
                        <GameBasketIcon
                            className="size-10 shrink-0"
                            aria-hidden
                        />
                    }
                    label="U košari"
                />
            )}
            {historyGroupedArray.slice(0, actualLimit).map((event) => {
                const description = sunflowerReasonToDescription(
                    typeof event.reason === 'string' ? event.reason : '',
                );
                return (
                    <SunflowerHistoryRow
                        key={event.id}
                        amount={event.totalAmount}
                        count={event.count}
                        date={new Date(event.createdAt).toLocaleDateString(
                            'hr-HR',
                            {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            },
                        )}
                        icon={description.icon}
                        label={description.label}
                    />
                );
            })}
            {canLoadMore && (
                <div className="p-2">
                    <Button
                        disabled={historyQuery.isFetching}
                        onClick={() => void historyQuery.fetchNextPage()}
                    >
                        {historyQuery.isError
                            ? 'Pokušaj ponovno'
                            : 'Učitaj više'}
                    </Button>
                </div>
            )}
        </List>
    );
}
