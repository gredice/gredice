import { sanitizeSuncokretAssistantText } from '@gredice/js/ai';
import { ChatMessageResponse } from '@gredice/ui/Chat';
import { cx } from '@gredice/ui/utils';
import { gameFadeInClassName } from '../shared-ui/game-motion';

export function SuncokretMessageText({
    children,
    enters = false,
    isStreaming,
}: {
    children: string;
    /** It arrived while the chat was in view: it fades in, once. */
    enters?: boolean;
    isStreaming: boolean;
}) {
    const safeText = sanitizeSuncokretAssistantText(children);

    return (
        <ChatMessageResponse
            // New words fade in once, as the text first appears; the tokens
            // that follow add to the same element and do not replay it.
            className={cx(
                'text-sm leading-relaxed',
                enters && gameFadeInClassName,
            )}
            isAnimating={isStreaming}
        >
            {safeText}
        </ChatMessageResponse>
    );
}
