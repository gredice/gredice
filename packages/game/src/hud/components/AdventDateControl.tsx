'use client';

import { useId, useState } from 'react';
import { useGameFlags } from '../../GameFlagsContext';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSelect } from '../../shared-ui/game-pieces/GameSelect';
import { useGameState } from '../../useGameState';
import { useAdventDateSimulation } from '../AdventDateSimulationProvider';
import {
    type AdventSimulationScenario,
    adventSimulationPresets,
    formatAdventSimulationInputValue,
    parseAdventSimulationInputValue,
} from '../adventDateSimulation';

const scenarios: { value: AdventSimulationScenario; label: string }[] = [
    { value: 'calendar', label: 'Kalendar' },
    { value: 'loading', label: 'Učitavanje kalendara' },
    { value: 'load-error', label: 'Greška učitavanja' },
    { value: 'open-error', label: 'Greška pri otvaranju polja' },
];

export function AdventDateControl() {
    const { enableDebugHudFlag, enableAdventCalendarDateSimulationFlag } =
        useGameFlags();
    const simulation = useAdventDateSimulation();
    const freezeTime = useGameState((state) => state.freezeTime);
    const setFreezeTime = useGameState((state) => state.setFreezeTime);
    const [draft, setDraft] = useState<string | null>(null);
    const [invalid, setInvalid] = useState(false);
    const titleId = useId();

    if (!enableDebugHudFlag || !enableAdventCalendarDateSimulationFlag)
        return null;

    const sceneDate =
        simulation.active && freezeTime
            ? formatAdventSimulationInputValue(freezeTime)
            : '';

    function applyDate(value: string) {
        const date = parseAdventSimulationInputValue(value);
        setInvalid(date === null);
        if (!date) return;
        setFreezeTime(date);
        setDraft(null);
    }

    return (
        <section aria-labelledby={titleId} className="space-y-2 border-t pt-2">
            <h3 id={titleId} className="text-xs font-bold">
                Simulacija Adventa
            </h3>
            <form
                className="space-y-2"
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    applyDate(draft ?? sceneDate);
                }}
            >
                <GameInput
                    label="Datum i vrijeme Adventa"
                    type="datetime-local"
                    description="Europe/Zagreb"
                    aria-invalid={invalid || undefined}
                    value={draft ?? sceneDate}
                    onChange={(event) => {
                        setDraft(event.currentTarget.value);
                        setInvalid(false);
                    }}
                />
                {invalid && (
                    <p role="alert" className="text-sm">
                        Unesi valjan datum i vrijeme u zoni Europe/Zagreb.
                    </p>
                )}
                <GameCandyButton type="submit" tone="cream" size="sm">
                    Postavi datum
                </GameCandyButton>
            </form>
            <div className="flex flex-wrap gap-1">
                {adventSimulationPresets.map(({ date, label }) => (
                    <GameCandyButton
                        key={date}
                        size="sm"
                        tone="cream"
                        onClick={() => applyDate(date)}
                    >
                        {label}
                    </GameCandyButton>
                ))}
                {simulation.active && (
                    <>
                        <GameCandyButton
                            size="sm"
                            tone="cream"
                            onClick={() =>
                                applyDate(`${sceneDate.slice(0, 10)}T12:00`)
                            }
                        >
                            Dan
                        </GameCandyButton>
                        <GameCandyButton
                            size="sm"
                            tone="cream"
                            onClick={() =>
                                applyDate(`${sceneDate.slice(0, 10)}T22:00`)
                            }
                        >
                            Noć
                        </GameCandyButton>
                    </>
                )}
            </div>
            {simulation.active && (
                <>
                    <GameSelect
                        label="Ogledno stanje kalendara"
                        value={simulation.scenario}
                        items={scenarios}
                        onValueChange={simulation.setScenario}
                    />
                    <GameCandyButton
                        size="sm"
                        tone="cream"
                        onClick={() => {
                            setFreezeTime(null);
                            setDraft(null);
                            setInvalid(false);
                        }}
                    >
                        Vrati stvarno vrijeme
                    </GameCandyButton>
                </>
            )}
        </section>
    );
}
