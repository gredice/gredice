import { ArrowLeft } from '@gredice/ui/icons';
import type { Route } from 'next';
import NextLink from 'next/link';

interface ScheduleTaskReturnLinkProps {
    href: Route;
}

export function ScheduleTaskReturnLink({ href }: ScheduleTaskReturnLinkProps) {
    return (
        <NextLink
            className="farm-icon-action -ml-2"
            aria-label="Natrag na raspored"
            title="Natrag na raspored"
            href={href}
            replace
        >
            <ArrowLeft aria-hidden className="size-4 shrink-0" />
        </NextLink>
    );
}
