'use client';

import { woodenSignBlockName } from '@gredice/js/woodenSign';
import { useEffect, useState } from 'react';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { GameModal } from '../shared-ui/game-modal';
import { WoodenSignEditor } from './woodenSign/WoodenSignEditor';
import { WoodenSignPlaceholder } from './woodenSign/WoodenSignPlaceholder';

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
    const [saving, setSaving] = useState(false);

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
            // A save in flight keeps the sign open for its result.
            dismissible={!saving}
            frameless
        >
            {block?.name === woodenSignBlockName ? (
                <WoodenSignEditor
                    key={block.id}
                    blockId={block.id}
                    initialMessage={block.message ?? ''}
                    onClose={onClose}
                    onSavingChange={setSaving}
                    saving={saving}
                />
            ) : (
                <WoodenSignPlaceholder onCancel={onClose} />
            )}
        </GameModal>
    );
}
