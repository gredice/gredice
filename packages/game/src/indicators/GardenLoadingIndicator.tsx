import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';
import styles from './GardenLoadingIndicator.module.scss';
import { GardenLoadingProgressBar } from './GardenLoadingProgressBar';
import type { GardenLoadingStage } from './gardenLoadingProgress';

const blocks = ['back', 'middle', 'near', 'front'] as const;

export function GardenLoadingIndicator({
    className,
    progressStage,
    ...rest
}: HTMLAttributes<HTMLDivElement> & { progressStage?: GardenLoadingStage }) {
    return (
        <div
            data-garden-loading=""
            className={cx(
                'absolute top-1/2 left-1/2 -translate-x-1/2',
                progressStage && 'flex flex-col items-center',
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
            {progressStage && (
                <GardenLoadingProgressBar stage={progressStage} />
            )}
        </div>
    );
}
