import { GameControllerIcon } from '@gredice/ui/GameIcons';
import { Check, Globe, Warning } from '@gredice/ui/icons';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { cx } from '@gredice/ui/utils';
import { GameCheckbox } from '@packages/game/shared-ui/game-pieces/GameCheckbox';
import { GameInput } from '@packages/game/shared-ui/game-pieces/GameInput';
import { GameNotice } from '@packages/game/shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
    gameCardClassName,
} from '@packages/game/shared-ui/game-pieces/GamePieces';
import { GameSectionHeader } from '@packages/game/shared-ui/game-pieces/GameSectionHeader';
import { GameSelect } from '@packages/game/shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '@packages/game/shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '@packages/game/shared-ui/game-pieces/GameSettingsRow';
import { GameSliderField } from '@packages/game/shared-ui/game-pieces/GameSliderField';
import { GameToggle } from '@packages/game/shared-ui/game-pieces/GameToggle';
import {
    gameSegmentedClassName,
    gameSettingsHintClassName,
    gameSettingsLabelClassName,
    gameSettingsRuleClassName,
} from '@packages/game/shared-ui/game-pieces/gameSettingsClassNames';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useId, useState } from 'react';

const qualityItems = [
    { label: 'Automatski', value: 'auto' },
    { label: 'Niska', value: 'low' },
    { label: 'Srednja', value: 'medium' },
    { label: 'Visoka', value: 'high' },
];

const gardenItems = [
    'Moj vrt',
    'Vrt kraj mora',
    'Bakin vrt',
    'Školski vrt',
    'Vrt na terasi',
    'Vrt iza kuće',
].map((label) => ({ label, value: label }));

