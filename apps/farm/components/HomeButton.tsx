import { Button } from '@gredice/ui/Button';
import { ArrowLeft } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';

interface HomeButtonProps {
    className?: string;
    href?: string;
    title?: string;
}

export function HomeButton({
    className,
    href = '/',
    title = 'Povratak na početnu',
}: HomeButtonProps) {
    return (
        <Button
            aria-label={title}
            className={cx(
                'size-11 min-h-11 shrink-0 rounded-xl px-0 text-foreground hover:bg-muted',
                className,
            )}
            href={href}
            title={title}
            variant="plain"
        >
            <ArrowLeft aria-hidden className="size-[1.125rem] shrink-0" />
        </Button>
    );
}
