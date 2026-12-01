import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { GameMedallion, type GameTone } from '../game-pieces/GamePieces';

export type GameModalHeaderProps = {
    title: ReactNode;
    description?: ReactNode;
    icon?: ReactNode;
    /** Tone of the medallion the icon stands on. */
    iconTone?: GameTone;
    action?: ReactNode;
    className?: string;
};

/**
 * The header of a game modal: the icon on a large candy medallion, then
 * the title in extra bold. A long title wraps onto balanced lines, never
 * cut short, and the medallion stays centred beside the title and
 * description. The title keeps at least 10rem, so where that and the
 * action do not fit side by side (phones) the action drops onto its own
 * row instead of breaking the title's words. It leaves room on the right
 * for the close medallion.
 */
export function GameModalHeader({
    action,
    className,
    description,
    icon,
    iconTone = 'cream',
    title,
}: GameModalHeaderProps) {
    return (
        <Row
            spacing={4}
            className={cx('min-w-0 flex-wrap pr-8', className)}
            alignItems="center"
        >
            {icon ? (
                <GameMedallion size="lg" tone={iconTone}>
                    {icon}
                </GameMedallion>
            ) : null}
            <Stack spacing={0.5} className="min-w-40 flex-1">
                <Typography
                    level="h3"
                    component="h2"
                    className="text-2xl font-extrabold"
                >
                    {title}
                </Typography>
                {description ? (
                    <Typography level="body2" secondary>
                        {description}
                    </Typography>
                ) : null}
            </Stack>
            {action}
        </Row>
    );
}
