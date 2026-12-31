'use client';

import type { NewYearRecap } from '@gredice/js/newYear';
import {
    type KeyboardEvent,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { GameModal } from '../../shared-ui/game-modal';
import { NewYearRecapStory } from './NewYearRecapStory';
import {
    createNewYearRecapContent,
    newYearRecapOpeningTitle,
} from './newYearRecapContent';

/** The recap without its data source, so stories and tests can fill it. */
export function NewYearRecapDialog({
    failed = false,
    onClose,
    onRetry,
    open,
    publicGardenUrl = null,
    recap,
}: {
    failed?: boolean;
    onClose: () => void;
    onRetry?: () => void;
    open: boolean;
    publicGardenUrl?: string | null;
    /** `null` while it loads. */
    recap: NewYearRecap | null;
}) {
    const { track } = useGameAnalytics();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const [openedAt, setOpenedAt] = useState(() => new Date());
    const [wasOpen, setWasOpen] = useState(open);
    const [step, setStep] = useState({ index: 0, forward: true });
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            // Every opening starts from the first page, on the day it is.
            setOpenedAt(new Date());
            setStep({ index: 0, forward: true });
        }
    }

    const content = useMemo(
        () =>
            recap
                ? createNewYearRecapContent(recap, {
                      now: openedAt,
                      publicGardenUrl,
                  })
                : null,
        [openedAt, publicGardenUrl, recap],
    );
    // The opening and the closing page stand around the topics.
    const lastIndex = content ? content.pages.length + 1 : 0;
    const index = Math.min(step.index, lastIndex);
    const goTo = (next: number) => {
        if (next === index || next < 0 || next > lastIndex) return;
        setStep({ index: next, forward: next > index });
    };

    const finished = open && content !== null && index === lastIndex;
    const countedOpening = useRef<Date | null>(null);
    useEffect(() => {
        // Once for each opening, also when someone pages back and forth.
        if (!finished || countedOpening.current === openedAt) return;
        countedOpening.current = openedAt;
        track('game_new_year_recap_finished');
    }, [finished, openedAt, track]);

    const handleKeyDown = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const direction =
            event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!direction) return;
        // The arrows also turn the camera of the show behind the recap.
        event.preventDefault();
        event.stopPropagation();
        goTo(index + direction);
    };

    return (
        <GameModal
            className="max-w-2xl"
            initialFocus={headingRef}
            onKeyDown={handleKeyDown}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose();
            }}
            open={open}
            // The night stays in view behind it, without the cream haze.
            overlayClassName="bg-black/40 backdrop-blur-none"
            title={content?.opening.title ?? newYearRecapOpeningTitle}
        >
            <NewYearRecapStory
                content={content}
                failed={failed}
                forward={step.forward}
                headingRef={headingRef}
                index={index}
                lastIndex={lastIndex}
                onClose={onClose}
                onGoTo={goTo}
                onRetry={onRetry}
            />
        </GameModal>
    );
}
