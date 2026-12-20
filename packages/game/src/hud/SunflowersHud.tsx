import { GameInformationIcon, GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { useSearchParam } from '@gredice/ui/hooks';
import { Navigate, ShoppingCart as ShoppingCartIcon } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { MouseEvent, ReactNode } from 'react';
import { useClaimDailyReward } from '../hooks/useClaimDailyReward';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useDailyReward } from '../hooks/useDailyReward';
import { useShoppingCart } from '../hooks/useShoppingCart';
import { useFlyToLandings } from '../indicators/AnimateFlyTo/flyToLanding';
import { animateSunflowerPointToHud } from '../indicators/SunflowerTransfer/useSunflowerTransferAnimation';
import { KnownPages } from '../knownPages';
import {
    GameBump,
    GameCount,
    gameHoverWiggleClassName,
    gamePopClassName,
    gameRiseInClassName,
} from '../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    gameCandyClassName,
    gameCardClassName,
    gameCardRuleClassName,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { SunflowersList } from '../shared-ui/sunflowers/SunflowersList';
import {
    formatSunflowers,
    formatSunflowersCompact,
} from '../utils/sunflowerPricing';
import styles from './SunflowersHud.module.css';

/** A sunflower chip with an amount, for rewards and rates. */
function SunflowerAmountChip({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cx(
                gameChipClassName,
                'inline-flex shrink-0 items-center gap-1 whitespace-nowrap py-0.5 pr-1 pl-2 text-sm',
                className,
            )}
        >
            {children} <GameSunflowerIcon className="size-5 shrink-0" />
        </span>
    );
}

function DailyRewardInfo({ canOfferClaim }: { canOfferClaim: boolean }) {
    const { data } = useDailyReward();
    const claimDailyReward = useClaimDailyReward();
    if (!data) return null;
    const currentDay = data.current.day >= 7 ? '7+' : data.current.day;
    const rewardAmount = data.current.amount;

    function handleClaim(event: MouseEvent<HTMLButtonElement>) {
        // The reward flies from the pressed button into the balance.
        const rect = event.currentTarget.getBoundingClientRect();
        const from = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
        };
        claimDailyReward.mutate(undefined, {
            onSuccess: () => {
                animateSunflowerPointToHud({ amount: rewardAmount, from });
            },
        });
    }

    return (
        <div className="mx-3 flex flex-col gap-2 rounded-2xl bg-tertiary/20 p-3">
            <span className="text-sm font-extrabold">Dnevna aktivnost</span>
            <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-muted-foreground">{`Danas - dan ${currentDay}`}</span>
                <SunflowerAmountChip>
                    +{data.current.amount}
                </SunflowerAmountChip>
            </div>
            <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-muted-foreground">{`Sutra te čeka`}</span>
                <SunflowerAmountChip>+{data.next.amount}</SunflowerAmountChip>
            </div>
            {canOfferClaim && data.canClaim && (
                <GameCandyButton
                    tone="grass"
                    disabled={claimDailyReward.isPending}
                    onClick={handleClaim}
                >
                    {claimDailyReward.isPending
                        ? 'Preuzimam…'
                        : 'Preuzmi dnevnu nagradu'}
                </GameCandyButton>
            )}
            {claimDailyReward.isError && (
                <p className="text-sm text-destructive" role="alert">
                    Nagradu trenutačno nije moguće preuzeti. Pokušaj ponovno.
                </p>
            )}
            {claimDailyReward.isSuccess && !data.canClaim && (
                <p
                    className={cx('text-sm font-bold', gameRiseInClassName)}
                    role="status"
                >
                    Dnevna nagrada je preuzeta.
                </p>
            )}
        </div>
    );
}

function SunflowerRateTile({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="flex flex-col items-start gap-1.5 rounded-2xl bg-tertiary/20 p-3">
            <span className="text-xs font-semibold text-muted-foreground">
                {label}
            </span>
            <span className="flex items-center gap-1.5 text-sm font-extrabold tabular-nums">
                1 € =<SunflowerAmountChip>{children}</SunflowerAmountChip>
            </span>
        </div>
    );
}