function GameSettingsPiecesShowcase() {
    const id = useId();
    const [view, setView] = useState('settings');
    const [widget, setWidget] = useState(true);
    const [isPublic, setIsPublic] = useState(false);
    const [alwaysDay, setAlwaysDay] = useState(true);
    const [alwaysSunny, setAlwaysSunny] = useState(false);
    const [understood, setUnderstood] = useState(false);
    const [volume, setVolume] = useState(50);
    const [density, setDensity] = useState(0.75);
    const [quality, setQuality] = useState('auto');
    const [garden, setGarden] = useState('Moj vrt');
    const [name, setName] = useState('Moj vrt');

    return (
        <div className={cx(gameCardClassName, 'flex flex-col gap-4 p-5')}>
            <GameSectionHeader icon={<GameControllerIcon aria-hidden />}>
                Igra
            </GameSectionHeader>
            <Tabs
                className="flex flex-col gap-3"
                onValueChange={setView}
                value={view}
            >
                <TabsList
                    className={cx(gameSegmentedClassName, 'w-fit self-center')}
                >
                    <TabsTrigger value="list">Obavijesti</TabsTrigger>
                    <TabsTrigger value="settings">Postavke</TabsTrigger>
                </TabsList>
                <TabsContent value="list">
                    <GameSettingsCard>
                        <span className={gameSettingsHintClassName}>
                            Nema novih obavijesti.
                        </span>
                    </GameSettingsCard>
                </TabsContent>
                <TabsContent className="flex flex-col gap-3" value="settings">
                    <GameSettingsCard>
                        <GameSelect
                            items={qualityItems}
                            label="Kvaliteta prikaza"
                            onValueChange={setQuality}
                            value={quality}
                        />
                        <span className={gameSettingsHintClassName}>
                            Prilagođava detalje, sjene i efekte mogućnostima
                            uređaja.
                        </span>
                        <GameSelect
                            items={gardenItems}
                            label="Vrt (dugačak popis s pretragom)"
                            onValueChange={setGarden}
                            value={garden}
                        />
                        <GameSelect
                            disabled
                            items={qualityItems}
                            label="Rezolucija sjena (nedostupno)"
                            value="low"
                        />
                    </GameSettingsCard>
                    <GameSettingsCard>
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
                        <GameSettingsRow
                            description="Isključi prikaz vremena za stalno sunčani prikaz vrta."
                            descriptionId={`${id}-sunny-hint`}
                            label="Uvijek sunčano"
                            labelId={`${id}-sunny`}
                        >
                            <GameToggle
                                aria-describedby={`${id}-sunny-hint`}
                                aria-labelledby={`${id}-sunny`}
                                checked={alwaysSunny}
                                onCheckedChange={setAlwaysSunny}
                            />
                        </GameSettingsRow>
                    </GameSettingsCard>
                    <GameSettingsCard>
                        <GameSliderField
                            label="Glavno"
                            max={100}
                            onValueChange={(value) =>
                                setVolume(value[0] ?? volume)
                            }
                            step={1}
                            value={[volume]}
                            valueLabel={volume}
                        />
                        <GameSliderField
                            label="Dekoracije tla"
                            max={1}
                            min={0}
                            onValueChange={(value) =>
                                setDensity(value[0] ?? density)
                            }
                            step={0.05}
                            value={[density]}
                            valueLabel={`${Math.round(density * 100)}%`}
                        />
                        <GameSliderField
                            disabled
                            label="Nedostupno"
                            max={100}
                            value={[30]}
                            valueLabel={30}
                        />
                    </GameSettingsCard>
                    <GameSettingsCard>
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
                            description={
                                isPublic
                                    ? 'Vrt je vidljiv na popisu vrtova.'
                                    : 'Vrt je privatan i nije vidljiv na popisu vrtova.'
                            }
                            icon={
                                <GameMedallion tone="water">
                                    <Globe className="size-5" />
                                </GameMedallion>
                            }
                            label="Vidljivost vrta"
                        >
                            <GameToggle
                                aria-label="Vidljivost vrta"
                                checked={isPublic}
                                onCheckedChange={setIsPublic}
                            />
                        </GameSettingsRow>
                        <div className={gameSettingsRuleClassName} />
                        <GameSettingsRow
                            description="Prijave, promjene lozinke i oporavak računa."
                            label="Sigurnost računa"
                        >
                            <span className="flex shrink-0 flex-col items-center gap-0.5">
                                <GameToggle
                                    aria-label="Obavezna obavijest sigurnost računa"
                                    checked
                                    readOnly
                                />
                                <span className={gameSettingsHintClassName}>
                                    Obavezno
                                </span>
                            </span>
                        </GameSettingsRow>
                        <GameSettingsRow label="Nedostupno">
                            <GameToggle aria-label="Nedostupno" disabled />
                        </GameSettingsRow>
                    </GameSettingsCard>
                    <GameSettingsCard>
                        <GameInput
                            description="Ovo ime će biti prikazano i drugim korisnicima aplikacije Gredice."
                            label="Naziv vrta"
                            name="gardenName"
                            onChange={(event) => setName(event.target.value)}
                            placeholder="Unesite naziv vrta..."
                            value={name}
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <GameInput
                                defaultValue="22:00"
                                label="Od"
                                type="time"
                            />
                            <GameInput
                                defaultValue="07:00"
                                disabled
                                label="Do (nedostupno)"
                                type="time"
                            />
                        </div>
                        <div className={gameSettingsRuleClassName} />
                        <div className="flex items-center justify-between gap-3">
                            <span className={gameSettingsHintClassName}>
                                Kreiran: lipanj 2026.
                            </span>
                            <GameCandyButton>Spremi</GameCandyButton>
                        </div>
                        <GameNotice
                            icon={<Check aria-hidden />}
                            role="status"
                            tone="grass"
                        >
                            Naziv vrta je spremljen.
                        </GameNotice>
                        <GameNotice
                            icon={<Warning aria-hidden />}
                            role="alert"
                            tone="ripe"
                        >
                            Nije moguće spremiti naziv vrta. Pokušaj ponovno.
                        </GameNotice>
                        <GameNotice tone="water">
                            Postavke se spremaju na ovaj uređaj.
                        </GameNotice>
                    </GameSettingsCard>
                    <GameSettingsCard tone="ripe">
                        <GameSettingsRow
                            description="Brisanjem se vrt uklanja iz aplikacije. Ova radnja se ne može poništiti."
                            icon={
                                <GameMedallion tone="ripe">
                                    <Warning
                                        className="size-5"
                                        color="#7a1a12"
                                    />
                                </GameMedallion>
                            }
                            label="Brisanje vrta"
                        />
                        <span className={gameSettingsLabelClassName}>
                            Aktivna gredica
                        </span>
                        <GameCheckbox
                            checked={understood}
                            description="Vrt i sve njegove gredice nestaju iz aplikacije."
                            label="Razumijem posljedice brisanja"
                            onCheckedChange={(checked) =>
                                setUnderstood(checked === true)
                            }
                            tone="ripe"
                        />
                        <GameCheckbox
                            checked
                            disabled
                            label="Nedostupno"
                            tone="ripe"
                        />
                        <GameCandyButton className="sm:self-end" tone="ripe">
                            Obriši vrt
                        </GameCandyButton>
                    </GameSettingsCard>
                </TabsContent>
            </Tabs>
        </div>
    );
}

const meta = {
    title: 'packages/game/Game Pieces/GameSettingsPieces',
    component: GameSettingsPiecesShowcase,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The settings pieces of the in-game Profile modal (`packages/game/src/shared-ui/game-pieces`): the page header, the tray a group of settings stands on (cream, or a role colour like the red danger zone) and its rows, the candy toggle for on/off settings and the checkbox for agreeing to something or picking several items, the slider with a candy thumb, the select and input wells, the segmented control and the status notice. They wrap the `@gredice/ui` primitives, so roles, names and keyboard support are unchanged, and every control keeps a 44 px hit target. Switch the theme to see the night palette.',
            },
        },
    },
    decorators: [
        (Story) => (
            <div className="w-[34rem] max-w-[calc(100vw-3rem)] rounded-xl bg-gradient-to-b from-sky-200 to-lime-100 p-6 dark:from-sky-950 dark:to-lime-950">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof GameSettingsPiecesShowcase>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Showcase: Story = {};
