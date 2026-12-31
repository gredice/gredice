import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { type RefObject, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import {
    gamePopClassName,
    gameRiseInClassName,
} from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { newYearRecapCardSize } from './newYearRecapCardImage';
import type { NewYearRecapContent } from './newYearRecapContent';
import { newYearRecapPalette } from './newYearRecapPalette';
import {
    getNewYearRecapShareMethod,
    saveNewYearRecapImage,
    shareNewYearRecap,
} from './newYearRecapShare';
import {
    type NewYearRecapCardImage,
    newYearRecapFilename,
} from './useNewYearRecapCardImage';

function describeCard({
    facts,
    membership,
    title,
}: NewYearRecapContent['card']) {
    return [
        `Slika za dijeljenje: ${title}`,
        membership,
        ...facts.map(({ label, value }) => `${value} ${label}`),
    ]
        .filter((part) => part !== null)
        .join('. ');
}

/** Thanks, the wish and the picture of the year to share or keep. */
export function NewYearRecapClosingPage({
    content,
    headingRef,
    image,
}: {
    content: NewYearRecapContent;
    headingRef: RefObject<HTMLHeadingElement | null>;
    image: NewYearRecapCardImage;
}) {
    const { track } = useGameAnalytics();
    const [message, setMessage] = useState<string | null>(null);
    const { card, closing, share } = content;
    const file = image.status === 'ready' ? image.file : null;
    const pending = image.status === 'pending';
    const method = getNewYearRecapShareMethod(file, share);

    function save(started: string) {
        if (image.status !== 'ready') return;
        saveNewYearRecapImage(image.url, newYearRecapFilename);
        track('game_new_year_recap_saved');
        setMessage(started);
    }

    async function handleShare() {
        setMessage(null);
        const result = await shareNewYearRecap(file, share);
        if (result === 'cancelled') return;
        if (result !== 'unavailable') {
            track('game_new_year_recap_shared', { method: result });
            return;
        }
        if (file) {
            save('Dijeljenje ovdje nije uspjelo, pa se slika preuzima.');
        } else {
            setMessage('Dijeljenje ovdje nije uspjelo. Pokušaj ponovno.');
        }
    }

    return (
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:grid md:grid-cols-[1.4fr_1fr] md:items-center md:gap-6">
            <div className="relative flex min-h-56 flex-1 justify-center md:h-full md:min-h-0">
                <div className="absolute inset-0 flex items-center justify-center">
                    {image.status === 'ready' ? (
                        <Image
                            alt={describeCard(card)}
                            className={cx(
                                'max-h-full w-auto max-w-full rounded-2xl border-[3px] border-tertiary object-contain',
                                gamePopClassName,
                            )}
                            height={newYearRecapCardSize.height}
                            src={image.url}
                            unoptimized
                            width={newYearRecapCardSize.width}
                        />
                    ) : (
                        <div
                            className="flex aspect-[4/5] h-full max-w-full items-center justify-center rounded-2xl p-6 text-center text-sm font-bold text-balance"
                            role="status"
                            style={{
                                backgroundColor: newYearRecapPalette.sky,
                                color: newYearRecapPalette.softInk,
                            }}
                        >
                            {pending
                                ? 'Pripremamo sliku tvoje godine…'
                                : 'Slika se na ovom uređaju nije mogla izraditi.'}
                        </div>
                    )}
                </div>
            </div>
            <div className="flex min-w-0 flex-col gap-3 text-center md:gap-4 md:text-left">
                <div className="flex flex-col gap-1 md:gap-2">
                    <h2
                        className="text-2xl leading-tight font-extrabold text-balance outline-none"
                        ref={headingRef}
                        tabIndex={-1}
                    >
                        {closing.title}
                    </h2>
                    <p className="text-balance">{closing.wish}</p>
                </div>
                <div className="flex gap-3 md:flex-col">
                    {method || pending ? (
                        <GameCandyButton
                            className="min-w-0 flex-1"
                            disabled={pending}
                            onClick={handleShare}
                            size="lg"
                        >
                            Podijeli
                        </GameCandyButton>
                    ) : null}
                    {image.status === 'failed' ? null : (
                        <GameCandyButton
                            className="min-w-0 flex-1"
                            disabled={pending}
                            onClick={() => save('Slika se preuzima.')}
                            size="lg"
                            tone={method || pending ? 'cream' : 'grass'}
                        >
                            Spremi sliku
                        </GameCandyButton>
                    )}
                </div>
                {/* Always there, so screen readers hear the first message too;
                    without one it takes no space. */}
                <p
                    className={cx(
                        'text-sm font-bold empty:absolute',
                        message && gameRiseInClassName,
                    )}
                    role="status"
                >
                    {message}
                </p>
            </div>
        </div>
    );
}
