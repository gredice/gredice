'use client';

import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { GardenOverview2DBlockImage } from '../../GardenOverview2DBlockImage';
import type {
    AdventReceipt,
    AdventReward,
} from '../../hooks/adventCampaignRequests';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import type { getAdventDecorationProgress } from '../../utils/adventGiftHistory';

function rewardSummary(reward: AdventReward) {
    if (reward.kind === 'sunflowers') return `${reward.amount} suncokreta`;
    if (reward.kind === 'inventory')
        return `${reward.title} × ${reward.amount}`;
    return reward.title;
}

type AdventGiftCollectionProps = {
    receipts: readonly AdventReceipt[];
    progress: ReturnType<typeof getAdventDecorationProgress>;
    simulated?: boolean;
    hasTree?: boolean;
    onShowTree?: () => void;
    onOpenReceipt: (receipt: AdventReceipt) => void;
    onBack: () => void;
};

export function AdventGiftCollection({
    receipts,
    progress,
    simulated = false,
    hasTree,
    onShowTree,
    onOpenReceipt,
    onBack,
}: AdventGiftCollectionProps) {
    return (
        <Stack spacing={4} className="mx-auto w-full max-w-lg p-5 sm:p-8">
            <Typography level="h3">
                {simulated
                    ? 'Ogledni adventski pokloni'
                    : 'Moji adventski pokloni'}
            </Typography>
            <div className="flex items-center gap-4 rounded-2xl bg-muted p-3">
                <GardenOverview2DBlockImage
                    alt=""
                    blockName="PineAdvent"
                    rotationSuffix={1}
                    width={72}
                    height={72}
                    className="size-[4.5rem] shrink-0 object-contain"
                />
                <Stack spacing={1}>
                    <Typography level="h4">Adventsko drvce</Typography>
                    <Typography level="body2">
                        {hasTree === false
                            ? 'U ovom vrtu još nema adventskog drvca.'
                            : 'Ukrasi i lampice prate tvoj najbolji adventski napredak. Zvijezda stiže s 24. poljem.'}
                    </Typography>
                    {hasTree === false && (
                        <Typography level="body2">
                            Tvoj napredak ostaje spremljen. Ukrasi se prikazuju
                            kad postaviš drvce.
                        </Typography>
                    )}
                    <Typography level="body2">
                        {progress.openDays} otvorenih polja za ukrase
                        {progress.showStar ? ' · Zvijezda je otključana' : ''}
                    </Typography>
                    {onShowTree && (
                        <GameCandyButton
                            tone="grass"
                            size="sm"
                            onClick={onShowTree}
                        >
                            Pokaži drvce u vrtu
                        </GameCandyButton>
                    )}
                </Stack>
            </div>
            {receipts.length === 0 ? (
                <Typography level="body2">
                    Otvoreni pokloni pojavit će se ovdje.
                </Typography>
            ) : (
                <ul className="divide-y divide-border">
                    {receipts.map((receipt) => (
                        <li key={receipt.day}>
                            <button
                                type="button"
                                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
                                onClick={() => onOpenReceipt(receipt)}
                            >
                                <span className="shrink-0 font-bold">
                                    {receipt.day}. prosinca
                                </span>
                                <span className="text-sm">
                                    {receipt.rewards.length > 0
                                        ? receipt.rewards
                                              .map(rewardSummary)
                                              .join(', ')
                                        : 'Otvoreno polje'}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <GameCandyButton tone="grass" size="md" onClick={onBack}>
                Natrag na kalendar
            </GameCandyButton>
        </Stack>
    );
}
