import { Collapse } from '@gredice/ui/Collapse';
import { ExpandDown } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import styles from './RecommendationSection.module.css';

type RecommendationSectionKind = 'operations' | 'health';

export function RecommendationSection({
    children,
    count,
    icon,
    kind,
    onOpenChange,
    open,
    title,
}: {
    children: ReactNode;
    count: number;
    icon: ReactNode;
    kind: RecommendationSectionKind;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    title: string;
}) {
    const [contentMounted, setContentMounted] = useState(open);
    const sectionRef = useRef<HTMLDivElement>(null);

    // The content stays while the list collapses and leaves once the
    // collapse's own transitions are over. They are read, not awaited as
    // `transitionend`: closing before the opening has moved cancels it with
    // nothing to run back, and no end event ever comes.
    useEffect(() => {
        if (open) {
            setContentMounted(true);
            return;
        }
        const collapse = sectionRef.current?.querySelector(
            ':scope > [data-collapse-state]',
        );
        const transitions =
            collapse
                ?.getAnimations()
                .filter((animation) => animation instanceof CSSTransition) ??
            [];
        let cancelled = false;
        void Promise.all(
            // A cancelled transition rejects; it is over all the same.
            transitions.map((transition) =>
                transition.finished.catch(() => undefined),
            ),
        ).then(() => {
            if (!cancelled) setContentMounted(false);
        });
        return () => {
            cancelled = true;
        };
    }, [open]);

    return (
        <div data-recommendation-section={kind} ref={sectionRef}>
            <button
                aria-expanded={open}
                className="w-full px-2 py-4 text-left"
                onClick={() => onOpenChange(!open)}
                type="button"
            >
                <Row spacing={2} justifyContent="space-between">
                    <Row spacing={2} alignItems="center" className="min-w-0">
                        <span
                            className="flex size-5 shrink-0 items-center justify-center text-muted-foreground"
                            data-recommendation-section-icon
                        >
                            {icon}
                        </span>
                        <Typography level="body2" semiBold noWrap>
                            {title}
                        </Typography>
                        <span
                            aria-hidden={open}
                            className={cx(
                                'inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-green-100 text-[11px] font-semibold leading-none text-green-700 transition-[opacity,transform] duration-150 ease-out motion-reduce:!scale-100 motion-reduce:!transition-opacity motion-reduce:!duration-[120ms] dark:bg-green-900/50 dark:text-green-200',
                                open
                                    ? 'scale-95 opacity-0'
                                    : 'scale-100 opacity-100',
                            )}
                            data-recommendation-section-count
                            title={`${count} preporuka`}
                        >
                            {count}
                        </span>
                    </Row>
                    <ExpandDown
                        aria-hidden
                        className={cx(
                            'size-5 shrink-0 transition-transform motion-reduce:transition-none',
                            open && '-scale-y-100',
                        )}
                    />
                </Row>
            </button>
            <Collapse appear={open} className={styles.reducedMotionCollapse}>
                {(open || contentMounted) && (
                    <div
                        aria-hidden={!open}
                        className="px-2 pt-2 pb-4"
                        data-recommendation-section-content
                        inert={!open}
                    >
                        {children}
                    </div>
                )}
            </Collapse>
        </div>
    );
}