export function SunflowersInfoTooltipContent() {
    return (
        <div className="flex flex-col gap-4 p-4">
            <div className="flex items-start gap-3">
                <GameMedallion tone="sunflower" size="xl">
                    <Image
                        src={sunflowerMascotArtwork}
                        alt=""
                        width={72}
                        height={72}
                        className={styles.medallionArt}
                    />
                </GameMedallion>
                <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-base font-extrabold">
                        Što su suncokreti?
                    </span>
                    <p className="text-sm">
                        Sakupljaj i koristi suncokrete za uređenje i dekoraciju
                        vrta ili kupnju i brigu o svojim biljkama 🌱
                    </p>
                </div>
            </div>
            <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <SunflowerRateTile label="Plaćanje">
                        1.000
                    </SunflowerRateTile>
                    <SunflowerRateTile label="Bonus za kupnju">
                        10
                    </SunflowerRateTile>
                </div>
                <p className="text-xs font-semibold text-muted-foreground">
                    Kod plaćanja suncokretima cijena se računa iz eura i
                    zaokružuje na cijeli broj.
                </p>
            </div>
            <a
                href={KnownPages.GrediceSunflowers}
                target="_blank"
                rel="noopener"
                data-tone="grass"
                className={gameCandyClassName(
                    'inline-flex min-h-9 items-center gap-1.5 self-start px-3 text-sm',
                )}
            >
                Saznaj više
                <Navigate className="size-5" />
            </a>
        </div>
    );
}

function SunflowersCard({
    balance,
    pendingSunflowers,
    readOnly,
    showDailyRewardShortcut,
}: {
    /** The exact balance, shown when the HUD chip had to shorten it. */
    balance?: number;
    pendingSunflowers: number;
    readOnly: boolean;
    showDailyRewardShortcut: boolean;
}) {
    const [, setProfileModalOpen] = useSearchParam('pregled');

    return (
        <div className="flex flex-col gap-3 py-3">
            <div className="flex items-center justify-between gap-3 px-4">
                <span className="text-[0.9375rem] font-extrabold">
                    Suncokreti
                </span>
                {typeof balance === 'number' && (
                    <SunflowerAmountChip className="mr-auto md:hidden">
                        <GameCount
                            data-sunflowers-card-balance
                            value={formatSunflowers(balance)}
                        />
                    </SunflowerAmountChip>
                )}
                <Popper
                    className={cx(
                        gameCardClassName,
                        'w-[min(calc(100vw-2rem),28rem)] overflow-hidden p-0',
                    )}
                    trigger={
                        <GameMedallionButton
                            icon={<GameInformationIcon />}
                            label="Što su suncokreti?"
                            size="xs"
                        />
                    }
                >
                    <SunflowersInfoTooltipContent />
                </Popper>
            </div>
            {!readOnly && (
                <DailyRewardInfo canOfferClaim={showDailyRewardShortcut} />
            )}
            <span
                aria-hidden
                className={cx(gameCardRuleClassName, 'mx-4 h-0.5')}
            />
            <SunflowersList limit={5} pendingSunflowers={pendingSunflowers} />
            <div className="px-3">
                <GameCandyButton
                    tone="sunflower"
                    size="md"
                    fullWidth
                    onClick={() => setProfileModalOpen('suncokreti')}
                >
                    {readOnly
                        ? 'Pregled suncokreta'
                        : 'Pregled i kupnja suncokreta'}
                </GameCandyButton>
            </div>
        </div>
    );
}

