import type {
    AdventCalendar,
    AdventScope,
} from '../../hooks/adventCampaignRequests';
import { useOpenAdventDay } from '../../hooks/useOpenAdventDay';
import { AdventCalendarFlow } from './AdventCalendarFlow';

type LiveAdventCalendarFlowProps = {
    scope: AdventScope;
    calendar: AdventCalendar;
    refreshFailed: boolean;
    refresh: () => void;
};

export function LiveAdventCalendarFlow({
    scope,
    ...props
}: LiveAdventCalendarFlowProps) {
    const { mutateAsync, isPending } = useOpenAdventDay(scope);
    return (
        <AdventCalendarFlow
            {...props}
            openDay={mutateAsync}
            isOpening={isPending}
        />
    );
}
