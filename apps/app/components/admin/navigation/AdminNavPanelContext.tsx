'use client';

import {
    createContext,
    type ReactNode,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react';
import { useDesktopNav } from './DesktopNavProvider';

export type LoadKnowledgeNavigation = () => Promise<ReactNode>;
type Menu = { open: boolean; setOpen: (open: boolean) => void };
type PanelControls = {
    setContent: (content: ReactNode) => void;
    close: () => void;
    toggle: () => void;
};

const PanelContext = createContext<{
    content: ReactNode;
    load?: LoadKnowledgeNavigation;
} | null>(null);
const ControlsContext = createContext<PanelControls | null>(null);
const MobileContext = createContext<Menu | null>(null);

// The route supplies its live tree, including editing callbacks. Render it
// inside the active NavPanel so nested dialogs belong to the mobile drawer.
export function AdminNavPanelProvider({
    children,
    load,
}: {
    children: ReactNode;
    load?: LoadKnowledgeNavigation;
}) {
    const [content, setContent] = useState<ReactNode>(null);
    const [open, setOpen] = useState(false);
    const { toggle } = useDesktopNav();
    const controls = useMemo(
        () => ({
            setContent,
            close: () => setOpen(false),
            toggle: () => {
                if (window.matchMedia('(min-width: 768px)').matches) toggle();
                else setOpen((value) => !value);
            },
        }),
        [toggle],
    );
    return (
        <ControlsContext value={controls}>
            <MobileContext value={{ open, setOpen }}>
                <PanelContext value={{ content, load }}>
                    {children}
                </PanelContext>
            </MobileContext>
        </ControlsContext>
    );
}

export function useAdminMobileMenu() {
    const menu = useContext(MobileContext);
    const [open, setOpen] = useState(false);
    return menu ?? { open, setOpen };
}

export function useAdminNavPanel() {
    return useContext(PanelContext);
}

export function useCloseAdminMenu() {
    const controls = useContext(ControlsContext);
    return useCallback(() => controls?.close(), [controls]);
}

export function useKnowledgePanel(content: ReactNode) {
    const controls = useContext(ControlsContext);
    useLayoutEffect(() => {
        if (!controls || !content) return;
        controls.setContent(content);
        return () => controls.setContent(null);
    }, [controls, content]);
    return controls;
}
