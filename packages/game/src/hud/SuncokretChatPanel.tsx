'use client';
import { useChat } from '@ai-sdk/react';
import { getBrowserGrediceAppOrigin } from '@gredice/client';
import {
    ChatMarker,
    ChatMessageScroller,
    type ChatMessageScrollerItem,
} from '@gredice/ui/Chat';
import { GameHistoryIcon } from '@gredice/ui/GameIcons';
import { Add, ArrowLeft, Close, LoaderSpinner, Send } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
    DefaultChatTransport,
    lastAssistantMessageIsCompleteWithApprovalResponses,
    type UIMessage,
} from 'ai';
import Image from 'next/image';
import {
    type FormEvent,
    type ReactNode,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useGameFlags } from '../GameFlagsContext';
import {
    gameRiseInClassName,
    gameSwapClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
    gameToneClassName,
} from '../shared-ui/game-pieces/GamePieces';
import {
    photoAnalysisAttachment,
    restoreAnalysisAttachments,
} from './raisedBed/photoAnalysisChat';
import styles from './SuncokretChat.module.css';
import { SuncokretChatMessage } from './SuncokretChatMessage';
import type { SuncokretChatTarget } from './SuncokretChatProvider';
import {
    SuncokretConversationList,
    type SuncokretConversationSummary,
} from './SuncokretConversationList';
import { SuncokretMessageTimestamp } from './SuncokretMessageTimestamp';
import { SuncokretUsageButton } from './SuncokretUsageButton';
import {
    resolveSuncokretVisibleUsage,
    type SuncokretUsageStatus,
    suncokretContextSuggestions,
} from './suncokretChatContext';
import { invalidateSuncokretMutationQueries } from './suncokretChatQueryInvalidation';
import { groupSuncokretMessageTimestamps } from './suncokretChatTimestamps';
import {
    debugJson,
    formatRetryAt,
    messageTextContent,
    parseConversationDetailPayload,
    parseConversationListPayload,
    randomChatId,
    seedMessages,
    suncokretChatItemIds,
    suncokretFlagParams,
    suncokretThinkingItemId,
} from './suncokretChatUtils';

type SuncokretLimit = {
    retryAt: string;
    blockedReason: string | null;
    trialChatDaysUsed: number;
    trialChatDaysLimit: number;
};

type SuncokretStatus = {
    enabled: boolean;
    debugEnabled?: boolean;
    model: { id: string; label: string } | null;
    limit: SuncokretLimit;
    usage: SuncokretUsageStatus;
};

type SuncokretModel = {
    id: string;
    label: string;
};

type ConversationContext = Pick<
    SuncokretChatTarget,
    'gardenId' | 'raisedBedId' | 'positionIndex' | 'uiContext'
>;

/**
 * The chat items that joined one or two at a time while the chat was in
 * view: a question, and the reply that shows Suncokret thinking until its
 * answer takes over. A restored or switched conversation arrives with the
 * chat coming into view, or all at once, so its items are not fresh.
 *
 * `fresh` items rise in. They stop being fresh once the chat leaves view
 * (closed, or showing its history), so coming back does not play them
 * again. `wrapped` items keep the element the entrance sits on, so losing
 * the entrance does not remount a message.
 */
function useFreshItemIds(ids: readonly string[], inView: boolean) {
    const [known, setKnown] = useState<ReadonlySet<string>>(() => new Set(ids));
    const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
    const [wrapped, setWrapped] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    // Whether the chat was in view before this render: what comes along
    // with the chat coming into view was not seen arriving.
    const [wasInView, setWasInView] = useState(inView);
    if (wasInView !== inView) {
        setWasInView(inView);
    }
    // As sets, so a repeated id cannot look like a change on every render.
    const current = new Set(ids);
    const added = [...current].filter((id) => !known.has(id));
    if (added.length > 0 || known.size + added.length !== current.size) {
        setKnown(current);
        const arrived = inView && wasInView && added.length <= 2 ? added : [];
        setWrapped(
            new Set([
                ...[...wrapped].filter((id) => current.has(id)),
                ...arrived,
            ]),
        );
        if (arrived.length > 0) {
            setFresh(new Set([...fresh, ...arrived]));
        } else if (added.length > 2) {
            setFresh(new Set());
        }
    }
    if (!inView && fresh.size > 0) {
        setFresh(new Set());
    }
    return { fresh, wrapped };
}

