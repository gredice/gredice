import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Approved, Empty } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useClaimDailyReward } from '../../hooks/useClaimDailyReward';
import { useDailyReward } from '../../hooks/useDailyReward';
import {
    gameCandyClassName,
    gameChipClassName,
    gameToneClassName,
} from '../game-pieces/GamePieces';

const rewards = [5, 10, 15, 20, 25, 50, 50];

const dayTileClassName =
    'relative flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-2';

export function DailyRewardOverview() {
    const { data } = useDailyReward();
    const claimDailyReward = useClaimDailyReward();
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
            claimedAt: entry?.claimedAt,
            expiresAt: isNext ? data.expiresAt : undefined,
        };
    });

    return (
        <div className="flex flex-col gap-4">
            <span className="text-base font-extrabold">Dnevna aktivnost</span>
            <div className="grid grid-cols-4 gap-2 md:grid-cols-7">
                {columns.map((col) => {
                    const content = (
                        <>
                            {col.isClaimed ? (
                                <Approved className="size-5 text-green-700 dark:text-[#7bd03a]" />
                            ) : (
                                <Empty className="size-5 text-muted-foreground" />
                            )}
                            <span className="text-xs font-bold">{`Dan ${col.dayLabel}`}</span>
                            <span
                                className={cx(
                                    gameChipClassName,
                                    'inline-flex items-center gap-0.5 whitespace-nowrap py-0.5 pr-0.5 pl-1.5 text-xs',
                                )}
                            >
                                +{col.amount}{' '}
                                <GameSunflowerIcon className="size-4 shrink-0" />
                            </span>
                            {col.isNext && (
                                <span
                                    data-tone="grass"
                                    className={gameCandyClassName(
                                        'mt-1 inline-flex min-h-7 items-center px-2 text-xs',
                                    )}
                                >
                                    {claimDailyReward.isPending
                                        ? 'Preuzimam...'
                                        : 'Preuzmi'}
                                </span>
                            )}
                        </>
                    );

                    if (col.isNext) {
                        return (
                            <button
                                key={col.day}
                                type="button"
                                className={cx(
                                    gameToneClassName,
                                    dayTileClassName,
                                    'border-(--tone) border-b-4 bg-(--tone-surface) text-(--tone-surface-ink)',
                                    'cursor-pointer focus-visible:outline-3 focus-visible:outline-primary focus-visible:outline-offset-2',
                                    'disabled:cursor-default disabled:opacity-70',
                                )}
                                data-tone="grass"
                                onClick={() => claimDailyReward.mutate()}
                                disabled={claimDailyReward.isPending}
                            >
                                {content}
                            </button>
                        );
                    }

                    return (
                        <div
                            key={col.day}
                            className={cx(
                                dayTileClassName,
                                col.isClaimed
                                    ? cx(
                                          gameToneClassName,
                                          'border-(--tone) bg-[#fff4c2] text-(--tone-surface-ink) dark:bg-(--tone-surface)',
                                      )
                                    : 'border-tertiary/60 bg-tertiary/15 dark:border-foreground/15 dark:bg-foreground/5',
                            )}
                            data-tone={col.isClaimed ? 'sunflower' : undefined}
                        >
                            {content}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
