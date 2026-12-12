'use client';

import { SidePanelLayout } from '@gredice/ui/SidePanelLayout';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEntityDetailsProperties } from './EntityDetailsPropertiesContext';
import { EntityDetailsSheet } from './EntityDetailsSheet';

export function EntityDetailsPropertiesLayout({
    children,
    properties,
    recordTitle,
    recordStatus,
}: {
    children: ReactNode;
    properties: ReactNode;
    recordTitle?: ReactNode;
    recordStatus?: ReactNode;
}) {
    const { isDesktop, isOpen, triggerSlot } = useEntityDetailsProperties();

    return (
        <SidePanelLayout
            className="relative min-w-0"
            desktopBreakpoint="lg"
            rightOpen={isDesktop && isOpen}
            rightPanel={
                isDesktop && (
                    <section
                        aria-label="Detalji zapisa"
                        className="h-full"
                        id="entity-details-properties-panel"
                    >
                        {properties}
                    </section>
                )
            }
            rightPanelClassName="hidden lg:block"
            rightWidth="20rem"
        >
            {recordTitle && (
                <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
                        {recordTitle}
                    </h2>
                    {recordStatus && (
                        <span className="text-sm text-muted-foreground">
                            {recordStatus}
                        </span>
                    )}
                </header>
            )}
            {children}
            {!isDesktop &&
                triggerSlot &&
                createPortal(
                    <EntityDetailsSheet>{properties}</EntityDetailsSheet>,
                    triggerSlot,
                )}
        </SidePanelLayout>
    );
}
