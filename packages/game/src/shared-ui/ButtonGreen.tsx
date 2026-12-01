import { Button, type ButtonProps } from '@gredice/ui/Button';
import { cx } from '@gredice/ui/utils';
import {
    type GameCandyShape,
    gameCandyClassName,
} from './game-pieces/GamePieces';

/** A grass candy button: the go-ahead action of the game. */
export function ButtonGreen({
    className,
    shape = 'rounded',
    ...rest
}: ButtonProps & { shape?: GameCandyShape }) {
    return (
        <Button
            variant="plain"
            className={gameCandyClassName(cx('min-h-10', className))}
            data-shape={shape}
            data-tone="grass"
            {...rest}
        />
    );
}
