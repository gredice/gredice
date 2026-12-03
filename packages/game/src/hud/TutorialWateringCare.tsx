import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { type ChangeEvent, useState } from 'react';
import { useRaisedBedSensors } from '../hooks/useRaisedBedSensors';
import type {
    TutorialCareBed,
    TutorialCareDecision,
} from '../hooks/useTutorialChecklist';
import { useWeatherForecast } from '../hooks/useWeatherForecast';
import { GameCandyButton } from '../shared-ui/game-pieces/GamePieces';
import { WeatherForecastDays } from './components/weather/WeatherForecastDetails';
import { isFullBedWateringOperation } from './raisedBed/RaisedBedWatering';
import { RaisedBedWateringCalendar } from './raisedBed/RaisedBedWateringCalendar';
import { isRaisedBedSensorDataStale } from './raisedBed/raisedBedSensorFreshness';
import { OperationsList } from './raisedBed/shared/OperationsList';

const moistureNumber = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 1,
});

export function TutorialWateringCare({
    beds,
    onBack,
    onDecision,
    preferredGardenId,
}: {
    beds: TutorialCareBed[];
    onBack: () => void;
    onDecision: (
        decision: TutorialCareDecision,
        bed: TutorialCareBed,
    ) => Promise<void>;
    preferredGardenId?: number;
}) {
    const [selectedBedId, setSelectedBedId] = useState(
        () =>
            beds.find((bed) => bed.gardenId === preferredGardenId)
                ?.raisedBedId ?? beds[0]?.raisedBedId,
    );
    const [showWatering, setShowWatering] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [pending, setPending] = useState(false);
    const [showError, setShowError] = useState(false);
    const bed = beds.find((bed) => bed.raisedBedId === selectedBedId);
    const forecast = useWeatherForecast(!showWatering);
    const sensors = useRaisedBedSensors(
        bed?.gardenId ?? 0,
        bed?.raisedBedId ?? 0,
    );
    const moistureValues = Array.isArray(sensors.data)
        ? sensors.data.flatMap((sensor) => {
              if (
                  sensor.type !== 'soil_moisture' ||
                  sensor.status !== 'active' ||
                  !sensor.value?.trim() ||
                  isRaisedBedSensorDataStale(sensor.updatedAt)
              ) {
                  return [];
              }
              const value = Number(sensor.value);
              return Number.isFinite(value) && value >= 0 && value <= 100
                  ? [value]
                  : [];
          })
        : [];

    function chooseBed(event: ChangeEvent<HTMLSelectElement>) {
        setSelectedBedId(Number(event.currentTarget.value));
        setShowHistory(false);
    }

    async function decide(decision: TutorialCareDecision) {
        if (!bed || pending) return;
        setPending(true);
        setShowError(false);
        try {
            await onDecision(decision, bed);
            if (decision === 'water') {
                setShowWatering(true);
            } else {
                onBack();
            }
        } catch {
            setShowError(true);
        } finally {
            setPending(false);
        }
    }

    return (
        <Stack spacing={4}>
            <GameCandyButton
                className="self-start"
                disabled={pending}
                onClick={onBack}
                tone="cream"
            >
                Natrag na zadatke
            </GameCandyButton>
            <Typography level="h3" component="h2">
                {showWatering ? 'Zalijevanje' : 'Treba li gredicu zaliti?'}
            </Typography>
            {bed && (
                <>
                    {beds.length > 1 && !showWatering ? (
                        <label className="grid gap-1">
                            <span className="text-sm font-bold">Gredica</span>
                            <select
                                className="min-h-11 rounded-lg border border-border bg-background px-3 text-foreground"
                                disabled={pending}
                                onChange={chooseBed}
                                value={bed.raisedBedId}
                            >
                                {beds.map((option) => (
                                    <option
                                        key={option.raisedBedId}
                                        value={option.raisedBedId}
                                    >
                                        {option.gardenName} ·{' '}
                                        {option.raisedBedName}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : (
                        <Typography level="body2" semiBold>
                            {bed.raisedBedName}
                        </Typography>
                    )}
                    {showWatering ? (
                        <>
                            <Typography level="body2" secondary>
                                Odluka je zabilježena. Odaberi radnju
                                zalijevanja ako je želiš dodati u košaru.
                            </Typography>
                            <OperationsList
                                filterFunc={isFullBedWateringOperation}
                                gardenId={bed.gardenId}
                                raisedBedId={bed.raisedBedId}
                            />
                        </>
                    ) : (
                        <>
                            <div>
                                <Typography level="body2" semiBold>
                                    Prognoza za Bjelovar
                                </Typography>
                                {forecast.data?.length ? (
                                    <WeatherForecastDays />
                                ) : (
                                    <Typography level="body2" secondary>
                                        {forecast.isLoading
                                            ? 'Učitavanje prognoze…'
                                            : 'Prognoza nije poznata.'}
                                    </Typography>
                                )}
                            </div>
                            <div>
                                <Typography level="body2" semiBold>
                                    Vlažnost tla
                                </Typography>
                                <Typography level="body2" secondary>
                                    {moistureValues.length
                                        ? moistureValues
                                              .map(
                                                  (value) =>
                                                      `${moistureNumber.format(value)} %`,
                                              )
                                              .join(' · ')
                                        : sensors.isLoading
                                          ? 'Učitavanje mjerenja…'
                                          : 'Vlažnost tla nije poznata.'}
                                </Typography>
                            </div>
                            <details
                                onToggle={(event) =>
                                    setShowHistory(event.currentTarget.open)
                                }
                                open={showHistory}
                            >
                                <summary className="cursor-pointer text-sm font-bold">
                                    Kalendar zalijevanja
                                </summary>
                                {showHistory && (
                                    <RaisedBedWateringCalendar
                                        gardenId={bed.gardenId}
                                        raisedBedId={bed.raisedBedId}
                                    />
                                )}
                            </details>
                            <div className="flex flex-wrap gap-2">
                                <GameCandyButton
                                    disabled={pending}
                                    onClick={() => decide('wait')}
                                    tone="cream"
                                >
                                    Pričekat ću
                                </GameCandyButton>
                                <GameCandyButton
                                    disabled={pending}
                                    onClick={() => decide('water')}
                                    tone="water"
                                >
                                    Želim zaliti
                                </GameCandyButton>
                            </div>
                            {showError && (
                                <p role="alert">
                                    Odluka nije spremljena. Pokušaj ponovno.
                                </p>
                            )}
                        </>
                    )}
                </>
            )}
        </Stack>
    );
}
