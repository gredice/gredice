'use client';

import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { KnownPages } from '../../knownPages';
import {
    useIsSampleNewYearRecap,
    useNewYearRecap,
} from '../hooks/useNewYearRecap';
import { NewYearRecapDialog } from './NewYearRecapDialog';

/**
 * The year of the signed-in person, told in a few pages, with a picture of it
 * to share at the end. Opens over the night of the fireworks or the garden.
 */
export function NewYearRecapModal({
    onClose,
    open,
}: {
    onClose: () => void;
    open: boolean;
}) {
    const { failed, recap, retry } = useNewYearRecap(open);
    const isSample = useIsSampleNewYearRecap();
    const { data: garden } = useCurrentGarden();
    // A private garden has no page to link to, and a link would tell its id.
    const publicGardenUrl =
        !isSample && garden?.isPublic && !garden.isSandbox
            ? KnownPages.GredicePublicGarden(garden.id)
            : null;

    return (
        <NewYearRecapDialog
            failed={failed}
            onClose={onClose}
            onRetry={retry}
            open={open}
            publicGardenUrl={publicGardenUrl}
            recap={recap}
        />
    );
}
