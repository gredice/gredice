import type { OperationData } from '@gredice/client';
import { GameWaterIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { GameModal } from '../../shared-ui/game-modal';
import { gameHoverHopClassName } from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import {
    isWateringOperation,
    RaisedBedWateringCalendar,
} from './RaisedBedWateringCalendar';
import { OperationsList } from './shared/OperationsList';

export function isFullBedWateringOperation(operation: OperationData) {
    return (
        isWateringOperation(operation) &&
        operation.attributes.application === 'raisedBedFull'
    );
}

export function RaisedBedWatering({
    gardenId,
    raisedBedId,
}: {
    gardenId: number;
    raisedBedId: number;
}) {
    const [open, setOpen] = useState(false);

    return (
        <GameModal
            title="Zalijevanje"
            open={open}
            onOpenChange={setOpen}
            trigger={
                <GameCandyButton
                    className="max-md:size-11 max-md:px-0 md:pl-2.5"
                    shape="round-on-phones"
                    startDecorator={
                        <GameWaterIcon
                            aria-hidden
                            className={cx(
                                'size-7 shrink-0',
                                gameHoverHopClassName,
                            )}
                        />
                    }
                    tone="water"
                >
                    {/* Phones show only the drop, so the bar stays one row. */}
                    <span className="max-md:sr-only">Zalijevanje</span>
                </GameCandyButton>
            }
        >
            <Stack spacing={4}>
                <Typography level="body2" semiBold>
                    Radnje zalijevanja
                </Typography>
                <Typography level="body2" secondary>
                    Odaberite radnju zalijevanja za ovu gredicu.
                </Typography>
                <OperationsList
                    gardenId={gardenId}
                    raisedBedId={raisedBedId}
                    filterFunc={isFullBedWateringOperation}
                />
                <RaisedBedWateringCalendar
                    gardenId={gardenId}
                    raisedBedId={raisedBedId}
                />
            </Stack>
        </GameModal>
    );
}
