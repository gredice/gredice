'use client';

import { GameHistoryIcon } from '@gredice/ui/GameIcons';
import { LoaderSpinner } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { gameMotionIndex, gameRiseInClassName } from '../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
} from '../shared-ui/game-pieces/GamePieces';
import styles from './SuncokretChat.module.css';

export type SuncokretConversationSummary = {
    id: string;
    title: string | null;
    model: string | null;
    gardenId: number | null;
    raisedBedId: number | null;
    createdAt: string;
    lastMessageAt: string | null;
};

const conversationDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'medium',
    timeStyle: 'short',
});

function formatConversationDate(value: string | null) {
    if (!value) {
        return '';
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? ''
        : conversationDateFormatter.format(date);
}

export function SuncokretConversationList({
    conversations,
    currentConversationId,
    error,
    loading,
    onLoadMore,
    onSelect,
}: {
    conversations: SuncokretConversationSummary[];
    currentConversationId: string;
    error: string | null;
    loading: boolean;
    onLoadMore?: () => void;
    onSelect: (conversationId: string) => void;
}) {
    if (loading && conversations.length === 0) {
        return (
            <div
                className={cx(
                    'grid flex-1 place-items-center',
                    styles.messages,
                )}
                role="status"
            >
                <LoaderSpinner className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
                <span className="sr-only">Učitavanje razgovora</span>
            </div>
        );
    }

    if (error && conversations.length === 0) {
        return (
            <div
                className={cx(
                    'grid flex-1 place-items-center px-6 text-center',
                    styles.messages,
                )}
            >
                <Typography
                    level="body2"
                    className="font-semibold text-red-700 dark:text-red-400"
                >
                    {error}
                </Typography>
            </div>
        );
    }

    if (conversations.length === 0) {
        return (
            <Stack
                alignItems="center"
                spacing={3}
                className={cx(
                    'flex-1 justify-center px-6 text-center',
                    styles.messages,
                )}
            >
                <GameMedallion size="lg">
                    <GameHistoryIcon />
                </GameMedallion>
                <Stack spacing={1} alignItems="center">
                    <Typography level="body2" className="font-extrabold">
                        Još nema razgovora
                    </Typography>
                    <Typography
                        level="body3"
                        className="font-semibold text-muted-foreground"
                    >
                        Započni novi razgovor i pronaći ćeš ga ovdje.
                    </Typography>
                </Stack>
            </Stack>
        );
    }

    return (
        <div
            className={cx('flex-1 overflow-y-auto p-3', styles.messages)}
            aria-busy={loading}
            data-suncokret-conversations
        >
            <Stack spacing={2}>
                {conversations.map((conversation, index) => {
                    const selected = conversation.id === currentConversationId;
                    const title =
                        conversation.title?.trim() || 'Razgovor sa Suncokretom';

                    return (
                        <button
                            key={conversation.id}
                            type="button"
                            disabled={loading}
                            aria-current={selected ? 'true' : undefined}
                            onClick={() => onSelect(conversation.id)}
                            // The first rows rise in one after another;
                            // the rest, and more loaded later, are there.
                            className={cx(
                                styles.conversation,
                                index < 8 && gameRiseInClassName,
                            )}
                            style={
                                index < 8 ? gameMotionIndex(index) : undefined
                            }
                        >
                            <span className="flex items-center gap-2.5">
                                <span
                                    className={cx(
                                        'size-2 shrink-0 rounded-full bg-muted-foreground/35',
                                        selected && 'bg-emerald-500',
                                    )}
                                />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-extrabold">
                                        {title}
                                    </span>
                                    <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">
                                        {formatConversationDate(
                                            conversation.lastMessageAt ??
                                                conversation.createdAt,
                                        )}
                                    </span>
                                </span>
                            </span>
                        </button>
                    );
                })}
                {error && (
                    <Typography
                        level="body2"
                        role="status"
                        className="text-center font-semibold text-red-700 dark:text-red-400"
                    >
                        {error}
                    </Typography>
                )}
                {onLoadMore && (
                    <GameCandyButton
                        size="sm"
                        tone="cream"
                        className="self-center"
                        disabled={loading}
                        onClick={onLoadMore}
                    >
                        {loading
                            ? 'Učitavanje razgovora'
                            : 'Učitaj još razgovora'}
                    </GameCandyButton>
                )}
            </Stack>
        </div>
    );
}
