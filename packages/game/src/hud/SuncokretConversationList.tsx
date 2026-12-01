'use client';

import { GameHistoryIcon } from '@gredice/ui/GameIcons';
import { LoaderSpinner } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { GameMedallion } from '../shared-ui/game-pieces/GamePieces';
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
    onSelect,
}: {
    conversations: SuncokretConversationSummary[];
    currentConversationId: string;
    error: string | null;
    loading: boolean;
    onSelect: (conversationId: string) => void;
}) {
    if (loading) {
        return (
            <div
                className={cx(
                    'grid flex-1 place-items-center',
                    styles.messages,
                )}
                role="status"
            >
                <LoaderSpinner className="size-5 animate-spin text-muted-foreground" />
                <span className="sr-only">Učitavanje razgovora</span>
            </div>
        );
    }

    if (error) {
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
            data-suncokret-conversations
        >
            <Stack spacing={2}>
                {conversations.map((conversation) => {
                    const selected = conversation.id === currentConversationId;
                    const title =
                        conversation.title?.trim() || 'Razgovor sa Suncokretom';

                    return (
                        <button
                            key={conversation.id}
                            type="button"
                            aria-current={selected ? 'true' : undefined}
                            onClick={() => onSelect(conversation.id)}
                            className={styles.conversation}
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
            </Stack>
        </div>
    );
}