export function SuncokretChatPanel({
    open,
    target,
    onClose,
    conversationId,
    openRequest = 0,
    preparation,
    seedActions,
    renderPanel,
}: {
    open: boolean;
    target: SuncokretChatTarget;
    onClose?: () => void;
    conversationId?: string;
    openRequest?: number;
    preparation?: ReactNode;
    seedActions?: ReactNode;
    renderPanel?: (panel: ReactNode) => ReactNode;
}) {
    const queryClient = useQueryClient();
    const flags = useGameFlags();
    const debug = Boolean(flags.enableSuncokretDebugFlag);
    const [restored, setRestored] = useState(!conversationId);
    const [restoreError, setRestoreError] = useState(false);
    const [restoreAttempt, setRestoreAttempt] = useState(0);
    const [input, setInput] = useState('');
    const [statusInfo, setStatusInfo] = useState<SuncokretStatus | null>(null);
    const [models, setModels] = useState<SuncokretModel[]>([]);
    const [modelId, setModelId] = useState<string | null>(null);
    const [activeConversationId, setActiveConversationId] = useState(
        () => conversationId ?? randomChatId(),
    );
    const [activeConversationTitle, setActiveConversationTitle] = useState<
        string | null
    >(null);
    const [savedContext, setSavedContext] = useState<{
        sourceKey: string;
        context: ConversationContext;
    } | null>(null);
    const [chatView, setChatView] = useState<'chat' | 'conversations'>('chat');
    // The view that first shows is simply there; a switch slides in.
    const [shownChatView, setShownChatView] = useState(chatView);
    const [chatViewSwitched, setChatViewSwitched] = useState(false);
    if (shownChatView !== chatView) {
        setShownChatView(chatView);
        setChatViewSwitched(true);
    }
    const [conversations, setConversations] = useState<
        SuncokretConversationSummary[]
    >([]);
    const [conversationsCursor, setConversationsCursor] = useState<
        string | null
    >(null);
    const [conversationsLoading, setConversationsLoading] = useState(false);
    const [conversationsError, setConversationsError] = useState<string | null>(
        null,
    );
    const chatSessionId = useMemo(randomChatId, []);
    const apiOrigin = getBrowserGrediceAppOrigin('api');
    const featureFlags = useMemo(
        () => ({
            enableSuncokretDebugFlag: debug,
        }),
        [debug],
    );
    const featureFlagQuery = useMemo(
        () => suncokretFlagParams({ debug }),
        [debug],
    );
    const statusQuery = useMemo(() => {
        const params = new URLSearchParams(featureFlagQuery);
        if (debug && modelId) {
            params.set('modelId', modelId);
        }
        return params.toString();
    }, [debug, featureFlagQuery, modelId]);
    const { seed, conversationLabel } = target;
    const contextKey = JSON.stringify([
        target.gardenId,
        target.raisedBedId,
        target.positionIndex,
        target.uiContext,
        seed?.id,
    ]);
    const {
        gardenId,
        positionIndex,
        raisedBedId: contextRaisedBedId,
        uiContext,
    } = savedContext?.sourceKey === contextKey ? savedContext.context : target;
    const appliedSeedIdRef = useRef<string | null>(null);
    const requestContextRef = useRef({
        conversationId: activeConversationId,
        debug,
        featureFlags,
        gardenId,
        modelId,
        positionIndex,
        raisedBedId: contextRaisedBedId,
        uiContext,
    });
    const requestRaisedBedIdRef = useRef(contextRaisedBedId);
    requestContextRef.current = {
        conversationId: activeConversationId,
        debug,
        featureFlags,
        gardenId,
        modelId,
        positionIndex,
        raisedBedId: contextRaisedBedId,
        uiContext,
    };

    const transport = useMemo(
        () =>
            new DefaultChatTransport({
                api: `${apiOrigin}/api/ai/suncokret/chat`,
                credentials: 'include',
                prepareSendMessagesRequest: ({ id, messages }) => {
                    const requestContext = requestContextRef.current;
                    requestRaisedBedIdRef.current = requestContext.raisedBedId;
                    return {
                        body: {
                            id,
                            conversationId: requestContext.conversationId,
                            messages,
                            gardenId: requestContext.gardenId,
                            raisedBedId: requestContext.raisedBedId,
                            positionIndex: requestContext.positionIndex,
                            modelId: requestContext.modelId,
                            uiContext: requestContext.uiContext,
                            debug: requestContext.debug,
                            featureFlags: requestContext.featureFlags,
                        },
                        credentials: 'include',
                    };
                },
            }),
        [apiOrigin],
    );

    const {
        addToolApprovalResponse,
        clearError,
        error,
        messages,
        sendMessage,
        setMessages,
        status,
        stop,
    } = useChat({
        id: chatSessionId,
        messages: seed ? seedMessages(seed) : [],
        transport,
        experimental_throttle: 80,
        onFinish: ({ message }) => {
            void invalidateSuncokretMutationQueries({
                fallbackRaisedBedId: requestRaisedBedIdRef.current,
                message,
                queryClient,
            });
        },
        sendAutomaticallyWhen:
            lastAssistantMessageIsCompleteWithApprovalResponses,
    });

    const [previousOpenRequest, setPreviousOpenRequest] = useState(openRequest);
    const openRequestRef = useRef(openRequest);
    openRequestRef.current = openRequest;
    if (previousOpenRequest !== openRequest) {
        setPreviousOpenRequest(openRequest);
        if (conversationId) {
            setChatView('chat');
            if (activeConversationId !== conversationId) {
                setActiveConversationId(conversationId);
                setActiveConversationTitle(seed?.title ?? null);
                setSavedContext(null);
                setInput('');
                setRestored(false);
            }
        }
    }

    const loading = status === 'submitted' || status === 'streaming';

    useEffect(() => {
        if (!open || status !== 'ready') {
            return;
        }

        let cancelled = false;
        void fetch(`${apiOrigin}/api/ai/suncokret/status?${statusQuery}`, {
            credentials: 'include',
        })
            .then((response) => response.json() as Promise<SuncokretStatus>)
            .then((nextStatus) => {
                if (cancelled) return;
                setStatusInfo(nextStatus);
                setModelId((current) =>
                    debug ? (current ?? nextStatus.model?.id ?? null) : null,
                );
            })
            .catch(() => {
                if (!cancelled) {
                    setStatusInfo(null);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [apiOrigin, debug, open, status, statusQuery]);

    useEffect(() => {
        if (!debug) {
            setModels([]);
            setModelId(null);
            return;
        }
        if (!open) {
            return;
        }

        let cancelled = false;
        void fetch(`${apiOrigin}/api/ai/suncokret/models?${featureFlagQuery}`, {
            credentials: 'include',
        })
            .then(
                (response) =>
                    response.json() as Promise<{ models?: SuncokretModel[] }>,
            )
            .then((modelPayload) => {
                if (!cancelled) {
                    setModels(modelPayload.models ?? []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setModels([]);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [apiOrigin, debug, featureFlagQuery, open]);

    useEffect(() => {
        if (
            conversationId ||
            !open ||
            !seed ||
            appliedSeedIdRef.current === seed.id
        ) {
            return;
        }

        appliedSeedIdRef.current = seed.id;
        setSavedContext(null);
        clearError();
        setInput('');
        setMessages(seedMessages(seed));
        setActiveConversationId(randomChatId());
        setActiveConversationTitle(seed.title ?? null);
        setChatView('chat');
    }, [clearError, conversationId, open, seed, setMessages]);

    // Restore before allowing any writes. Only a 404 means this review has no chat yet.
    // biome-ignore lint/correctness/useExhaustiveDependencies: retry explicitly reloads the saved conversation.
    useEffect(() => {
        if (!open || !conversationId || restored) return;
        const controller = new AbortController();
        setRestoreError(false);
        // An explicit review open can replace a conversation that is still streaming.
        void stop()
            .then(() =>
                fetch(
                    `${apiOrigin}/api/ai/suncokret/conversations/${encodeURIComponent(conversationId)}?${featureFlagQuery}`,
                    { credentials: 'include', signal: controller.signal },
                ),
            )
            .then(async (response) => {
                if (response.status === 404) return null;
                if (!response.ok)
                    throw new Error('Conversation request failed');
                const conversation = parseConversationDetailPayload(
                    await response.json(),
                );
                if (!conversation || conversation.id !== conversationId)
                    throw new Error('Invalid conversation response');
                return conversation;
            })
            .then((conversation) => {
                if (controller.signal.aborted) return;
                if (conversation) {
                    // A request blocked before its first message can leave an empty record.
                    setMessages(
                        conversation.messages.length
                            ? restoreAnalysisAttachments(
                                  conversation.messages,
                                  seed,
                              )
                            : seed
                              ? seedMessages(seed)
                              : [],
                    );
                    setActiveConversationTitle(conversation.title);
                } else {
                    setMessages(seed ? seedMessages(seed) : []);
                }
                clearError();
                setRestored(true);
            })
            .catch(() => {
                if (!controller.signal.aborted) setRestoreError(true);
            });
        return () => controller.abort();
    }, [
        apiOrigin,
        conversationId,
        featureFlagQuery,
        open,
        restored,
        restoreAttempt,
        setMessages,
    ]);

    const loadConversationPage = async (cursor?: string) => {
        if (loading || preparation || !restored || conversationsLoading) {
            return;
        }

        const requestedAt = openRequestRef.current;
        if (cursor === undefined) {
            setConversations([]);
            setConversationsCursor(null);
            setChatView('conversations');
        }
        setConversationsLoading(true);
        setConversationsError(null);

        try {
            const query = new URLSearchParams(featureFlagQuery);
            if (cursor) query.set('cursor', cursor);
            const response = await fetch(
                `${apiOrigin}/api/ai/suncokret/conversations?${query}`,
                { credentials: 'include' },
            );
            if (!response.ok) {
                throw new Error('Conversation list request failed');
            }

            const payload: unknown = await response.json();
            const page = parseConversationListPayload(payload);
            if (!page || (cursor !== undefined && page.nextCursor === cursor)) {
                throw new Error('Invalid conversation list response');
            }

            if (requestedAt !== openRequestRef.current) return;
            setConversations((existing) => {
                if (!cursor) return page.items;
                const seen = new Set(
                    existing.map((conversation) => conversation.id),
                );
                return [
                    ...existing,
                    ...page.items.filter(
                        (conversation) => !seen.has(conversation.id),
                    ),
                ];
            });
            setConversationsCursor(page.nextCursor);
        } catch {
            if (requestedAt === openRequestRef.current) {
                setConversationsError(
                    'Razgovori se trenutno ne mogu učitati. Pokušaj ponovno.',
                );
            }
        } finally {
            setConversationsLoading(false);
        }
    };

    const selectConversation = async (conversationId: string) => {
        const requestedAt = openRequestRef.current;
        if (loading || preparation || !restored) {
            return;
        }

        setConversationsLoading(true);
        setConversationsError(null);

        try {
            const response = await fetch(
                `${apiOrigin}/api/ai/suncokret/conversations/${encodeURIComponent(conversationId)}?${featureFlagQuery}`,
                { credentials: 'include' },
            );
            if (!response.ok) {
                throw new Error('Conversation request failed');
            }

            const payload: unknown = await response.json();
            const conversation = parseConversationDetailPayload(payload);
            if (requestedAt !== openRequestRef.current) return;
            if (!conversation) {
                throw new Error('Invalid conversation response');
            }

            clearError();
            setInput('');
            setMessages(
                restoreAnalysisAttachments(conversation.messages, seed),
            );
            setActiveConversationId(conversation.id);
            setActiveConversationTitle(conversation.title);
            const photo = conversation.messages
                .map((message) => photoAnalysisAttachment(message.metadata))
                .find(Boolean);
            setSavedContext({
                sourceKey: contextKey,
                context: {
                    gardenId: conversation.gardenId,
                    raisedBedId: conversation.raisedBedId,
                    positionIndex: photo?.positionIndex ?? null,
                    uiContext:
                        photo?.positionIndex !== undefined
                            ? { surface: 'plant-details', tab: 'diary' }
                            : {
                                  surface: conversation.raisedBedId
                                      ? 'raised-bed'
                                      : 'garden',
                              },
                },
            });
            if (
                debug &&
                conversation.model &&
                models.some((model) => model.id === conversation.model)
            ) {
                setModelId(conversation.model);
            }
            setChatView('chat');
        } catch {
            setConversationsError(
                'Razgovor se trenutno ne može otvoriti. Pokušaj ponovno.',
            );
        } finally {
            setConversationsLoading(false);
        }
    };

    const startFreshConversation = () => {
        if (loading || preparation || !restored) {
            return;
        }

        clearError();
        setInput('');
        setMessages([]);
        setActiveConversationId(randomChatId());
        setActiveConversationTitle(null);
        setSavedContext(null);
        setChatView('chat');
    };

    const sendPrompt = (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || loading || !restored || blocked || preparation) {
            return;
        }
        setInput('');
        void sendMessage({
            text: trimmed,
            metadata: { createdAt: new Date().toISOString() },
        });
    };

    const onSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        sendPrompt(input);
    };

    const limit = statusInfo?.limit;
    const lastMessage = messages.at(-1);
    const pendingAssistantMessage =
        loading && lastMessage?.role === 'assistant' ? lastMessage : undefined;
    // Until the answer's message arrives, its slot already shows Suncokret
    // thinking: the message takes that slot over in place.
    const showThinkingSlot = loading && !pendingAssistantMessage;
    const thinkingItemId = suncokretThinkingItemId(messages);
    // Loading that ends with no answer (an error, a stop) fades the slot
    // out, unless the chat meanwhile shows another conversation.
    const [shownThinkingItemId, setShownThinkingItemId] = useState(
        showThinkingSlot ? thinkingItemId : null,
    );
    if (showThinkingSlot && shownThinkingItemId !== thinkingItemId) {
        setShownThinkingItemId(thinkingItemId);
    }
    const thinkingSlot = useGamePresence(showThinkingSlot);
    // The answer's place, empty until its message arrives.
    const thinkingPlaceholder: UIMessage = {
        id: thinkingItemId,
        role: 'assistant',
        parts: [],
    };
    const thinkingSlotLeaving =
        thinkingSlot.exiting &&
        lastMessage?.role !== 'assistant' &&
        shownThinkingItemId === thinkingItemId;
    const thinkingIndicator = (
        <ChatMarker
            className={styles.statusPill}
            icon={
                <LoaderSpinner className="animate-spin motion-reduce:animate-none" />
            }
            role="status"
        >
            <span className="chat-shimmer">Suncokret razmišlja...</span>
        </ChatMarker>
    );
    const visibleUsage = resolveSuncokretVisibleUsage({
        streamingText: messageTextContent(
            status === 'streaming' ? pendingAssistantMessage : undefined,
        ),
        usage: statusInfo?.usage,
    });
    const dailyUsageExhausted = Boolean(
        visibleUsage && visibleUsage.day.remainingPercent <= 0,
    );
    const weeklyUsageExhausted = Boolean(
        visibleUsage && visibleUsage.week.remainingPercent <= 0,
    );
    const blocked = Boolean(
        limit?.blockedReason || dailyUsageExhausted || weeklyUsageExhausted,
    );
    const contextSuggestions =
        (messages.some((message) => message.id === `${seed?.id}-0`)
            ? seed?.suggestions
            : undefined) ?? suncokretContextSuggestions(uiContext);
    // A seeded thread already shows the analysis, so the empty-state prompts
    // are offered under it until the first question is asked.
    const showSeededSuggestions =
        chatView === 'chat' &&
        !loading &&
        !preparation &&
        restored &&
        messages.length > 0 &&
        messages.every((message) => message.role !== 'user');
    const isPhotoConversation =
        Boolean(preparation) ||
        messages.some((message) => photoAnalysisAttachment(message.metadata));
    const hasUserMessages = messages.some((message) => message.role === 'user');
    // The first prompt is the suggested one, in sunflower; the rest are cream.
    const suggestionButtons = contextSuggestions.map((suggestion, index) => (
        <GameCandyButton
            key={suggestion.prompt}
            fullWidth
            size="sm"
            tone={index === 0 ? 'sunflower' : 'cream'}
            className="whitespace-normal py-1.5 text-center leading-snug"
            disabled={loading || blocked || !restored || Boolean(preparation)}
            onClick={() => sendPrompt(suggestion.prompt)}
        >
            {suggestion.label}
        </GameCandyButton>
    ));

    const messageItemIds = suncokretChatItemIds(messages);
    const baseScrollerItems: ChatMessageScrollerItem[] = [
        ...(preparation
            ? [
                  {
                      id: 'suncokret-preparation',
                      scrollAnchor: true,
                      content: preparation,
                  },
              ]
            : []),
        ...[
            ...groupSuncokretMessageTimestamps(messages, seed).map(
                ({ message, timestamp }, index) => ({
                    id: messageItemIds[index] ?? message.id,
                    message,
                    timestamp,
                    thinking: message === pendingAssistantMessage,
                    leaving: false,
                }),
            ),
            ...(showThinkingSlot || thinkingSlotLeaving
                ? [
                      {
                          id: thinkingItemId,
                          message: thinkingPlaceholder,
                          timestamp: undefined,
                          thinking: true,
                          leaving: thinkingSlotLeaving,
                      },
                  ]
                : []),
        ].map(({ id, message, timestamp, thinking, leaving }) => ({
            id,
            scrollAnchor:
                message.role === 'user' ||
                Boolean(photoAnalysisAttachment(message.metadata)),
            // The same shape while thinking and once answered, so the
            // answer keeps the message the thinking pill was in.
            content: (
                <>
                    {timestamp && (
                        <SuncokretMessageTimestamp timestamp={timestamp} />
                    )}
                    <SuncokretChatMessage
                        addToolApprovalResponse={addToolApprovalResponse}
                        debug={debug}
                        isStreaming={thinking}
                        leaving={leaving}
                        message={message}
                        thinking={thinking}
                        thinkingIndicator={
                            message.role === 'assistant'
                                ? thinkingIndicator
                                : undefined
                        }
                        actions={
                            message.id === `${seed?.id}-0` &&
                            activeConversationId === conversationId
                                ? seedActions
                                : undefined
                        }
                    />
                </>
            ),
        })),
        ...(showSeededSuggestions
            ? [
                  {
                      id: 'suncokret-seed-suggestions',
                      content: (
                          <Stack spacing={2} className="w-full px-3">
                              <Typography
                                  level="body3"
                                  className="font-semibold text-muted-foreground"
                              >
                                  Nastavi razgovor jednim od prijedloga ili
                                  pitaj svoje pitanje.
                              </Typography>
                              {suggestionButtons}
                          </Stack>
                      ),
                  },
              ]
            : []),
    ];
    const freshItems = useFreshItemIds(
        baseScrollerItems.map((item) => item.id),
        // A conversation still being restored is not in view yet.
        open && chatView === 'chat' && restored,
    );
    // Messages that arrive while the chat is in view rise in; a restored
    // or switched conversation is simply there.
    const scrollerItems = baseScrollerItems.map((item) => {
        if (!freshItems.wrapped.has(item.id)) return item;
        const fresh = freshItems.fresh.has(item.id);
        return {
            ...item,
            content: (
                <div
                    className={fresh ? gameRiseInClassName : undefined}
                    data-suncokret-fresh={fresh ? '' : undefined}
                >
                    {item.content}
                </div>
            ),
        };
    });

    const panel = (
        <div
            aria-label="Razgovor sa Suncokretom"
            className={cx(
                gameCardClassName,
                styles.chatPanel,
                'flex h-[min(680px,calc(100dvh-var(--game-safe-area-top,0px)-var(--game-safe-area-bottom,0px)-1rem))] w-full max-w-[440px] flex-col overflow-hidden md:h-[min(720px,calc(100dvh-var(--game-safe-area-top,0px)-var(--game-safe-area-bottom,0px)-5rem))]',
            )}
            data-suncokret-chat
            role="dialog"
        >
            <Row
                justifyContent="space-between"
                className="gap-2 px-3 pt-3 pb-2.5"
            >
                <Row spacing={2.5} className="min-w-0">
                    <GameMedallion tone="sunflower" size="md">
                        <Image
                            src={sunflowerMascotArtwork}
                            alt=""
                            width={44}
                            height={44}
                            className={styles.mascotArt}
                        />
                    </GameMedallion>
                    <Stack spacing={0} className="min-w-0">
                        <span className="flex items-center gap-1.5 text-base font-extrabold leading-tight">
                            {chatView === 'chat' && (
                                <span
                                    aria-hidden="true"
                                    className="inline-block size-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_2px_rgb(16_185_129/0.25)]"
                                />
                            )}
                            Suncokret
                        </span>
                        <Typography
                            level="body3"
                            className="font-semibold text-muted-foreground"
                            noWrap
                        >
                            {chatView === 'conversations'
                                ? 'Prijašnji razgovori'
                                : (activeConversationTitle ??
                                  `Razgovor za ${conversationLabel}`)}
                        </Typography>
                    </Stack>
                </Row>
                <Row spacing={1.5} className="shrink-0">
                    {chatView === 'conversations' ? (
                        <GameMedallionButton
                            label="Natrag na razgovor"
                            size="sm"
                            disabled={conversationsLoading}
                            onClick={() => setChatView('chat')}
                            icon={
                                <ArrowLeft className={styles.medallionGlyph} />
                            }
                        />
                    ) : (
                        <GameMedallionButton
                            label="Prijašnji razgovori"
                            size="sm"
                            disabled={
                                loading || Boolean(preparation) || !restored
                            }
                            onClick={() => {
                                void loadConversationPage();
                            }}
                            icon={<GameHistoryIcon />}
                        />
                    )}
                    <GameMedallionButton
                        label="Novi razgovor"
                        size="sm"
                        disabled={loading || Boolean(preparation) || !restored}
                        onClick={startFreshConversation}
                        icon={<Add className={styles.medallionGlyph} />}
                    />
                    {chatView === 'chat' && debug && models.length > 1 && (
                        <select
                            aria-label="AI model"
                            data-suncokret-model-picker
                            value={modelId ?? ''}
                            onChange={(event) =>
                                setModelId(event.target.value || null)
                            }
                            className={cx(
                                styles.select,
                                'h-9 max-w-32 px-2.5 text-xs',
                            )}
                        >
                            {models.map((model) => (
                                <option key={model.id} value={model.id}>
                                    {model.label}
                                </option>
                            ))}
                        </select>
                    )}
                    {onClose && (
                        <GameMedallionButton
                            label="Zatvori"
                            size="sm"
                            onClick={onClose}
                            icon={<Close className={styles.medallionGlyph} />}
                        />
                    )}
                </Row>
            </Row>

            {/* Switching between the chat and its history slides the
                next view in from its side. */}
            <div
                className={cx(
                    'flex min-h-0 flex-1 flex-col',
                    chatViewSwitched && gameSwapClassName,
                )}
                data-motion-direction={
                    chatView === 'chat' ? 'backward' : undefined
                }
                key={chatView}
            >
                {chatView === 'conversations' ? (
                    <SuncokretConversationList
                        conversations={conversations}
                        currentConversationId={activeConversationId}
                        error={conversationsError}
                        loading={conversationsLoading}
                        onLoadMore={
                            conversationsCursor
                                ? () => {
                                      void loadConversationPage(
                                          conversationsCursor,
                                      );
                                  }
                                : undefined
                        }
                        onSelect={(conversationId) => {
                            void selectConversation(conversationId);
                        }}
                    />
                ) : (
                    <>
                        <ChatMessageScroller
                            ariaBusy={loading}
                            ariaLabel="Poruke sa Suncokretom"
                            autoScroll={!isPhotoConversation || hasUserMessages}
                            className={cx('flex-1', styles.messages)}
                            defaultScrollPosition={
                                isPhotoConversation
                                    ? hasUserMessages
                                        ? 'last-anchor'
                                        : 'start'
                                    : 'end'
                            }
                            emptyContent={
                                <Stack
                                    alignItems="center"
                                    spacing={4}
                                    className="w-full px-3 text-center"
                                >
                                    <GameMedallion tone="sunflower" size="xl">
                                        <Image
                                            src={sunflowerMascotArtwork}
                                            alt=""
                                            width={64}
                                            height={64}
                                            className={styles.mascotArt}
                                        />
                                    </GameMedallion>
                                    <Stack spacing={1} alignItems="center">
                                        <Typography
                                            level="h6"
                                            className="font-extrabold"
                                        >
                                            Kako ti mogu pomoći?
                                        </Typography>
                                        <Typography
                                            level="body3"
                                            className="max-w-72 font-semibold text-muted-foreground"
                                        >
                                            Pitaj me o stanju vrta, sadnji ili
                                            radnjama koje slijede.
                                        </Typography>
                                    </Stack>
                                    <Stack spacing={2} className="w-full">
                                        {suggestionButtons}
                                    </Stack>
                                </Stack>
                            }
                            items={scrollerItems}
                        />

                        <Stack spacing={2} className="p-3">
                            {!restored &&
                                (restoreError ? (
                                    <div
                                        role="alert"
                                        className="flex flex-wrap items-center gap-2 text-sm font-semibold text-destructive"
                                    >
                                        Razgovor se trenutno ne može učitati.
                                        <GameCandyButton
                                            size="sm"
                                            tone="cream"
                                            onClick={() =>
                                                setRestoreAttempt(
                                                    (attempt) => attempt + 1,
                                                )
                                            }
                                        >
                                            Pokušaj ponovno
                                        </GameCandyButton>
                                    </div>
                                ) : (
                                    <Typography
                                        level="body3"
                                        role="status"
                                        className="font-semibold"
                                    >
                                        Učitavanje razgovora...
                                    </Typography>
                                ))}
                            {blocked && (
                                <div
                                    className={cx(
                                        gameToneClassName,
                                        'rounded-2xl border-2 border-(--tone) border-b-4 border-b-(--tone-rim) bg-[#fff4c2] px-3 py-2 text-xs font-bold text-(--tone-surface-ink) dark:bg-(--tone-surface)',
                                    )}
                                    data-tone="sunflower"
                                >
                                    {weeklyUsageExhausted
                                        ? 'Tjedni limit je iskorišten.'
                                        : 'Limit za zadnja 24 sata je iskorišten.'}{' '}
                                    Nastavak je moguć{' '}
                                    {formatRetryAt(limit?.retryAt)}.
                                </div>
                            )}
                            {error && (
                                <div
                                    className={cx(
                                        gameToneClassName,
                                        'rounded-2xl border-2 border-[#f5a59d] border-b-4 border-b-[#d93224] bg-(--tone-surface) px-3 py-2 text-xs font-bold text-(--tone-surface-ink) dark:border-[#f23b2c]/60 dark:border-b-[#d93224]',
                                    )}
                                    data-tone="ripe"
                                >
                                    {error.message}
                                </div>
                            )}
                            <form
                                onSubmit={onSubmit}
                                className={styles.composer}
                            >
                                <textarea
                                    aria-label="Pitaj Suncokret"
                                    value={input}
                                    disabled={
                                        loading ||
                                        blocked ||
                                        !restored ||
                                        Boolean(preparation)
                                    }
                                    onChange={(event) =>
                                        setInput(event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                        if (
                                            event.key === 'Enter' &&
                                            !event.shiftKey
                                        ) {
                                            event.preventDefault();
                                            sendPrompt(input);
                                        }
                                    }}
                                    className="min-h-10 max-h-28 min-w-0 flex-1 resize-none border-0 bg-transparent px-2.5 py-2.5 text-sm font-medium leading-5 outline-hidden placeholder:font-semibold placeholder:text-muted-foreground disabled:cursor-not-allowed"
                                    placeholder="Pitaj Suncokret..."
                                    rows={1}
                                />
                                <Row spacing={1.5} className="shrink-0">
                                    {visibleUsage && (
                                        <SuncokretUsageButton
                                            day={visibleUsage.day}
                                            week={visibleUsage.week}
                                        />
                                    )}
                                    <GameCandyButton
                                        aria-label={
                                            loading
                                                ? 'Suncokret odgovara'
                                                : 'Pošalji'
                                        }
                                        title={
                                            loading
                                                ? 'Suncokret odgovara'
                                                : 'Pošalji'
                                        }
                                        type="submit"
                                        tone="grass"
                                        size="sm"
                                        disabled={
                                            loading ||
                                            blocked ||
                                            !restored ||
                                            Boolean(preparation) ||
                                            input.trim().length === 0
                                        }
                                        className="size-10 shrink-0 px-0"
                                    >
                                        {loading ? (
                                            <LoaderSpinner className="size-4 animate-spin motion-reduce:animate-none" />
                                        ) : (
                                            <Send className="size-[1.125rem]" />
                                        )}
                                    </GameCandyButton>
                                </Row>
                            </form>
                            {debug && statusInfo && (
                                <details className="text-xs text-muted-foreground">
                                    <summary className="cursor-pointer">
                                        Debug
                                    </summary>
                                    <pre className="mt-1 max-h-36 overflow-auto rounded-sm bg-muted p-2">
                                        {debugJson(statusInfo)}
                                    </pre>
                                </details>
                            )}
                        </Stack>
                    </>
                )}
            </div>
        </div>
    );
    return renderPanel ? renderPanel(panel) : panel;
}
