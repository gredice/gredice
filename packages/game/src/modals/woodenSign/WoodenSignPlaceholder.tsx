import { cx } from '@gredice/ui/utils';
import { WoodenSign } from './WoodenSign';
import styles from './WoodenSign.module.css';

/** The sign with an empty board, while the garden is loading. */
export function WoodenSignPlaceholder({ onCancel }: { onCancel: () => void }) {
    return (
        <WoodenSign onCancel={onCancel} saveState="unavailable">
            <div
                className={cx(
                    styles.face,
                    'animate-pulse motion-reduce:animate-none',
                )}
            />
            <span className="sr-only" role="status">
                Učitavanje natpisa…
            </span>
        </WoodenSign>
    );
}
