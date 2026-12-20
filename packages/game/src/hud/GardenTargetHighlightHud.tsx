'use client';
import { GameSeedlingIcon as Sprout } from '@gredice/ui/GameIcons';
import { Close } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { type CSSProperties, useEffect, useState } from 'react';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import {
    GamePresence,
    gameMotionIndex,
    gamePopClassName,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';

const highlightDurationMs = 9000;
const growFromTop: CSSProperties & Record<'--motion-origin', string> = {
    '--motion-origin': '50% 0%',
};

export function GardenTargetHighlightHud() {
    const highlight = useGameState((state) => state.gardenTargetHighlight);
    const clearHighlight = useGameState(
        (state) => state.clearGardenTargetHighlight,
    );
    const { data: currentGarden } = useCurrentGarden();
    const currentGardenId = currentGarden?.id ?? null;

    useEffect(() => {
        if (!highlight) {
            return;
        }

        const timeout = window.setTimeout(clearHighlight, highlightDurationMs);

        return () => window.clearTimeout(timeout);
    }, [clearHighlight, highlight]);

    useEffect(() => {
        if (
            highlight?.gardenId != null &&
            currentGardenId != null &&
            highlight.gardenId !== currentGardenId
        ) {
            clearHighlight();
        }
    }, [clearHighlight, currentGardenId, highlight]);

    // The card keeps what it showed while it leaves.
    const [shown, setShown] = useState(highlight);
    if (highlight && highlight !== shown) {
        setShown(highlight);
    }

    if (!shown) {
        return null;
    }

    const locationLabel =
        shown.raisedBedName && shown.raisedBedName !== shown.label
            ? `${shown.raisedBedName} · ${shown.label}`
            : shown.label;

    return (
        <GamePresence
            className="pointer-events-none absolute top-[calc(var(--game-safe-area-top,0px)+4rem)] left-[var(--game-safe-area-left,0px)] right-[var(--game-safe-area-right,0px)] z-20 flex justify-center px-2"
            motion="popCard"
            // Grows down from the top edge it hangs from.
            style={growFromTop}
            visible={Boolean(highlight)}
        >
            <Row
                alignItems="center"
                className={cx(
                    gameCardClassName,
                    'pointer-events-auto w-full max-w-[26rem] p-2 pr-2.5',
                )}
                spacing={3}
            >
                <GameMedallion size="md" tone="grass">
                    <Sprout
                        aria-hidden
                        className={gamePopClassName}
                        style={gameMotionIndex(3)}
                    />
                </GameMedallion>
                <Stack className="min-w-0 flex-1" spacing={0}>
                    <Typography
                        className="text-[0.6875rem] font-extrabold uppercase tracking-wide"
                        level="body3"
                    >
                        Prikaz u vrtu
                    </Typography>
                    <Typography
                        className="truncate font-extrabold"
                        level="body2"
                    >
                        {locationLabel}
                    </Typography>
                    <Typography className="truncate" level="body3" secondary>
                        {shown.message}
                    </Typography>
                </Stack>
                <GameMedallionButton
                    icon={<Close aria-hidden className="size-3.5 stroke-[3]" />}
                    label="Sakrij oznaku"
                    onClick={clearHighlight}
                    size="sm"
                />
            </Row>
        </GamePresence>
    );
}
