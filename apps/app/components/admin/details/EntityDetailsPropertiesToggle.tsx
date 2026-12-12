'use client';

import { SidePanelToggleButton } from '@gredice/ui/SidePanelLayout';
import { useEntityDetailsProperties } from './EntityDetailsPropertiesContext';

export function EntityDetailsPropertiesToggle() {
    const { isDesktop, isOpen, toggle, setTriggerSlot } =
        useEntityDetailsProperties();

    if (!isDesktop) return <span ref={setTriggerSlot} className="contents" />;

    return (
        <SidePanelToggleButton
            aria-controls="entity-details-properties-panel"
            label="detalje"
            onOpenChange={toggle}
            open={isOpen}
            side="right"
        />
    );
}
