'use client';

import { ArrowLeft } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import {
    createContext,
    type ReactElement,
    type ReactNode,
    useContext,
    useState,
} from 'react';
import { useFarmTaskSequence } from './FarmTaskSequence';
import { FarmTaskSummaryCard } from './FarmTaskSummaryCard';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';

export type FarmTaskSummary = {
    taskId?: string;
    location: string;
    requestNote?: string | null;
    durationMinutes?: number | null;
    assignment?: string;
    imageUrl?: string | null;
    sowingDestination?: string;
};

const CloseTaskContext = createContext<(() => void) | null>(null);
export const useCloseFarmTask = () => useContext(CloseTaskContext);

export function FarmTaskDetail({
    label,
    summary,
    taskId = summary?.taskId,
    trigger,
    children,
    actions,
    status,
}: {
    taskId?: string;
    label: string;
    summary?: FarmTaskSummary;
    trigger: ReactElement;
    children?: ReactNode;
    actions?: ReactNode;
    status?: ReactNode;
}) {
    const sequence = useFarmTaskSequence();
    const [localOpen, setLocalOpen] = useState(false);
    const open = sequence && taskId ? sequence.activeId === taskId : localOpen;
    function setOpen(value: boolean) {
        if (!sequence || !taskId) return setLocalOpen(value);
        if (value || sequence.activeId === taskId)
            sequence.setActiveId(value ? taskId : null);
    }
    const close = () => setOpen(false);
    return (
        <Modal
            title="Zadatak"
            trigger={trigger}
            open={open}
            onOpenChange={setOpen}
            hideClose
            className="md:rounded-2xl"
        >
            <CloseTaskContext value={close}>
                <div className="flex items-center gap-2 -ml-2">
                    <button
                        type="button"
                        className="farm-icon-action"
                        aria-label="Natrag"
                        onClick={close}
                    >
                        <ArrowLeft className="size-5" aria-hidden />
                    </button>
                    <h2 className="farm-dialog-title grow">Zadatak</h2>
                    {status}
                </div>
                <div className="space-y-4 max-md:mt-4">
                    {summary && (
                        <FarmTaskSummaryCard summary={summary} label={label} />
                    )}
                    {children}
                </div>
                {actions && (
                    <ScheduleDialogFooter className="mt-2 pt-2">
                        {actions}
                    </ScheduleDialogFooter>
                )}
            </CloseTaskContext>
        </Modal>
    );
}
