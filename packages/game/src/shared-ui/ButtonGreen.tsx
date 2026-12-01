import { Button, type ButtonProps } from '@gredice/ui/Button';
import { cx } from '@gredice/ui/utils';
import { gameCandyClassName } from './game-pieces/GamePieces';

/** A grass candy button: the go-ahead action of the game. */
export function ButtonGreen({ className, ...rest }: ButtonProps) {
    return (
        <Button
            variant="plain"
            className={gameCandyClassName(cx('min-h-10', className))}
            data-tone="grass"
            {...rest}
        />
    );
}
