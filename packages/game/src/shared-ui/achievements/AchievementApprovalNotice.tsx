import {
    type AchievementRecord,
    getAchievementDefinition,
    getAchievementFamilies,
} from '@gredice/js/achievements';
import {
    AchievementAward,
    AchievementLevelLabel,
} from '@gredice/ui/AchievementAwards';
import { IconButton } from '@gredice/ui/IconButton';
import { Close } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useEffect, useRef, useState } from 'react';
import { useCurrentAccount } from '../../hooks/useCurrentAccount';
import {
    gameMotionIndex,
    gamePopClassName,
    gameRiseInClassName,
    gameRiseOutClassName,
    useGamePresence,
} from '../game-motion';

type ApprovalNotice = {
    accountId: string;
    key: string;
    additionalCount: number;
};

/** Establish a baseline on first load/account change; only announce later approvals. */
export function AchievementApprovalNotice({
    achievements,
}: {
    achievements?: readonly AchievementRecord[];
}) {
    const accountId = useCurrentAccount().data?.id;
    const previous = useRef<{ accountId: string; keys: Set<string> } | null>(
        null,
    );
    const [notice, setNotice] = useState<ApprovalNotice | null>(null);
    useEffect(() => {
        if (!accountId || !achievements) {
            previous.current = null;
            setNotice(null);
            return;
        }
        const keys = new Set(
            achievements
                .filter((award) => award.status === 'approved')
                .map((award) => award.key),
        );
        const baseline = previous.current;
        previous.current = { accountId, keys };
        if (
            !baseline ||
            baseline.accountId !== accountId ||
            [...baseline.keys].some((key) => !keys.has(key))
        ) {
            setNotice(null);
            return;
        }
        const added = [...keys]
            .filter((key) => !baseline.keys.has(key))
            .flatMap((key) => {
                const definition = getAchievementDefinition(key);
                return definition ? [definition] : [];
            })
            .sort((a, b) => b.level - a.level || b.sortOrder - a.sortOrder);
        if (added[0])
            setNotice({
                accountId,
                key: added[0].key,
                additionalCount: added.length - 1,
            });
    }, [accountId, achievements]);
    const currentNotice =
        notice &&
        notice.accountId === accountId &&
        getAchievementDefinition(notice.key)
            ? notice
            : null;
    // The notice keeps its level while it leaves.
    const [shownNotice, setShownNotice] = useState(currentNotice);
    if (currentNotice && currentNotice !== shownNotice) {
        setShownNotice(currentNotice);
    }
    const { exiting, present } = useGamePresence(Boolean(currentNotice));
    // Only its own account sees it leave.
    if (!present || !shownNotice || shownNotice.accountId !== accountId)
        return null;
    const definition = getAchievementDefinition(shownNotice.key);
    if (!definition) return null;
    const family = getAchievementFamilies([]).find(
        (item) => item.key === definition.familyKey,
    );
    const major =
        definition.visualGrade === 'mastery' ||
        definition.visualGrade === 'legendary';
    return (
        <div
            aria-hidden={exiting || undefined}
            className={cx(
                'relative mb-4 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 pr-10',
                exiting ? gameRiseOutClassName : gameRiseInClassName,
            )}
            data-achievement-reveal={definition.key}
            inert={exiting || undefined}
        >
            {/* The new level's award pops in; its texts follow. */}
            <AchievementAward
                achievementKey={definition.key}
                className={cx(
                    major ? 'size-28' : 'size-20',
                    'shrink-0',
                    gamePopClassName,
                )}
                style={gameMotionIndex(1)}
                aria-hidden
            />
            <div
                role="status"
                className={cx('min-w-0 space-y-1 text-sm', gameRiseInClassName)}
                style={gameMotionIndex(2)}
            >
                <p className="font-semibold">Nova razina u tvojoj zbirci!</p>
                <p>{definition.title.trim()}</p>
                <AchievementLevelLabel
                    level={definition.level}
                    total={family?.levels.length ?? definition.level}
                />
                {shownNotice.additionalCount > 0 && (
                    <p className="text-xs text-foreground/75">
                        Još novih postignuća: {shownNotice.additionalCount}
                    </p>
                )}
            </div>
            <IconButton
                aria-label="Zatvori obavijest o postignuću"
                className="absolute right-1 top-1"
                size="sm"
                variant="plain"
                onClick={() => setNotice(null)}
            >
                <Close className="size-4" />
            </IconButton>
        </div>
    );
}
