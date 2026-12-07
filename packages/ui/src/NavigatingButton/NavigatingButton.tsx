import { Button, type ButtonProps } from '../Button';
import { cx } from '../utils';

export type NavigatingButtonProps = ButtonProps & {
    hideArrow?: boolean;
};

export function NavigatingButton({
    className,
    endDecorator,
    hideArrow,
    startDecorator,
    ...rest
}: NavigatingButtonProps) {
    return (
        <Button
            className={cx(hideArrow && 'group/nav-button', className)}
            endDecorator={
                endDecorator ?? (
                    <span
                        className={cx(
                            'pl-1',
                            hideArrow &&
                                'opacity-0 transition-opacity group-hover/nav-button:opacity-100',
                        )}
                    >
                        <svg
                            aria-hidden
                            className="gredice-navigation-chevron"
                            viewBox="0 0 24 24"
                        >
                            <path d="m9 18 6-6-6-6" />
                        </svg>
                    </span>
                )
            }
            startDecorator={
                startDecorator ??
                (hideArrow ? <span className="w-4 pr-1" /> : undefined)
            }
            {...rest}
        />
    );
}
