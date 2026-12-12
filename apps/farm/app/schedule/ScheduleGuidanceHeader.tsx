import type { Route } from 'next';
import type { ReactNode } from 'react';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { ScheduleTaskReturnLink } from './ScheduleTaskReturnLink';

interface ScheduleGuidanceHeaderProps {
    fallbackHref: string;
    fallbackTitle: string;
    scheduleReturnHref: Route | null;
    title: string;
    trailingAction?: ReactNode;
}

export function ScheduleGuidanceHeader({
    fallbackHref,
    fallbackTitle,
    scheduleReturnHref,
    title,
    trailingAction,
}: ScheduleGuidanceHeaderProps) {
    return (
        <div className="min-w-0" data-schedule-guidance-header>
            <FarmPageHeader
                back={
                    scheduleReturnHref ? (
                        <ScheduleTaskReturnLink href={scheduleReturnHref} />
                    ) : (
                        <HomeButton
                            className="-ml-2"
                            href={fallbackHref}
                            title={fallbackTitle}
                        />
                    )
                }
                title={title}
                actions={trailingAction}
            />
        </div>
    );
}
