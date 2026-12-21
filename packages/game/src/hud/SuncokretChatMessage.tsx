import type { useChat } from '@ai-sdk/react';
import {
    ChatBubble,
    ChatMarker,
    ChatMessage as ChatMessageLayout,
} from '@gredice/ui/Chat';
import { ImageGallery } from '@gredice/ui/ImageGallery';
import { AI, Close, LoaderSpinner, Warning } from '@gredice/ui/icons';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import type { UIMessage } from 'ai';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { type ReactNode, useState } from 'react';
import {
    gameFadeOutClassName,
    gameMotionExitMs,
    gameMotionStaggerMs,
    gamePopClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
import { photoAnalysisAttachment } from './raisedBed/photoAnalysisChat';
import styles from './SuncokretChat.module.css';
import {
    SuncokretMessageText,
    suncokretWordsWaitSteps,
} from './SuncokretMessageText';
import { SuncokretToolPart } from './SuncokretToolPart';
import {
    debugJson,
    isCompletedRecommendationPart,
    isToolApprovalRequested,
    isToolApprovalRespondedState,
    isToolDeniedState,
    isToolErrorState,
    isToolRunningState,
    messagePartKeys,
    textPart,
    toolActivitySummary,
    toolPart,
    toolState,
} from './suncokretChatUtils';

const SuncokretRecommendationChips = dynamic(
    () =>
        import('./SuncokretRecommendationChips').then(
            (module) => module.SuncokretRecommendationChips,
        ),
    { ssr: false },
);

const RaisedBedAiOperationMarkdown = dynamic(() =>
    import('./raisedBed/RaisedBedAiOperationMarkdown').then(
        (module) => module.RaisedBedAiOperationMarkdown,
    ),
);

export function SuncokretChatMessage({
    addToolApprovalResponse,
    debug,
    isStreaming,
    leaving = false,
    message,
    actions,
    thinking: thinkingLive = false,
    thinkingIndicator,
}: {
    addToolApprovalResponse: ReturnType<
        typeof useChat
    >['addToolApprovalResponse'];
    debug: boolean;
    isStreaming: boolean;
    /** Its answer will not come (an error, a stop): it fades away. */
    leaving?: boolean;
    message: UIMessage;
    actions?: ReactNode;
    /** Whether the answer is still on its way: the pill shows until words do. */
    thinking?: boolean;
    /**
     * The thinking pill. It stays given after the answer is done, so the pill
     * still has its content while it fades out.
     */
    thinkingIndicator?: ReactNode;
}) {
    const isUser = message.role === 'user';
    const analysis = !isUser
        ? photoAnalysisAttachment(message.metadata)
        : undefined;
    const partKeys = messagePartKeys(message.parts);
    const keyedParts = message.parts.map((part, index) => ({
        key: partKeys[index] ?? `part:${index}`,
        part,
    }));
    // What the message already showed when it came into view is simply
    // there: only text that arrives while it is watched fades in, whether
    // or not the message is still streaming.
    const [textKeysAtMount] = useState(
        () =>
            new Set(
                keyedParts.flatMap(({ key, part }) =>
                    textPart(part) ? [key] : [],
                ),
            ),
    );
    const completedRecommendationParts = keyedParts.flatMap(({ key, part }) => {
        const toolData = toolPart(part);
        return toolData && isCompletedRecommendationPart(toolData)
            ? [{ key, toolData }]
            : [];
    });
    const toolParts = message.parts
        .map(toolPart)
        .filter((part): part is Record<string, unknown> => Boolean(part));
    const hasText = message.parts.some((part) => Boolean(textPart(part)));
    const passiveToolParts = toolParts.filter(
        (part) => !isToolApprovalRequested(part),
    );
    const showToolActivity =
        !debug &&
        passiveToolParts.length > 0 &&
        (!hasText ||
            isStreaming ||
            passiveToolParts.some((part) => {
                const state = toolState(part);
                return isToolRunningState(state) || isToolErrorState(state);
            }));
    const hasToolError = passiveToolParts.some((part) =>
        isToolErrorState(toolState(part)),
    );
    const hasRunningTool = passiveToolParts.some((part) =>
        isToolRunningState(toolState(part)),
    );
    const hasDeniedTool = passiveToolParts.some((part) =>
        isToolDeniedState(toolState(part)),
    );
    // Allowing or refusing a step replaces its buttons with this answer,
    // which pops in each time a step is answered while in view: answers
    // already given when the message came into view are simply there.
    const answeredStepIds = passiveToolParts.flatMap((part, index) => {
        const state = toolState(part);
        return isToolDeniedState(state) || isToolApprovalRespondedState(state)
            ? [
                  typeof part.toolCallId === 'string'
                      ? part.toolCallId
                      : `#${index}`,
              ]
            : [];
    });
    const [answeredAtMount] = useState(() => new Set(answeredStepIds));
    const newAnswers = answeredStepIds.filter(
        (id) => !answeredAtMount.has(id),
    ).length;
    const answerPops = newAnswers > 0;
    const showToolSpinner =
        isStreaming || (hasRunningTool && !hasToolError && !hasDeniedTool);
    // The thinking pill fades away, out of the flow, before the first words
    // fade in where it was: the answer takes its place without a swap in one
    // frame or the two overlapping.
    const showThinking =
        !showToolActivity &&
        !hasText &&
        toolParts.length === 0 &&
        thinkingLive &&
        Boolean(thinkingIndicator);
    // Faded out, the pill stays until the words waiting for it have begun:
    // its removal runs on a timer, their fade on the frame clock, and no
    // frame may show neither.
    const thinking = useGamePresence(
        showThinking,
        gameMotionExitMs + suncokretWordsWaitSteps * gameMotionStaggerMs,
    );
    const thinkingLeaves = !showToolActivity && thinking.exiting;

    return (
        <ChatMessageLayout
            align={isUser ? 'end' : 'start'}
            className={cx(
                !isUser && styles.assistantMessage,
                leaving && gameFadeOutClassName,
            )}
            avatar={
                isUser ? undefined : (
                    <Image
                        src={sunflowerMascotArtwork}
                        alt=""
                        width={32}
                        height={32}
                        className="size-full p-0.5"
                    />
                )
            }
            header={isUser ? undefined : 'Suncokret'}
        >
            <ChatBubble
                align={isUser ? 'end' : 'start'}
                className={cx(
                    'flex flex-col gap-2',
                    isUser
                        ? styles.userBubble
                        : cx(
                              'relative w-full max-w-full',
                              styles.assistantBubble,
                          ),
                )}
                variant={isUser ? 'sunflower' : 'outline'}
            >
                {analysis && (
                    <ImageGallery
                        images={analysis.imageUrls.map((src, index) => ({
                            src,
                            alt: `Fotografija unosa ${analysis.entryName} - ${index + 1}`,
                        }))}
                        previewWidth={160}
                        previewHeight={160}
                    />
                )}
                {actions}
                {keyedParts.map(({ key, part }) => {
                    const text = textPart(part);
                    if (text) {
                        if (analysis)
                            return (
                                <div
                                    key={key}
                                    className="prose prose-sm max-w-none dark:prose-invert"
                                >
                                    <RaisedBedAiOperationMarkdown
                                        gardenId={analysis.gardenId}
                                    >
                                        {text}
                                    </RaisedBedAiOperationMarkdown>
                                </div>
                            );
                        return (
                            <SuncokretMessageText
                                key={key}
                                enters={!textKeysAtMount.has(key)}
                                afterExit={thinkingLeaves}
                                isStreaming={isStreaming}
                            >
                                {text}
                            </SuncokretMessageText>
                        );
                    }

                    const toolData = toolPart(part);
                    if (toolData) {
                        if (isCompletedRecommendationPart(toolData)) {
                            return null;
                        }

                        if (!debug && !isToolApprovalRequested(toolData)) {
                            return null;
                        }

                        return (
                            <SuncokretToolPart
                                key={key}
                                addToolApprovalResponse={
                                    addToolApprovalResponse
                                }
                                debug={debug}
                                part={toolData}
                            />
                        );
                    }

                    return debug ? (
                        <pre
                            key={key}
                            className="max-h-40 overflow-auto rounded-sm bg-muted p-2 text-[11px]"
                        >
                            {debugJson(part)}
                        </pre>
                    ) : null;
                })}
                {showToolActivity ? (
                    <ChatMarker
                        // The answer pops in where the buttons were, again
                        // for each further answer.
                        key={answerPops ? `answered:${newAnswers}` : 'activity'}
                        className={cx(
                            styles.statusPill,
                            answerPops && gamePopClassName,
                        )}
                        data-tone={hasToolError ? 'sunflower' : undefined}
                        icon={
                            showToolSpinner ? (
                                <LoaderSpinner className="animate-spin motion-reduce:animate-none" />
                            ) : hasToolError ? (
                                <Warning />
                            ) : hasDeniedTool ? (
                                <Close />
                            ) : (
                                <AI />
                            )
                        }
                        role="status"
                    >
                        {toolActivitySummary({
                            isStreaming,
                            parts: passiveToolParts,
                        })}
                    </ChatMarker>
                ) : (
                    thinking.present && (
                        // In the flow while Suncokret thinks; leaving, out
                        // of the flow over where the answer starts. One
                        // pill from the first moment to the last.
                        <div
                            aria-hidden={thinkingLeaves || undefined}
                            className={
                                thinkingLeaves
                                    ? cx(
                                          'pointer-events-none absolute',
                                          gameFadeOutClassName,
                                      )
                                    : undefined
                            }
                        >
                            {thinkingIndicator}
                        </div>
                    )
                )}
                {debug && Boolean(message.metadata) && (
                    <details>
                        <summary className="cursor-pointer text-xs text-muted-foreground">
                            Metadata
                        </summary>
                        <pre className="mt-1 max-h-40 overflow-auto rounded-sm bg-muted p-2 text-[11px]">
                            {debugJson(message.metadata)}
                        </pre>
                    </details>
                )}
                {completedRecommendationParts.map(({ key, toolData }) => (
                    <div className="space-y-2" key={key}>
                        <SuncokretRecommendationChips
                            output={toolData.output ?? toolData.result}
                        />
                        {debug && (
                            <SuncokretToolPart
                                addToolApprovalResponse={
                                    addToolApprovalResponse
                                }
                                debug
                                part={toolData}
                            />
                        )}
                    </div>
                ))}
            </ChatBubble>
        </ChatMessageLayout>
    );
}
