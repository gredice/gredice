'use client';

import { useDesktopNav } from './DesktopNavProvider';
import { Nav } from './Nav';

export function DesktopNav() {
    const { isExpanded, toggle } = useDesktopNav();

    return (
        <nav
            aria-label="Administracijski izbornik"
            className="sticky top-0 hidden h-dvh self-start overflow-clip md:block"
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
