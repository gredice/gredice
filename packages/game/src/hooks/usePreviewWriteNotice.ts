import { useState } from 'react';
import { useIsLocalHudPreview } from '../localPreview';

export const previewWriteNotice = 'U pregledu se promjene ne spremaju.';

export function usePreviewWriteNotice() {
    const isLocalHudPreview = useIsLocalHudPreview();
    const [showPreviewWriteNotice, setShowPreviewWriteNotice] = useState(false);

    function blockPreviewWrite() {
        if (!isLocalHudPreview) return false;
        setShowPreviewWriteNotice(true);
        return true;
    }

    return {
        blockPreviewWrite,
        clearPreviewWriteNotice: () => setShowPreviewWriteNotice(false),
        isLocalHudPreview,
        notice: showPreviewWriteNotice ? previewWriteNotice : null,
    };
}
