'use client';

import {
    countWoodenSignMessageGraphemes,
    normalizeWoodenSignMessage,
    sanitizeWoodenSignDraft,
    woodenSignBlockName,
} from '@gredice/js/woodenSign';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useBlockMessage } from '../hooks/useBlockMessage';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { GameModal } from '../shared-ui/game-modal';
import { GameNotice } from '../shared-ui/game-pieces/GameNotice';
import { WoodenSignPlaceholder, WoodenSignPreview } from './WoodenSignPreview';

function WoodenSignEditor({
    blockId,
    initialMessage,
    onClose,
}: {
    blockId: string;
    initialMessage: string;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState(initialMessage);
    const updateMessage = useBlockMessage();
    const { track } = useGameAnalytics();
    const characterCount = countWoodenSignMessageGraphemes(draft);

    const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (updateMessage.isPending) {
            return;
        }

        const message = normalizeWoodenSignMessage(draft);
        if ((initialMessage || null) === message) {
            onClose();
            return;
        }

        try {
            await updateMessage.mutateAsync({ blockId, message: draft });
            track('game_wooden_sign_message_saved', {
                block_id: blockId,
                character_count: characterCount,
                line_count: message?.split('\n').length ?? 0,
            });
            onClose();
        } catch (error) {
            console.error('Failed to save wooden sign message', error);
        }
    };

    const errorMessage =
        updateMessage.error instanceof Error
            ? updateMessage.error.message
            : null;

    return (
        <form onSubmit={handleSubmit}>
            {/* Above the sign, where an open keyboard does not cover it. */}
            {errorMessage ? (
                <GameNotice className="mb-2" role="alert" tone="ripe">
                    {errorMessage}
                </GameNotice>
            ) : null}
            <WoodenSignPreview
                onCancel={onClose}
                onChange={(event) => {
                    setDraft(sanitizeWoodenSignDraft(event.target.value));
                    updateMessage.reset();
                }}
                saving={updateMessage.isPending}
                value={draft}
            />
        </form>
    );
}

export function WoodenSignPanel({
    woodenSignParam,
    onClose,
}: {
    woodenSignParam: string | null;
    onClose: () => void;
}) {
    const { data: garden, isLoading } = useCurrentGarden();
    // The sign keeps its inscription while the closed dialog fades out.
    const [shownSignId, setShownSignId] = useState(woodenSignParam);
    if (woodenSignParam && woodenSignParam !== shownSignId) {
        setShownSignId(woodenSignParam);
    }
    const block = garden?.stacks
        .flatMap((stack) => stack.blocks)
        .find((candidate) => candidate.id === shownSignId);
    const isOpen = Boolean(woodenSignParam);

    useEffect(() => {
        if (
            woodenSignParam &&
            garden &&
            !isLoading &&
            (!block || block.name !== woodenSignBlockName)
        ) {
            onClose();
        }
    }, [block, garden, isLoading, onClose, woodenSignParam]);

    return (
        <GameModal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title="Uredi drveni natpis"
            description="Upiši tekst koji će se prikazati na drvenom natpisu u vrtu."
            frameless
        >
            {block?.name === woodenSignBlockName ? (
                <WoodenSignEditor
                    key={block.id}
                    blockId={block.id}
                    initialMessage={block.message ?? ''}
                    onClose={onClose}
                />
            ) : (
                <WoodenSignPlaceholder onCancel={onClose} />
            )}
        </GameModal>
    );
}
