'use client';

import { Button } from '@gredice/ui/Button';
import { useSearchParam } from '@gredice/ui/hooks';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { useAdventCalendar } from '../../hooks/useAdventCalendar';
import { GameModal } from '../../shared-ui/game-modal';
import { AdventCalendarFlow } from './AdventCalendarFlow';

export function AdventModal() {
    const [adventParam, setAdventParam] = useSearchParam('advent');
    const calendar = useAdventCalendar();
    const scope = calendar.scope;

    if (adventParam !== 'open' || !scope) return null;

    return (
        <GameModal
            title="Adventski kalendar"
            open
            onOpenChange={(open) => {
                if (!open) void setAdventParam(undefined);
            }}
            className="md:max-w-sm p-0 overflow-x-hidden"
        >
            <div className="bg-background">
                {calendar.data ? (
                    <AdventCalendarFlow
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