function SunflowersAmount({
    compactOnPhones,
    readOnly,
    showDailyRewardShortcut,
}: {
    compactOnPhones: boolean;
    readOnly: boolean;
    showDailyRewardShortcut: boolean;
}) {
    const { data: account, isLoading } = useCurrentAccount();
    const { data: cart } = useShoppingCart();
    const { data: dailyReward } = useDailyReward(showDailyRewardShortcut);
    const dailyRewardAmount =
        showDailyRewardShortcut && dailyReward?.canClaim
            ? dailyReward.current.amount
            : null;
    const sunflowerCount = account?.sunflowers.amount;
    const pendingSunflowers = cart?.totalSunflowers ?? 0;
    const displayedSunflowerCount =
        typeof sunflowerCount === 'number'
            ? sunflowerCount - pendingSunflowers
            : undefined;
    const amount =
        typeof displayedSunflowerCount === 'number'
            ? formatSunflowers(displayedSunflowerCount)
            : null;
    const compactAmount =
        compactOnPhones && typeof displayedSunflowerCount === 'number'
            ? formatSunflowersCompact(displayedSunflowerCount)
            : amount;
    const isShortened = compactAmount !== amount;
    // Sunflowers that fly in (rewards, the payment switch) land on the
    // medallion: it swells once when they arrive.
    const landings = useFlyToLandings('sunflowers');

    return (
        <Popper
            className={cx(
                gameCardClassName,
                'w-[min(calc(100vw-2rem),21rem)] overflow-hidden p-0',
            )}
            side="bottom"
            sideOffset={12}
            trigger={
                <button
                    type="button"
                    aria-busy={isLoading}
                    title="Suncokreti"
                    data-sunflowers-hud-target
                    className={styles.chip}
                >
                    <GameBump detail="bump" trigger={landings}>
                        <GameMedallion
                            tone="sunflower"
                            className={styles.medallion}
                        >
                            <GameSunflowerIcon
                                className={cx(
                                    styles.medallionArt,
                                    gameHoverWiggleClassName,
                                )}
                            />
                        </GameMedallion>
                    </GameBump>
                    <span className="sr-only">Suncokret</span>{' '}
                    <span className={styles.amount}>
                        {isLoading ? (
                            <span
                                aria-label="Učitavanje broja suncokreta"
                                className={cx(
                                    styles.amountSkeleton,
                                    'animate-pulse motion-reduce:animate-none',
                                )}
                                data-sunflowers-hud-amount-skeleton="true"
                                role="status"
                            />
                        ) : amount === null ? (
                            '—'
                        ) : isShortened ? (
                            <>
                                {/* Phones show the short amount; everyone
                                    else, screen readers included, the
                                    exact one. */}
                                <span
                                    aria-hidden
                                    className="md:hidden"
                                    data-sunflowers-hud-compact-amount
                                >
                                    {compactAmount}
                                </span>
                                <span className="max-md:sr-only">
                                    <GameCount value={amount} />
                                </span>
                            </>
                        ) : (
                            <GameCount value={amount} />
                        )}
                    </span>
                    {dailyRewardAmount !== null && (
                        <span
                            className={cx(
                                gameChipClassName,
                                gamePopClassName,
                                'absolute bottom-[-0.625rem] left-1 whitespace-nowrap px-1.5 text-xs leading-4',
                            )}
                        >
                            <span className="sr-only">
                                Dnevna nagrada dostupna{' '}
                            </span>
                            +{dailyRewardAmount}
                        </span>
                    )}
                    {pendingSunflowers > 0 && (
                        <span
                            aria-hidden="true"
                            title={`U košari: ${formatSunflowers(pendingSunflowers)} suncokreta`}
                            data-sunflowers-cart-indicator
                            className={styles.cartIndicator}
                        >
                            <ShoppingCartIcon className="size-3.5 shrink-0" />
                        </span>
                    )}
                </button>
            }
        >
            <SunflowersCard
                balance={isShortened ? displayedSunflowerCount : undefined}
                pendingSunflowers={pendingSunflowers}
                readOnly={readOnly}
                showDailyRewardShortcut={showDailyRewardShortcut}
            />
        </Popper>
    );
}

export function SunflowersHud({
    compactOnPhones = false,
    readOnly = false,
    showDailyRewardShortcut = false,
}: {
    /**
     * Shorten a balance of a million or more on phones ("1,2 M"), where
     * the chip shares the top row with something else. The card it opens
     * then shows the exact balance.
     */
    compactOnPhones?: boolean;
    readOnly?: boolean;
    showDailyRewardShortcut?: boolean;
} = {}) {
    return (
        <div className="static z-[48]">
            <SunflowersAmount
                compactOnPhones={compactOnPhones}
                readOnly={readOnly}
                showDailyRewardShortcut={showDailyRewardShortcut && !readOnly}
            />
        </div>
    );
}
