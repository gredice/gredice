'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { holdBlockInteractions } from '../controls/blockInteractionSuppression';
import { useGamePresence } from '../shared-ui/game-motion';
import { useGameState, useGameStateStore } from '../useGameState';
import { BlockMoveCarryBubble } from './BlockMoveCarryBubble';
import { BlockOptionsPopupLayer } from './BlockOptionsPopupLayer';
import { BlockRemovalExit } from './BlockRemovalExit';
import { BlockExpandPreviewLayer } from './expand/BlockExpandPreviewLayer';
import { useBlockEditingAutoClose } from './useBlockEditingAutoClose';

/**
 * The in-scene part of block editing, mounted inside the Canvas: the options
 * pop-up (kept mounted while a move it started is running, and for its
 * exit after it closes), the carry hint
 * and the Expand preview. It also closes editing when its context goes away.
 *
 * While it is mounted a hold-release may open the pop-up (a hidden HUD does
 * not mount it). While Expand is open, block taps and clicks are suppressed:
 * Expand owns canvas taps (D6), so a corner tap on a gate or a garden box
 * must not also toggle or open it.
 */
export function BlockOptionsScene() {
    useBlockEditingAutoClose();
    const store = useGameStateStore();
    const mode = useGameState((state) => state.blockEditing?.mode ?? null);
    // The pop-up stays mounted for its exit after editing closes.
    const popup = useGamePresence(mode === 'menu' || mode === 'moving');
    // A slow renderer may draw its next frame after the DOM exit has
    // finished. Let the scene's own spring retire the preview.
    const [previewMounted, setPreviewMounted] = useState(mode === 'expand');
    if (mode === 'expand' && !previewMounted) setPreviewMounted(true);
    const clearPreview = useCallback(() => setPreviewMounted(false), []);
    const removal = useGamePresence(mode === 'confirm-remove');

    useEffect(() => store.getState().registerBlockOptionsUi(), [store]);
    useEffect(
        () => (mode === 'expand' ? holdBlockInteractions() : undefined),
        [mode],
    );

    return (
        <Suspense fallback={null}>
            {/* A carry started from the keyboard has its own bubble over
                the same block, so the menu does not linger under it. */}
            {popup.present && mode !== 'carry' ? (
                <BlockOptionsPopupLayer exiting={popup.exiting} />
            ) : null}
            {mode === 'carry' ? <BlockMoveCarryBubble /> : null}
            {removal.present ? <BlockRemovalExit /> : null}
            {previewMounted ? (
                <BlockExpandPreviewLayer
                    exiting={mode !== 'expand'}
                    onExited={clearPreview}
                />
            ) : null}
        </Suspense>
    );
}
