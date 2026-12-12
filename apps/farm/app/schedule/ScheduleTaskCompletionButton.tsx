import { Button, type ButtonButtonProps } from '@gredice/ui/Button';
import { Check } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';

type ScheduleTaskCompletionButtonProps = Omit<
    ButtonButtonProps,
    'aria-label' | 'children' | 'fullWidth' | 'size' | 'type'
> & {
    actionLabel: string;
    label: string;
};

export function ScheduleTaskCompletionButton({
    actionLabel,
    className,
    label,
    ...buttonProps
}: ScheduleTaskCompletionButtonProps) {
    return (
        <Button
            startDecorator={<Check className="size-4" aria-hidden />}
            {...buttonProps}
            aria-label={`${actionLabel}: ${label}`}
            className={cx(
                'h-auto min-h-11 whitespace-normal rounded-xl px-2 py-2 text-sm [overflow-wrap:anywhere]',
                className,
            )}
            fullWidth
            size="lg"
            type="button"
        >
            Dovrši
        </Button>
    );
}
