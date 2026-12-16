import {
    countWoodenSignMessageGraphemes,
    normalizeWoodenSignMessage,
    sanitizeWoodenSignDraft,
} from '@gredice/js/woodenSign';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useBlockMessage } from '../../hooks/useBlockMessage';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { WoodenSignPreview } from './WoodenSignPreview';

/**
 * The form around one sign. The dialog holds `saving`, so it can stay open
 * from the press on save until the result is known.
 */
export function WoodenSignEditor({
    blockId,
    initialMessage,
    onClose,
    onSavingChange,
    saving,
}: {
    blockId: string;
    initialMessage: string;
    onClose: () => void;
    onSavingChange: (saving: boolean) => void;
    saving: boolean;
}) {
    const [draft, setDraft] = useState(initialMessage);
    const updateMessage = useBlockMessage();
    const { track } = useGameAnalytics();
    const mountedRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            onSavingChange(false);
        };
    }, [onSavingChange]);

    const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving) {
            return;
        }

        // Text an input method was still composing is not reflowed yet.
        const sanitizedDraft = sanitizeWoodenSignDraft(draft);
        const message = normalizeWoodenSignMessage(sanitizedDraft);
        if ((initialMessage || null) === message) {
            onClose();
            return;
        }

        onSavingChange(true);
        try {
            await updateMessage.mutateAsync({
                blockId,
                message: sanitizedDraft,
            });
            track('game_wooden_sign_message_saved', {
                block_id: blockId,
                character_count:
                    countWoodenSignMessageGraphemes(sanitizedDraft),
                line_count: message?.split('\n').length ?? 0,
            });
            // Browser navigation may have opened another sign meanwhile.
            if (mountedRef.current) {
                onClose();
            }
        } catch (error) {
            console.error('Failed to save wooden sign message', error);
        } finally {
            if (mountedRef.current) {
                onSavingChange(false);
            }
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
                onChange={(nextDraft) => {
                    setDraft(nextDraft);
                    updateMessage.reset();
                }}
                saving={saving}
                value={draft}
            />
        </form>
    );
}
