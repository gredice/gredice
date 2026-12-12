'use client';

import { ExpandDown } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ScheduleActionsMenu } from './ScheduleActionsMenu';
import {
    scheduleGroupHeaderClassName,
    scheduleGroupTasksClassName,
} from './scheduleShared';

export function ScheduleTaskGroup({
    id,
    scope,
    title,
    actions,
    children,
}: {
    id: string;
    scope: string;
    title: ReactNode;
    actions: ReactNode;
    children: ReactNode;
}) {
    const [expanded, setExpanded] = useState(true);
    const group = useRef<HTMLDivElement>(null);

    // Streamed groups may appear after the browser resolves the hash.
    useEffect(() => {
        if (window.location.hash === `#${id}`)
            group.current?.scrollIntoView({ block: 'start' });
    }, [id]);

    return (
        <div ref={group} id={id} className="scroll-mt-20 space-y-1">
            <Row spacing={2} className={scheduleGroupHeaderClassName}>
                <button
                    type="button"
                    className="grid size-10 shrink-0 place-items-center rounded hover:bg-muted"
                    aria-label={`${expanded ? 'Sažmi' : 'Proširi'} · ${scope}`}
                    aria-expanded={expanded}
                    aria-controls={`${id}-tasks`}
                    onClick={() => setExpanded(!expanded)}
                >
                    <ExpandDown
                        className={expanded ? 'size-4 rotate-180' : 'size-4'}
                    />
                </button>
                {title}
                <div className="ml-auto">
                    <ScheduleActionsMenu label="Grupne radnje" scope={scope}>
                        {actions}
                    </ScheduleActionsMenu>
                </div>
            </Row>
            <div id={`${id}-tasks`} hidden={!expanded}>
                <Stack spacing={0} className={scheduleGroupTasksClassName}>
                    {children}
                </Stack>
            </div>
        </div>
    );
}
