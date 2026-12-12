'use client';

import { useEffect, useState } from 'react';

export type ScheduleGrouping = 'bed' | 'operation';
export const scheduleGroupingOptions = [
    { value: 'bed', label: 'Po gredici', icon: 'grid' },
    { value: 'operation', label: 'Po radnji', icon: 'tasks' },
] as const;

export function useScheduleGrouping(userId?: string) {
    const storageKey = userId
        ? `gredice:farm:schedule-grouping:v1:${userId}`
        : null;
    const [grouping, setGrouping] = useState<ScheduleGrouping>('bed');
    const [saveError, setSaveError] = useState(false);
    useEffect(() => {
        if (!storageKey) return;
        try {
            setGrouping(
                localStorage.getItem(storageKey) === 'operation'
                    ? 'operation'
                    : 'bed',
            );
        } catch {
            // Private browsing may disable storage. Keep the current view usable.
            setGrouping('bed');
        }
    }, [storageKey]);
    function saveGrouping(value: ScheduleGrouping) {
        setGrouping(value);
        if (!storageKey) return;
        try {
            localStorage.setItem(storageKey, value);
            setSaveError(false);
        } catch {
            setSaveError(true);
        }
    }
    return { grouping, saveGrouping, saveError };
}
