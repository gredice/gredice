'use client';

import { getTimeZones } from '@vvo/tzdb';
import { useMemo } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useCurrentAccount } from '../../hooks/useCurrentAccount';
import { useUpdateAccountTimeZone } from '../../hooks/useUpdateAccountTimeZone';
import { GameSelect } from '../../shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { gameSettingsHintClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

const timeZones = getTimeZones();

export function TimeZoneSettingsCard() {
    const { data: currentAccount } = useCurrentAccount();
    const { track } = useGameAnalytics();
    const updateTimeZone = useUpdateAccountTimeZone();

    const timeZoneOptions = useMemo(
        () =>
            timeZones.map((tz) => ({
                value: tz.name,
                label: `${tz.currentTimeFormat} (${tz.name})`,
            })),
        [],
    );

    const handleTimeZoneChange = (value: string) => {
        track('game_account_time_zone_changed', {
            time_zone: value,
        });
        updateTimeZone.mutate(value);
    };

    const currentTimeZone =
        (currentAccount && 'timeZone' in currentAccount
            ? currentAccount.timeZone
            : undefined) ?? 'Europe/Paris';

    return (
        <GameSettingsCard>
            <GameSelect
                label="Vremenska zona"
                value={currentTimeZone}
                onValueChange={handleTimeZoneChange}
                items={timeZoneOptions}
                disabled={updateTimeZone.isPending}
            />
            <span className={gameSettingsHintClassName}>
                Odaberi vremensku zonu za svoj račun. Ovo će utjecati na prikaz
                vremena.
            </span>
        </GameSettingsCard>
    );
}
