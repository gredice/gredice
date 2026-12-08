'use client';

import { useDesktopNav } from './DesktopNavProvider';
import { Nav } from './Nav';

export const desktopNavRailWidth = '3.5rem';
// Rail plus the 16rem module panel.
export const desktopNavExpandedWidth = '19.5rem';

export function DesktopNav() {
    const { isExpanded, toggle } = useDesktopNav();

    return (
        // Extends into the side panel gap so the borderless nav sits closer to the content.
        <nav
            aria-label="Administracijski izbornik"
            className="h-[calc(100dvh-2rem)] md:-mr-3"
            data-gredice-admin-nav
        >
            <Nav
                idPrefix="desktop-admin-nav"
                layout="sidebar"
                panelOpen={isExpanded}
                onPanelOpenChange={(open) => {
                    if (open !== isExpanded) {
                        toggle();
                    }
                }}
            />
        </nav>
    );
}
