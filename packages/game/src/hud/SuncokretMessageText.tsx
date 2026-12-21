import { sanitizeSuncokretAssistantText } from '@gredice/js/ai';
import { ChatMessageResponse } from '@gredice/ui/Chat';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { gameFadeInClassName, gameMotionIndex } from '../shared-ui/game-motion';

/**
 * How many stagger steps (45 ms each) the first words wait for the thinking
 * pill's exit (140 ms) before they fade in where it was.
 */
export const suncokretWordsWaitSteps = 3;

export function SuncokretMessageText({
    afterExit = false,
    children,
    enters = false,
    isStreaming,
}: {
    /**
     * Something leaves where it appears (the thinking pill): its fade-in
     * waits for that exit, so the two never show over each other.
     */
    afterExit?: boolean;
    children: string;
    /** It arrived while the chat was in view: it fades in, once. */
    enters?: boolean;
    isStreaming: boolean;
}) {
    const safeText = sanitizeSuncokretAssistantText(children);
    // Decided as the text appears and kept, so its fade never changes
    // course; under reduced motion entrances do not wait.
    const [waits] = useState(enters && afterExit);

    return (
        // New words fade in once, as the text first appears; the tokens that
        // follow add to the same element and do not replay it.
        <div
            className={cx('min-w-0', enters && gameFadeInClassName)}
            style={waits ? gameMotionIndex(suncokretWordsWaitSteps) : undefined}
        >
            <ChatMessageResponse
                className="text-sm leading-relaxed"
                isAnimating={isStreaming}
            >
                {safeText}
            </ChatMessageResponse>
        </div>
    );
}
