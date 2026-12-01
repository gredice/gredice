import type {
    AdventCalendar,
    AdventScope,
} from '../../hooks/adventCampaignRequests';
import { useOpenAdventDay } from '../../hooks/useOpenAdventDay';
import { AdventCalendarFlow } from './AdventCalendarFlow';
import { AdventReminderSettings } from './AdventReminderSettings';

type LiveAdventCalendarFlowProps = {
    scope: AdventScope;
    calendar: AdventCalendar;
    refreshFailed: boolean;
    refresh: () => void;
    onClose?: () => void;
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
            reminderSettings={
                <AdventReminderSettings mode="live" scope={scope} />
            }
        />
    );
}
