'use client';

import { Button } from '@gredice/ui/Button';
import {
    GameMoonIcon,
    GameSunflowerIcon,
    GameSunIcon,
} from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import {
    SunflowerText,
    sunflowerMascotArtwork,
} from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useClaimDailyReward } from '../hooks/useClaimDailyReward';
import { useDailyReward } from '../hooks/useDailyReward';
import { useGameAudio } from '../hooks/useGameAudio';
import {
    AnimateFlyToItem,
    useAnimateFlyToSunflowersHud,
} from '../indicators/AnimateFlyTo';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameMedallion,
    gameCandyClassName,
    gameChipClassName,
    gameTagClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';

const messageTypes = {
    welcome: {
        text: [
            'Sad ima svoj vrt, mjesto gdje ćeš uzgajati svoje biljke i uživati u predivnoj prirodi.',
            'Tvoj vrt je trenutno prazan 🥺 ali ne brini, možeš ga popuniti raskošnim gredicama, raznim alatima i ukrasima.',
            'Alate, tegle i ukrase možeš kupiti suncokretima, a gredice i povrće u našem dučanu. Sve dostupno preko trake na dnu ekrana.',
            'Kreni u avanturu i stvori svoj vlastiti vrt iz snova!',
        ],
    },
    newDayMorning: {
        text: [
            'Novi dan je stigao, vrijeme je za zalijevanje biljaka i brigu o vrtu.',
            'Pogledaj svoje biljke i provjeri trebaju li zalijevanje ili neku drugu vrstu njege.',
            'Sretno! 🌻',
        ],
    },
    newDayAfternoon: {
        text: [
            'Sad je pravo vrijeme za obilazak vrta i brigu o svojim biljkama.',
            'Uživaj u predivnom danu! 🌞',
        ],
    },
    newDayEvening: {
        text: [
            'Danas je bio dug i naporan dan, ali još stigneš obići svoj vrt i provjeriti svoje biljke.',
        ],
    },
};

