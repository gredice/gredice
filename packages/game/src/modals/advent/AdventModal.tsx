'use client';

import { Button } from '@gredice/ui/Button';
import { useSearchParam } from '@gredice/ui/hooks';
import { Close } from '@gredice/ui/icons';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import { useGameFlags } from '../../GameFlagsContext';
import { AdventRequestError } from '../../hooks/adventCampaignRequests';
import { useAdventCalendar } from '../../hooks/useAdventCalendar';
import { useAdventDateSimulation } from '../../hud/AdventDateSimulationProvider';
import { GameModal } from '../../shared-ui/game-modal';
import { GameMedallionButton } from '../../shared-ui/game-pieces/GamePieces';
import { AdventCalendarFlow } from './AdventCalendarFlow';
import { AdventReminderSettings } from './AdventReminderSettings';
import { LiveAdventCalendarFlow } from './LiveAdventCalendarFlow';

export function AdventModal() {
    const [adventParam, setAdventParam] = useSearchParam('advent');
    const { enableAdventCalendarRedesignFlag: redesign } = useGameFlags();
    const simulation = useAdventDateSimulation();
    const calendar = useAdventCalendar(!simulation.active);
    const scope = calendar.scope;

    if (adventParam !== 'open' || (!scope && !simulation.active)) return null;

    const onClose = () => void setAdventParam(undefined);
    const isUnavailable = simulation.active
        ? simulation.calendarState === 'error'
        : calendar.isError;
    const retry = simulation.active
        ? simulation.retryCalendar
        : () => void calendar.refetch();

    return (
        <GameModal
            title={
                simulation.active
                    ? 'Adventski kalendar · simulacija'
                    : 'Adventski kalendar'
            }
            showHeader={simulation.active && !redesign}
            hideClose={redesign}
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
            className={cx(
                'p-0 overflow-x-hidden',
                redesign
                    ? 'md:max-w-[1080px] md:![padding:0] [&>[data-modal-scroll-content]]:p-0 [&>[data-modal-scroll-content]]:pb-[env(safe-area-inset-bottom)]'
                    : 'md:max-w-sm',
            )}
        >
            <div className="relative bg-background">
                {redesign && (
                    <div className="absolute right-2 top-2 z-10">
                        <GameMedallionButton
                            icon={
                                <Close
                                    aria-hidden
                                    className="size-5 stroke-[3]"
                                />
                            }
                            label="Zatvori kalendar"
                            onClick={onClose}
                        />
                    </div>
                )}
                {simulation.active && simulation.calendarState === 'ready' ? (
                    <AdventCalendarFlow
                        key={simulation.calendar.campaign.id}
                        calendar={simulation.calendar}
                        simulated
                        reminderSettings={
                            <AdventReminderSettings mode="simulation" />
                        }
                        isOpening={simulation.openingDay !== null}
                        onClose={onClose}
                        openDay={async ({ day }) => {
                            const receipt = await simulation.openDay(day);
                            if (!receipt)
                                throw new AdventRequestError(
                                    409,
                                    'ADVENT_DAY_UNAVAILABLE',
                                );
                            return { receipt };
                        }}
                    />
                ) : !simulation.active && scope && calendar.data ? (
                    <LiveAdventCalendarFlow
                        key={JSON.stringify([
                            scope.userId,
                            scope.accountId,
                            scope.campaignId,
                        ])}
                        scope={scope}
                        calendar={calendar.data}
                        refreshFailed={calendar.isError}
                        refresh={retry}
                        onClose={onClose}
                    />
                ) : isUnavailable ? (
                    <Stack spacing={2} className="items-center text-center p-8">
                        <p role="alert">
                            {simulation.active
                                ? 'Ogledni kalendar trenutačno nije moguće učitati.'
                                : 'Kalendar trenutačno nije moguće učitati.'}
                        </p>
                        <Button onClick={retry}>Pokušaj ponovno</Button>
                    </Stack>
                ) : (
                    <div className="flex items-center justify-center p-8">
                        <Spinner
                            loadingLabel={
                                simulation.active
                                    ? 'Učitavanje oglednog kalendara…'
                                    : 'Učitavanje…'
                            }
                        />
                    </div>
                )}
            </div>
        </GameModal>
    );
}
