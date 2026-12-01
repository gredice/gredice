import { useId, useState } from 'react';
import { GameModal } from '../../../packages/game/src/shared-ui/game-modal';
import { GameCheckbox } from '../../../packages/game/src/shared-ui/game-pieces/GameCheckbox';
import { GameInput } from '../../../packages/game/src/shared-ui/game-pieces/GameInput';
import { GameNotice } from '../../../packages/game/src/shared-ui/game-pieces/GameNotice';
import { GameSectionHeader } from '../../../packages/game/src/shared-ui/game-pieces/GameSectionHeader';
import { GameSelect } from '../../../packages/game/src/shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '../../../packages/game/src/shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../../packages/game/src/shared-ui/game-pieces/GameSettingsRow';
import { GameSliderField } from '../../../packages/game/src/shared-ui/game-pieces/GameSliderField';
import { GameToggle } from '../../../packages/game/src/shared-ui/game-pieces/GameToggle';

const qualityItems = [
    { label: 'Automatski', value: 'auto' },
    { label: 'Niska', value: 'low' },
    { label: 'Visoka', value: 'high' },
];

/** Every settings piece of the game, wired to local state. */
export function GameSettingsPiecesStory() {
    const id = useId();
    const [widget, setWidget] = useState(false);
    const [alwaysDay, setAlwaysDay] = useState(false);
    const [understood, setUnderstood] = useState(false);
    const [volume, setVolume] = useState(50);
    // Every value the volume slider took and committed, for touch tests.
    const [volumeChanges, setVolumeChanges] = useState<number[]>([]);
    const [volumeCommits, setVolumeCommits] = useState<number[]>([]);
    const [quality, setQuality] = useState('auto');
    const [name, setName] = useState('Moj vrt');

    return (
        <div
            className="flex w-[420px] max-w-full flex-col gap-3 bg-background p-4 text-foreground"
            data-testid="settings-pieces"
        >
            <GameSectionHeader>Igra</GameSectionHeader>
            <GameSettingsCard data-testid="tray">
                <GameSettingsRow
                    description="Prikaži mali widget s najnovijom objavom u igri."
                    label="Što je novo u vrtu"
                >
                    <GameToggle
                        aria-label="Prikaži widget Što je novo u vrtu"
                        checked={widget}
                        onCheckedChange={setWidget}
                    />
                </GameSettingsRow>
                <GameSettingsRow
                    description="Isključi izmjenu dana i noći za stalni dnevni prikaz vrta."
                    descriptionId={`${id}-day-hint`}
                    label="Uvijek dan"
                    labelId={`${id}-day`}
                >
                    <GameToggle
                        aria-describedby={`${id}-day-hint`}
                        aria-labelledby={`${id}-day`}
                        checked={alwaysDay}
                        onCheckedChange={setAlwaysDay}
                    />
                </GameSettingsRow>
                <GameSliderField
                    label="Glavno"
                    max={100}
                    onValueChange={(value) => {
                        const nextVolume = value[0] ?? volume;
                        setVolume(nextVolume);
                        setVolumeChanges((changes) => [...changes, nextVolume]);
                    }}
                    onValueCommit={(value) =>
                        setVolumeCommits((commits) => [
                            ...commits,
                            value[0] ?? volume,
                        ])
                    }
                    step={1}
                    value={[volume]}
                    valueLabel={volume}
                />
                <output data-testid="volume-changes" hidden>
                    {volumeChanges.join(',')}
                </output>
                <output data-testid="volume-commits" hidden>
                    {volumeCommits.join(',')}
                </output>
                <GameSelect
                    items={qualityItems}
                    label="Kvaliteta prikaza"
                    onValueChange={setQuality}
                    value={quality}
                />
                <GameInput
                    description="Ovo ime će biti prikazano i drugim korisnicima."
                    label="Naziv vrta"
                    name="gardenName"
                    onChange={(event) => setName(event.target.value)}
                    value={name}
                />
                <GameNotice role="status" tone="grass">
                    Postavke su spremljene.
                </GameNotice>
            </GameSettingsCard>
            <GameSettingsCard data-testid="danger-tray" tone="ripe">
                <GameSettingsRow
                    description="Ova radnja se ne može poništiti."
                    label="Brisanje vrta"
                />
                <GameCheckbox
                    checked={understood}
                    description="Vrt i sve njegove gredice nestaju iz aplikacije."
                    label="Razumijem posljedice brisanja"
                    onCheckedChange={(checked) =>
                        setUnderstood(checked === true)
                    }
                    tone="ripe"
                />
            </GameSettingsCard>
        </div>
    );
}

/**
 * The volume slider in an open game modal, which is a sheet on phones.
 * With `tall`, rows of text below the slider make the sheet scroll.
 */
export function GameSettingsSheetSliderStory({ tall }: { tall: boolean }) {
    const [volume, setVolume] = useState(50);
    const [volumeChanges, setVolumeChanges] = useState<number[]>([]);
    const [volumeCommits, setVolumeCommits] = useState<number[]>([]);

    return (
        <>
            <output data-testid="volume-changes" hidden>
                {volumeChanges.join(',')}
            </output>
            <output data-testid="volume-commits" hidden>
                {volumeCommits.join(',')}
            </output>
            <GameModal open title="Zvuk">
                <GameSettingsCard data-testid="tray">
                    <GameSliderField
                        label="Glavno"
                        max={100}
                        onValueChange={(value) => {
                            const nextVolume = value[0] ?? volume;
                            setVolume(nextVolume);
                            setVolumeChanges((changes) => [
                                ...changes,
                                nextVolume,
                            ]);
                        }}
                        onValueCommit={(value) =>
                            setVolumeCommits((commits) => [
                                ...commits,
                                value[0] ?? volume,
                            ])
                        }
                        step={1}
                        value={[volume]}
                        valueLabel={volume}
                    />
                </GameSettingsCard>
                {tall
                    ? Array.from({ length: 40 }, (_, row) => (
                          <p key={`row-${row.toString()}`}>
                              Glazba i zvukovi vrta prate doba dana.
                          </p>
                      ))
                    : null}
            </GameModal>
        </>
    );
}
