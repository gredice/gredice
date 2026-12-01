'use client';

import { Button } from '@gredice/ui/Button';
import { useSearchParam } from '@gredice/ui/hooks';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { AdventRequestError } from '../../hooks/adventCampaignRequests';
import { useAdventCalendar } from '../../hooks/useAdventCalendar';
import { useAdventDateSimulation } from '../../hud/AdventDateSimulationProvider';
import { GameModal } from '../../shared-ui/game-modal';
import { AdventCalendarFlow } from './AdventCalendarFlow';
import { LiveAdventCalendarFlow } from './LiveAdventCalendarFlow';

export function AdventModal() {
    const [adventParam, setAdventParam] = useSearchParam('advent');
    const simulation = useAdventDateSimulation();
    const calendar = useAdventCalendar(!simulation.active);
    const scope = calendar.scope;

    if (adventParam !== 'open' || (!scope && !simulation.active)) return null;

    return (
        <GameModal
            title={
                simulation.active
                    ? 'Adventski kalendar · simulacija'
                    : 'Adventski kalendar'
            }
            showHeader={simulation.active}
            open
            onOpenChange={(open) => {
                if (!open) void setAdventParam(undefined);
            }}
            className="md:max-w-sm p-0 overflow-x-hidden"
        >
            <div className="bg-background">
                {simulation.active ? (
                    <AdventCalendarFlow
                        key={simulation.calendar.campaign.id}
                        calendar={simulation.calendar}
                        simulated
                        openDay={async ({ day }) => {
                            const receipt = simulation.openDay(day);
                            if (!receipt)
                                throw new AdventRequestError(
                                    409,
                                    'ADVENT_DAY_UNAVAILABLE',
                                );
                            return { receipt };
                        }}
                    />
                ) : scope && calendar.data ? (
                    <LiveAdventCalendarFlow
                        key={JSON.stringify([
                            scope.userId,
                            scope.accountId,
                            scope.campaignId,
                        ])}
                        scope={scope}
                        calendar={calendar.data}
                        refreshFailed={calendar.isError}
                        refresh={() => void calendar.refetch()}
                    />
                ) : calendar.isError ? (
                    <Stack spacing={2} className="items-center text-center p-8">
                        <p role="alert">
                            Kalendar trenutačno nije moguće učitati.
                        </p>
                        <Button onClick={() => void calendar.refetch()}>
                            Pokušaj ponovno
                        </Button>
                    </Stack>
                ) : (
                    <div className="flex items-center justify-center p-8">
                        <Spinner loadingLabel="Učitavanje…" />
                    </div>
                )}
            </div>
        </GameModal>
    );
}
