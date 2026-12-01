import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';
import styles from './GardenLoadingIndicator.module.scss';

const blocks = ['back', 'middle', 'near', 'front'] as const;

export function GardenLoadingIndicator({
    className,
    ...rest
}: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cx(
                'absolute top-1/2 left-1/2 -translate-x-1/2',
                className,
            )}
            {...rest}
        >
            <div className={styles.blocks}>
                <div className={styles.shadows}>
                    {blocks.map((block) => (
                        <span
                            key={block}
                            className={cx(styles.shadow, styles[block])}
                        />
                    ))}
                </div>
                {blocks.map((block) => (
                    <span
                        key={block}
                        className={cx(styles.block, styles[block])}
                    >
                        <span className={styles.cap} />
                    </span>
                ))}
            </div>
        </div>
    );
}
