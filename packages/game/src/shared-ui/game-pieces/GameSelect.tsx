import { SelectItems, type SelectItemsProps } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './GameSettings.module.css';

/**
 * A select well: the `@gredice/ui` select with a heavy label and a raised
 * cream trigger, 44 px tall, whose list opens as a small game card. It
 * keeps the combobox role, the search field of long lists and keyboard
 * support.
 *
 * The list is portalled through a host this piece adds to the dialog the
 * select stands in (or to the page), which is what lets it be painted as
 * a game card.
 */
export function GameSelect<T extends string>({
    className,
    ...rest
}: Omit<SelectItemsProps<T>, 'container' | 'variant'>) {
    const [hostParent, setHostParent] = useState<HTMLElement | null>(null);
    const [host, setHost] = useState<HTMLElement | null>(null);
    // Stable, so React attaches the marker once and not on every render.
    const findHostParent = useCallback((marker: HTMLElement | null) => {
        setHostParent(
            marker
                ? (marker.closest<HTMLElement>(
                      '[role="dialog"], [role="alertdialog"]',
                  ) ?? marker.ownerDocument.body)
                : null,
        );
    }, []);

    return (
        <>
            <span hidden ref={findHostParent} />
            <SelectItems
                className={cx(styles.select, className)}
                container={host ?? undefined}
                {...rest}
            />
            {hostParent
                ? createPortal(
                      <div
                          className={styles.selectHost}
                          data-game-select-list=""
                          ref={setHost}
                      />,
                      hostParent,
                  )
                : null}
        </>
    );
}
