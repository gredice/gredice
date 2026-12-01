import { Chip, type ChipProps } from '@gredice/ui/Chip';
import { Discount } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';

type OutletBadgeProps = Omit<
    ChipProps,
    'children' | 'color' | 'startDecorator' | 'variant'
> & {
    children: ChipProps['children'];
};

/** A carrot chip marking Outlet offers, the colour of offers in the HUD. */
export function OutletBadge({
    children,
    className,
    size = 'sm',
    ...props
}: OutletBadgeProps) {
    return (
        <Chip
            className={cx(
                gameToneClassName,
                'border-(--tone) bg-(--tone-tint) font-extrabold text-(--tone-ink)',
                className,
            )}
            color="neutral"
            data-outlet-badge
            data-tone="carrot"
            size={size}
            startDecorator={<Discount aria-hidden />}
            variant="soft"
            {...props}
        >
            {children}
        </Chip>
    );
}
