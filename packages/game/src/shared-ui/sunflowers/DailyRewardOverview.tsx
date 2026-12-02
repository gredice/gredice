import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Approved, Empty } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useClaimDailyReward } from '../../hooks/useClaimDailyReward';
import { useDailyReward } from '../../hooks/useDailyReward';
import {
    GameCandyButton,
    gameChipClassName,
    gameToneClassName,
} from '../game-pieces/GamePieces';

const rewards = [5, 10, 15, 20, 25, 50, 50];

const dayTileClassName =
    'relative flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-2';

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

    return (
        <div
            className="@container/daily-reward flex flex-col gap-4"
            data-daily-reward-overview
        >
            <span className="text-base font-extrabold">Dnevna aktivnost</span>
            <div className="grid grid-cols-4 gap-2 @[32rem]/daily-reward:grid-cols-7">
                {columns.map((col) => (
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
                            <Approved className="size-5 text-green-700 dark:text-[#7bd03a]" />
                        ) : (
                            <Empty className="size-5 text-muted-foreground" />
                        )}
                        <span className="text-xs font-bold">{`Dan ${col.dayLabel}`}</span>
                        <span className={rewardChipClassName}>
                            +{col.amount}{' '}
                            <GameSunflowerIcon className="size-4 shrink-0" />
                        </span>
                    </div>
                ))}
            </div>
            {next && (
                <GameCandyButton
                    aria-busy={claimDailyReward.isPending || undefined}
                    className="sm:self-end"
                    disabled={claimDailyReward.isPending}
                    endDecorator={
                        <span className={rewardChipClassName}>
                            +{next.amount}{' '}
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
            )}
        </div>
    );
}
