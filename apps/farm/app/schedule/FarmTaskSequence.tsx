'use client';

import { createContext, type ReactNode, useContext, useState } from 'react';

type Task = { id: string; label: string; locationId: string; location: string };

const SequenceContext = createContext<{
    activeId: string | null;
    setActiveId: (id: string | null) => void;
    available: Task[];
} | null>(null);

export function FarmTaskSequence({
    available,
    children,
}: {
    available: Task[];
    children: ReactNode;
}) {
    const [activeId, setActiveId] = useState<string | null>(null);
    return (
        <SequenceContext value={{ activeId, setActiveId, available }}>
            {children}
        </SequenceContext>
    );
}

export function useFarmTaskSequence() {
    return useContext(SequenceContext);
}
