import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Approved, Empty } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type CSSProperties, useState } from 'react';
import { useClaimDailyReward } from '../../hooks/useClaimDailyReward';
import { useDailyReward } from '../../hooks/useDailyReward';
import {
    GamePresence,
    gameMotionIndex,
    gamePopClassName,
    gameRiseClassName,
    gameSpinClassName,
    gameStampClassName,
} from '../game-motion';
import {
    GameCandyButton,
    gameChipClassName,
    gameToneClassName,
} from '../game-pieces/GamePieces';

const rewards = [5, 10, 15, 20, 25, 50, 50];

const dayTileClassName =
    'relative flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-2';

// The claim button shrinks into its own middle as it leaves.
const claimButtonOrigin: CSSProperties & { '--motion-origin': string } = {
    '--motion-origin': '50% 50%',
};

const rewardChipClassName = cx(
    gameChipClassName,
    'inline-flex items-center gap-0.5 whitespace-nowrap py-0.5 pr-0.5 pl-1.5 text-xs',
);

/**
 * The week of daily rewards: a tile per day, and a claim button under them
 * while today's reward waits. The tiles follow the width of the card, not
 * the screen, so a narrow modal on a wide screen keeps them readable: four
 * a row until the seven fit side by side.
 */
export function DailyRewardOverview() {
    const { data } = useDailyReward();
    const claimDailyReward = useClaimDailyReward();
    // The days claimed while the overview is open stamp their tick in; the
    // days that were already claimed when it opened simply pop in with the
    // rest.
    const claimedDays = data?.streak?.map((entry) => entry.day) ?? [];
    const claimedKey = data ? claimedDays.join(',') : undefined;
    const [seenClaimedKey, setSeenClaimedKey] = useState(claimedKey);
    const [stampedDays, setStampedDays] = useState<number[]>([]);
    if (seenClaimedKey !== claimedKey) {
        setSeenClaimedKey(claimedKey);
        if (seenClaimedKey !== undefined) {
            const seen = seenClaimedKey.split(',').map(Number);
            setStampedDays(claimedDays.filter((day) => !seen.includes(day)));
        }
    }
    const nextDay = data?.canClaim ? data.current.day : undefined;
    // The claim button keeps its reward while it leaves.
    const [lastNextDay, setLastNextDay] = useState(nextDay);
    if (nextDay !== undefined && lastNextDay !== nextDay) {
        setLastNextDay(nextDay);
    }
    if (!data) return null;

    const columns = rewards.map((amount, index) => {
        const day = index + 1;
        const entry = data.streak?.find((s) => s.day === day);
        const isClaimed = Boolean(entry);
        const isNext = data.canClaim && data.current.day === day;
        const dayLabel = day >= 7 ? '7+' : day;
        return {
            day,
            dayLabel,
            amount,
            isClaimed,
            isNext,
        };
    });
    const next = columns.find((col) => col.isNext);
    const shownNext =
        next ?? columns.find((col) => col.day === lastNextDay) ?? undefined;

    return (
        <div
            className="@container/daily-reward flex flex-col gap-4"
            data-daily-reward-overview
        >
            <span className="text-base font-extrabold">Dnevna aktivnost</span>
            <div className="grid grid-cols-4 gap-2 @[32rem]/daily-reward:grid-cols-7">
                {columns.map((col, index) => {
                    const stamped = stampedDays.includes(col.day);
                    return (
                        <div
                            key={col.day}
                            className={cx(
                                dayTileClassName,
                                col.isNext
                                    ? cx(
                                          gameToneClassName,
                                          'border-(--tone) border-b-4 bg-(--tone-surface) text-(--tone-surface-ink)',
                                      )
                                    : col.isClaimed
                                      ? cx(
                                            gameToneClassName,
                                            'border-(--tone) bg-[#fff4c2] text-(--tone-surface-ink) dark:bg-(--tone-surface)',
                                        )
                                      : 'border-tertiary/60 bg-tertiary/15 dark:border-foreground/15 dark:bg-foreground/5',
                            )}
                            data-daily-reward-day={col.day}
                            data-tone={
                                col.isNext
                                    ? 'grass'
                                    : col.isClaimed
                                      ? 'sunflower'
                                      : undefined
                            }
                        >
                            {col.isClaimed ? (
                                <Approved
                                    className={cx(
                                        'size-5 text-green-700 dark:text-[#7bd03a]',
                                        stamped
                                            ? gameStampClassName
                                            : gamePopClassName,
                                    )}
                                    style={
                                        stamped
                                            ? undefined
                                            : gameMotionIndex(index)
                                    }
                                />
                            ) : (
                                <Empty
                                    className={cx(
                                        'size-5 text-muted-foreground',
                                        gamePopClassName,
                                    )}
                                    style={gameMotionIndex(index)}
                                />
                            )}
                            <span className="text-xs font-bold">{`Dan ${col.dayLabel}`}</span>
                            <span
                                className={cx(
                                    rewardChipClassName,
                                    stamped && gameRiseClassName,
                                )}
                                key={stamped ? 'claimed' : 'waiting'}
                            >
                                +{col.amount}{' '}
                                <GameSunflowerIcon
                                    className={cx(
                                        'size-4 shrink-0',
                                        stamped && gameSpinClassName,
                                    )}
                                />
                            </span>
                        </div>
                    );
                })}
            </div>
            {shownNext && (
                <GamePresence
                    appear={false}
                    className="flex flex-col sm:self-end"
                    motion="popCard"
                    style={claimButtonOrigin}
                    visible={Boolean(next)}
                >
                    <GameCandyButton
                        aria-busy={claimDailyReward.isPending || undefined}
                        disabled={claimDailyReward.isPending}
                        endDecorator={
                            <span className={rewardChipClassName}>
                                +{shownNext.amount}{' '}
                                <GameSunflowerIcon className="size-4 shrink-0" />
                            </span>
                        }
                        onClick={() => claimDailyReward.mutate()}
                        tone="grass"
                    >
                        <span>
                            {claimDailyReward.isPending
                                ? 'Preuzimam...'
                                : 'Preuzmi'}
                        </span>
                    </GameCandyButton>
                </GamePresence>
            )}
        </div>
    );
}
