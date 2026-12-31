import { cx } from '@gredice/ui/utils';
import type { RefObject } from 'react';
import {
    GameCount,
    gameMotionIndex,
    gamePopClassName,
    gameRiseEachClassName,
} from '../../shared-ui/game-motion';
import { GameMedallion } from '../../shared-ui/game-pieces/GamePieces';
import { type NewYearRecapBurst, NewYearRecapSky } from './NewYearRecapSky';
import type {
    NewYearRecapPage,
    NewYearRecapPageId,
} from './newYearRecapContent';
import { newYearRecapIcons } from './newYearRecapIcons';
import { newYearRecapPalette } from './newYearRecapPalette';

const fireworks: Record<
    NewYearRecapPageId,
    [NewYearRecapBurst, NewYearRecapBurst]
> = {
    garden: ['gold', 'mint'],
    care: ['mint', 'coral'],
    harvest: ['coral', 'gold'],
    community: ['gold', 'coral'],
};

/** One topic: a big number in the night sky, and what stands beside it. */
export function NewYearRecapTopicPage({
    headingRef,
    page,
}: {
    headingRef: RefObject<HTMLHeadingElement | null>;
    page: NewYearRecapPage;
}) {
    const { facts, lead } = page;
    const { Icon } = newYearRecapIcons[lead.id];
    // With little below it, the number has the whole sky to fill.
    const roomy = facts.length < 3;
    return (
        <>
            <NewYearRecapSky
                className="min-h-52 items-center justify-center gap-1 px-6 py-5 text-center"
                fireworks={fireworks[page.id]}
            >
                <h2
                    className="text-xl leading-tight font-extrabold outline-none md:text-2xl"
                    ref={headingRef}
                    tabIndex={-1}
                >
                    {page.title}
                </h2>
                <p className="mt-1 flex max-w-full flex-col items-center gap-1">
                    <span className="flex max-w-full items-center justify-center gap-3">
                        <Icon
                            aria-hidden
                            className={cx(
                                'shrink-0 md:size-20',
                                roomy ? 'size-16' : 'size-14',
                                gamePopClassName,
                            )}
                            style={gameMotionIndex(1)}
                        />
                        <GameCount
                            className={cx(
                                'leading-none font-extrabold tabular-nums',
                                lead.value.length > 6
                                    ? 'text-5xl md:text-6xl'
                                    : roomy
                                      ? 'text-7xl md:text-8xl'
                                      : 'text-6xl md:text-8xl',
                            )}
                            rollIn
                            style={{ color: newYearRecapPalette.gold }}
                            value={lead.value}
                        />
                    </span>{' '}
                    <span className="text-lg leading-snug font-extrabold text-balance md:text-xl">
                        {lead.label}
                    </span>
                </p>
                <p
                    className="max-w-52 text-sm leading-snug text-balance md:max-w-72 md:text-base"
                    style={{ color: newYearRecapPalette.softInk }}
                >
                    {lead.note}
                </p>
            </NewYearRecapSky>
            {facts.length > 0 ? (
                <ul
                    className={cx(
                        'grid gap-2 md:grid-cols-2 md:gap-x-5 md:gap-y-3',
                        gameRiseEachClassName,
                    )}
                >
                    {facts.map(({ after, before, id, strong }) => {
                        const { Icon: FactIcon, tone } = newYearRecapIcons[id];
                        return (
                            <li
                                className="flex min-w-0 items-center gap-3"
                                key={id}
                            >
                                <GameMedallion
                                    className="size-10 md:size-11"
                                    tone={tone}
                                >
                                    <FactIcon />
                                </GameMedallion>
                                <span className="min-w-0 flex-1 leading-snug text-pretty">
                                    {before ? `${before} ` : null}
                                    <strong className="font-extrabold">
                                        {strong}
                                    </strong>
                                    {after ? ` ${after}` : null}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </>
    );
}
