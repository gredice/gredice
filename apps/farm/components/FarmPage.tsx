import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';

type FarmPageProps = HTMLAttributes<HTMLElement> & {
    as?: 'main' | 'div' | 'section';
};

export function FarmPage({
    as: Container = 'main',
    className,
    ...props
}: FarmPageProps) {
    return (
        <Container
            {...props}
            className={cx(
                'mx-auto w-full max-w-5xl min-w-0 space-y-4 px-4 pb-8 max-[359px]:px-3 min-[960px]:mt-3',
                className,
            )}
        />
    );
}
