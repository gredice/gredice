import { cx } from '@gredice/ui/utils';
import {
    type RefObject,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import {
    gameSwapClassName,
    gameSwapFrameClassName,
} from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { NewYearRecapClosingPage } from './NewYearRecapClosingPage';
import { NewYearRecapOpeningPage } from './NewYearRecapOpeningPage';
import { NewYearRecapProgress } from './NewYearRecapProgress';
import { NewYearRecapTopicPage } from './NewYearRecapTopicPage';
import type { NewYearRecapContent } from './newYearRecapContent';
import { newYearRecapIcons } from './newYearRecapIcons';
import { useNewYearRecapCardImage } from './useNewYearRecapCardImage';

const swipeDistance = 56;
const finishDelayMs = 500;

/**
 * Stands where "Dalje" was a moment ago, so the second tap of a double tap
 * would close the recap before its last page was seen.
 */
function FinishButton({ onClose }: { onClose: () => void }) {
    const [settled, setSettled] = useState(false);
    useEffect(() => {
        const timeoutId = window.setTimeout(
            () => setSettled(true),
            finishDelayMs,
        );
        return () => window.clearTimeout(timeoutId);
    }, []);

    return (
        <GameCandyButton
            aria-disabled={!settled || undefined}
            className="flex-1"
            onClick={() => {
                if (settled) onClose();
            }}
            size="lg"
            tone="cream"
        >
            Gotovo
        </GameCandyButton>
    );
}

/**
 * The pages inside the dialog. They share one frame of a steady height, and
 * the picture on each page takes up what its text leaves, so nothing jumps
 * from page to page.
 */
export function NewYearRecapStory({
    content,
    failed,
    forward,
    headingRef,
    index,
    lastIndex,
    onClose,
    onGoTo,
    onRetry,
}: {
    content: NewYearRecapContent | null;
    failed: boolean;
    forward: boolean;
    headingRef: RefObject<HTMLHeadingElement | null>;
    index: number;
    lastIndex: number;
    onClose: () => void;
    onGoTo: (index: number) => void;
    onRetry?: () => void;
}) {
    const frameRef = useRef<HTMLDivElement>(null);
    const iconSourceRef = useRef<HTMLDivElement>(null);
    const touchStart = useRef<{ x: number; y: number } | null>(null);
    const image = useNewYearRecapCardImage(
        content?.card ?? null,
        iconSourceRef,
    );

    const isClosing = content !== null && index === lastIndex;
    const page =
        content && index > 0 && !isClosing ? content.pages[index - 1] : null;
    const pageId = isClosing ? 'closing' : (page?.id ?? 'opening');
    const pageTitle = isClosing
        ? content.closing.title
        : (page?.title ?? content?.opening.title);

    // Which controls stand in the footer; a change can remove the focused one.
    const controls = `${pageId}:${content ? 'ready' : failed ? 'failed' : 'loading'}`;
    const shownControls = useRef(controls);
    useLayoutEffect(() => {
        if (shownControls.current === controls) return;
        shownControls.current = controls;
        const dialog = frameRef.current?.closest('[role="dialog"]');
        const scroller =
            frameRef.current?.closest('[data-modal-scroll-content]') ?? dialog;
        if (scroller) scroller.scrollTop = 0;
        const { activeElement } = document;
        if (!dialog?.contains(activeElement) || activeElement === dialog) {
            headingRef.current?.focus({ preventScroll: true });
        }
    }, [controls, headingRef]);

    return (
        <div
            className="flex min-h-[min(38rem,calc(100dvh-6.5rem))] min-w-0 flex-col gap-4 md:min-h-[min(37rem,calc(100dvh-7rem))]"
            data-new-year-recap={pageId}
            onTouchCancel={() => {
                touchStart.current = null;
            }}
            onTouchEnd={(event) => {
                const start = touchStart.current;
                touchStart.current = null;
                const touch = event.changedTouches[0];
                if (!start || !touch) return;
                const x = touch.clientX - start.x;
                const y = touch.clientY - start.y;
                if (Math.abs(x) < swipeDistance) return;
                if (Math.abs(x) < Math.abs(y) * 2) return;
                onGoTo(index + (x < 0 ? 1 : -1));
            }}
            onTouchStart={(event) => {
                const touch = event.touches[0];
                touchStart.current =
                    event.touches.length === 1 && touch
                        ? { x: touch.clientX, y: touch.clientY }
                        : null;
            }}
            ref={frameRef}
        >
            <NewYearRecapProgress
                count={lastIndex + 1}
                index={index}
                title={content ? pageTitle : null}
            />
            <div
                className={cx(
                    'flex min-w-0 flex-1 flex-col',
                    gameSwapFrameClassName,
                )}
            >
                <div
                    className={cx(
                        'flex min-w-0 flex-1 flex-col gap-4',
                        // The first page is there as the dialog opens.
                        index > 0 || !forward ? gameSwapClassName : undefined,
                    )}
                    data-motion-direction={forward ? 'forward' : 'backward'}
                    key={pageId}
                >
                    {isClosing ? (
                        <NewYearRecapClosingPage
                            content={content}
                            headingRef={headingRef}
                            image={image}
                        />
                    ) : page ? (
                        <NewYearRecapTopicPage
                            headingRef={headingRef}
                            page={page}
                        />
                    ) : (
                        <NewYearRecapOpeningPage
                            failed={failed}
                            headingRef={headingRef}
                            opening={content?.opening ?? null}
                        />
                    )}
                </div>
            </div>
            {/* On a low screen the controls stay in view over the page. */}
            <div className="sticky bottom-0 z-10 flex gap-3 bg-background shadow-[0_0_0_0.5rem_hsl(var(--background)),0_1rem_0_0.5rem_hsl(var(--background))]">
                {failed && !content ? (
                    <>
                        <GameCandyButton
                            onClick={onClose}
                            size="lg"
                            tone="cream"
                        >
                            Zatvori
                        </GameCandyButton>
                        <GameCandyButton
                            className="flex-1"
                            onClick={onRetry}
                            size="lg"
                        >
                            Pokušaj ponovno
                        </GameCandyButton>
                    </>
                ) : (
                    <>
                        {index > 0 ? (
                            <GameCandyButton
                                key="back"
                                onClick={() => onGoTo(index - 1)}
                                size="lg"
                                tone="cream"
                            >
                                Natrag
                            </GameCandyButton>
                        ) : null}
                        {isClosing ? (
                            <FinishButton key="finish" onClose={onClose} />
                        ) : (
                            <GameCandyButton
                                className="flex-1"
                                disabled={!content}
                                key="next"
                                onClick={() => onGoTo(index + 1)}
                                size="lg"
                            >
                                Dalje
                            </GameCandyButton>
                        )}
                    </>
                )}
            </div>
            {/* The shared picture reads the artwork files from here. */}
            <div data-recap-icon-source hidden ref={iconSourceRef}>
                {content?.card.facts.map(({ id }) => {
                    const { Icon } = newYearRecapIcons[id];
                    return (
                        <span data-recap-icon={id} key={id}>
                            <Icon aria-hidden />
                        </span>
                    );
                })}
            </div>
        </div>
    );
}
