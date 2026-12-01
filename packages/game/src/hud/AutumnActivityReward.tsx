import type { AutumnActivityState } from '@gredice/client';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useState } from 'react';
import {
    GameCandyButton,
    gameSocketClassName,
} from '../shared-ui/game-pieces/GamePieces';

export function AutumnActivityReward({
    reward,
    title,
    claimed,
}: {
    reward: NonNullable<AutumnActivityState['campaign']>['rewards']['welcome'];
    title: string;
    claimed: boolean;
}) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const line = reward.snapshot.lines[0];
    if (!line) return null;
    const label =
        reward.snapshot.name.hr ??
        Object.values(reward.snapshot.name)[0] ??
        line.modelName;
    return (
        <section
            aria-label={title}
            className="flex items-center gap-3 rounded-2xl border-2 border-tertiary/50 bg-tertiary/10 p-3"
        >
            {failedUrl !== reward.review.previewUrl ? (
                <span className={cx(gameSocketClassName, 'size-18 shrink-0')}>
                    <Image
                        src={reward.review.previewUrl}
                        unoptimized
                        alt={`Prikaz: ${label}`}
                        width={64}
                        height={64}
                        className="size-16 object-contain"
                        onError={() => setFailedUrl(reward.review.previewUrl)}
                    />
                </span>
            ) : null}
            <div>
                <h3 className="font-extrabold">{title}</h3>
                <p className="font-bold">
                    {label} × {line.quantity}
                </p>
                <p className="text-sm font-semibold text-muted-foreground">
                    {claimed
                        ? 'Spremljeno u tvoje pakete.'
                        : 'Bez naplate suncokreta.'}
                </p>
                {failedUrl === reward.review.previewUrl && (
                    <div className="space-y-1.5 text-sm">
                        <p>Prikaz ukrasa nije učitan.</p>
                        <GameCandyButton
                            size="sm"
                            tone="cream"
                            onClick={() => setFailedUrl(null)}
                        >
                            Ponovno učitaj prikaz
                        </GameCandyButton>
                    </div>
                )}
            </div>
        </section>
    );
}