export function WelcomeMessage({ onClosed }: { onClosed?: () => void }) {
    const dailyRewardQuery = useDailyReward();
    const claimDailyReward = useClaimDailyReward();
    const dailyReward = dailyRewardQuery.data;
    const shouldShow = Boolean(dailyReward?.canClaim);
    const [open, setOpen] = useState(shouldShow);
    const [isClosing, setIsClosing] = useState(false);
    const previousShouldShow = useRef(shouldShow);
    const openingCompleteNotifiedRef = useRef(false);
    const closeTimeoutRef = useRef<number | null>(null);
    useEffect(() => {
        if (shouldShow && !previousShouldShow.current) {
            setOpen(true);
        }

        if (!shouldShow) {
            setOpen(false);
            setIsClosing(false);
            if (closeTimeoutRef.current !== null) {
                window.clearTimeout(closeTimeoutRef.current);
                closeTimeoutRef.current = null;
            }
        }

        previousShouldShow.current = shouldShow;
    }, [shouldShow]);
    useEffect(() => {
        return () => {
            if (closeTimeoutRef.current !== null) {
                window.clearTimeout(closeTimeoutRef.current);
                closeTimeoutRef.current = null;
            }
        };
    }, []);
    const { resumeIfNeeded } = useGameAudio();

    const animationDuration = 800;
    const animateSunflowerReward = useAnimateFlyToSunflowersHud({
        duration: animationDuration,
    });

    const handleStart = () => {
        if (isClosing) {
            return;
        }

        if (dailyReward?.canClaim) {
            animateSunflowerReward.run();
        }

        setIsClosing(true);
        closeTimeoutRef.current = window.setTimeout(() => {
            closeTimeoutRef.current = null;
            setOpen(false);
            resumeIfNeeded();
            if (dailyReward?.canClaim) {
                claimDailyReward.mutate();
            }
            openingCompleteNotifiedRef.current = true;
            onClosed?.();
        }, animationDuration + 50);
    };

    useEffect(() => {
        if (shouldShow) {
            openingCompleteNotifiedRef.current = false;
            return;
        }

        if (
            openingCompleteNotifiedRef.current ||
            open ||
            (!dailyRewardQuery.isFetched && !dailyRewardQuery.isError)
        ) {
            return;
        }

        openingCompleteNotifiedRef.current = true;
        onClosed?.();
    }, [
        dailyRewardQuery.isError,
        dailyRewardQuery.isFetched,
        onClosed,
        open,
        shouldShow,
    ]);

    const timeOfDay = useGameState((state) => state.timeOfDay);
    const isDay = timeOfDay > 0.2 && timeOfDay < 0.8;
    const isMorning = timeOfDay < 0.4;
    const title = isDay
        ? isMorning
            ? 'Dobro jutro'
            : 'Dobar dan!'
        : 'Dobra večer!';

    let messageType: keyof typeof messageTypes;
    if (isDay) {
        messageType = isMorning ? 'newDayMorning' : 'newDayAfternoon';
    } else {
        messageType = 'newDayEvening';
    }
    const messages = messageTypes[messageType];

    if (!shouldShow && !open) {
        return null;
    }

    return (
        <GameModal
            title={title}
            open={open}
            className="max-w-screen-md"
            dismissible={false}
        >
            <div className="grid md:grid-cols-2 [grid-template-areas:'sunflower'_'content'] md:[grid-template-areas:'content_sunflower'] md:p-2 gap-4 md:gap-6">
                <Stack spacing={5} className="[grid-area:content]">
                    <Stack spacing={3}>
                        <Row spacing={3} className="mb-1">
                            <GameMedallion
                                size="lg"
                                tone={isDay ? 'sunflower' : 'water'}
                            >
                                {isDay ? <GameSunIcon /> : <GameMoonIcon />}
                            </GameMedallion>
                            <Typography
                                level="h2"
                                className="min-w-0 text-3xl font-extrabold md:text-4xl"
                            >
                                {title}
                            </Typography>
                        </Row>
                        {messages.text.map((text) => (
                            <Typography key={text} level="body1">
                                {text}
                            </Typography>
                        ))}
                        {dailyReward && (
                            <Row
                                spacing={3}
                                className="rounded-[1.125rem] border-2 border-tertiary/70 bg-tertiary/20 p-3"
                            >
                                <GameMedallion size="lg" tone="sunflower">
                                    <GameSunflowerIcon />
                                </GameMedallion>
                                <Stack spacing={1} className="min-w-0">
                                    <span
                                        className={cx(
                                            gameTagClassName,
                                            'self-start',
                                        )}
                                    >
                                        {`Dan ${
                                            dailyReward.current.day >= 7
                                                ? '7+'
                                                : dailyReward.current.day
                                        }`}
                                    </span>
                                    <Typography
                                        level="body1"
                                        className="font-semibold"
                                    >
                                        <SunflowerText>{`Danas dobivaš 🌻${
                                            dailyReward.current.amount
                                        } za dnevnu aktivnost.`}</SunflowerText>
                                    </Typography>
                                    <Typography level="body3">
                                        ✨ Posjeti svoj vrt svaki dan i skupljaj
                                        suncokrete!
                                    </Typography>
                                </Stack>
                            </Row>
                        )}
                    </Stack>
                    <Button
                        variant="plain"
                        data-tone="grass"
                        className={gameCandyClassName(
                            'grid min-h-12 grid-cols-[1fr_auto_1fr] px-3 py-0 text-base',
                        )}
                        onClick={handleStart}
                        disabled={claimDailyReward.isPending || isClosing}
                    >
                        <span></span>
                        <span>Kreni u avanturu</span>
                        {dailyReward ? (
                            <span
                                className={cx(
                                    gameChipClassName,
                                    'w-fit justify-self-end px-2 py-0.5 text-sm',
                                )}
                            >
                                <AnimateFlyToItem
                                    {...animateSunflowerReward.props}
                                >
                                    <span>{`+${dailyReward.current.amount}`}</span>
                                    <span role="img" aria-hidden>
                                        <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                                    </span>
                                </AnimateFlyToItem>
                            </span>
                        ) : (
                            <span></span>
                        )}
                    </Button>
                </Stack>
                <div className="flex h-full w-full flex-row items-end justify-center rounded-[1.375rem] border-2 border-tertiary/60 bg-tertiary/20 bg-[radial-gradient(circle_at_50%_88%,rgb(255_211_28_/_0.5)_0,rgb(255_241_184_/_0.4)_36%,transparent_70%)] pt-4 dark:bg-[radial-gradient(circle_at_50%_88%,rgb(255_211_28_/_0.3)_0,rgb(255_179_0_/_0.1)_36%,transparent_70%)] [grid-area:sunflower]">
                    <div className="size-40 relative">
                        <Image
                            src={sunflowerMascotArtwork}
                            alt="Suncokret"
                            width={160}
                            height={160}
                            loading="eager"
                        />
                    </div>
                </div>
            </div>
        </GameModal>
    );
}
