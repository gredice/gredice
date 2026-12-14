'use client';

import {
    faunaHeavyMockGardenProfile,
    operationVisualRewardDebugProfile,
} from '@gredice/game';
import { Button } from '@gredice/ui/Button';
import {
    GameLeafIcon,
    GameLightningIcon,
    GameMoonIcon,
    GameSnowflakeIcon,
    GameSunIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Bug,
    Camera,
    Copy,
    Footprints,
    Layers,
    LayoutGrid,
    Play,
    Reset,
    Sprout,
} from '@gredice/ui/icons';
import { showNotification } from '@gredice/ui/notifications';
import { Switch } from '@gredice/ui/Switch';
import { useState } from 'react';
import { SceneChoices } from './SceneChoices';

const modes = [
    {
        value: 'baseline',
        label: 'Vedro',
        description: 'Vedro u podne',
        icon: <GameSunIcon />,
    },
    {
        value: 'rain',
        label: 'Kiša',
        description: 'Oblačno s jakom kišom',
        icon: <GameWaterIcon />,
    },
    {
        value: 'snow',
        label: 'Snijeg',
        description: 'Zimski vrt pod snijegom',
        icon: <GameSnowflakeIcon />,
    },
    {
        value: 'night',
        label: 'Noć',
        description: 'Vedro u 22:30',
        icon: <GameMoonIcon />,
    },
    {
        value: 'storm',
        label: 'Oluja',
        description: 'Grmljavina i vjetar u 18:30',
        icon: <GameLightningIcon />,
    },
    {
        value: 'autumn',
        label: 'Jesen',
        description: 'Povjetarac u 16:30',
        icon: <GameLeafIcon />,
    },
] as const;

const qualities = [
    { value: 'auto', label: 'Auto', description: 'Prema mogućnostima uređaja' },
    { value: 'low', label: 'Niska', description: 'Najmanje opterećenje' },
    { value: 'medium', label: 'Srednja', description: 'Uravnotežen prikaz' },
    { value: 'high', label: 'Visoka', description: 'Najviše detalja' },
] as const;

const profiles = [
    { value: 'default', label: 'Mali', description: 'Mali probni vrt' },
    {
        value: 'terrain',
        label: 'Teren',
        description: 'Močvara, pijesak, zemlja i kamen uz livadu',
    },
    {
        value: 'dense',
        label: 'Gusti',
        description: 'Gusti vrt veličine 25 × 25',
    },
    {
        value: 'plant-heavy',
        label: 'Biljke',
        description: 'Gusto zasađene gredice',
    },
    {
        value: faunaHeavyMockGardenProfile,
        label: 'Životinje',
        description: 'Stalan broj životinja danju',
    },
    {
        value: operationVisualRewardDebugProfile,
        label: 'Nagrade',
        description: 'Gredice prije i poslije radnji',
    },
] as const;

const switches = [
    {
        key: 'details',
        label: 'Detalji',
        description: 'Malč, ukrasi i životinje',
        icon: Layers,
    },
    { key: 'hud', label: 'HUD', description: 'Sučelje igre', icon: LayoutGrid },
    {
        key: 'debugHud',
        label: 'Debug HUD',
        description: 'Mjerenja i postavke scene',
        icon: Bug,
    },
    {
        key: 'controls',
        label: 'Kamera',
        description: 'Pomicanje, zumiranje i rotacija',
        icon: Camera,
    },
    {
        key: 'avatar',
        label: 'Avatar',
        description: 'Šetnja vrtom u ulozi vrtlara',
        icon: Footprints,
    },
    {
        key: 'meadow',
        label: 'Livada',
        description:
            'Gusta trava uz uključene detalje na srednjoj ili visokoj kvaliteti',
        icon: Sprout,
    },
    {
        key: 'swamp',
        label: 'Močvara',
        description: 'Rogoz, mahovina i lopoči',
        icon: Layers,
    },
    {
        key: 'sand',
        label: 'Pijesak',
        description: 'Valovi, školjke i suhe travke',
        icon: Layers,
    },
    {
        key: 'soil',
        label: 'Zemlja',
        description: 'Grumeni i pukotine u tlu',
        icon: Layers,
    },
    {
        key: 'stone',
        label: 'Kamen',
        description: 'Mahovina i kamenčići',
        icon: Layers,
    },
] as const;

const defaults = {
    details: true,
    hud: false,
    debugHud: false,
    controls: false,
    avatar: false,
    meadow: false,
    swamp: false,
    sand: false,
    soil: false,
    stone: false,
};

export function GameSceneLauncher() {
    const [mode, setMode] =
        useState<(typeof modes)[number]['value']>('baseline');
    const [quality, setQuality] =
        useState<(typeof qualities)[number]['value']>('auto');
    const [profile, setProfile] =
        useState<(typeof profiles)[number]['value']>('default');
    const [options, setOptions] = useState(defaults);

    const params = new URLSearchParams();
    if (mode !== 'baseline') params.set('mode', mode);
    if (quality !== 'auto') params.set('quality', quality);
    if (profile !== 'default') params.set('profile', profile);
    for (const { key } of switches) {
        if (options[key] !== defaults[key]) {
            params.set(key, options[key] ? '1' : '0');
        }
    }
    const href = `/debug/profile/game${params.size ? `?${params}` : ''}`;

    function reset() {
        setMode('baseline');
        setQuality('auto');
        setProfile('default');
        setOptions(defaults);
    }

    async function copySceneUrl() {
        try {
            await navigator.clipboard.writeText(
                new URL(href, window.location.origin).href,
            );
            showNotification('Poveznica na scenu je kopirana.', 'success');
        } catch {
            showNotification(
                'Kopiranje nije uspjelo. Označi i kopiraj adresu scene.',
                'error',
            );
        }
    }

    return (
        <section>
            <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-2">
                <h1 className="text-xl min-[360px]:text-2xl font-bold tracking-tight">
                    Pokretač scene
                </h1>
                <Button
                    type="button"
                    variant="plain"
                    className="h-9 px-1 sm:px-2 text-foreground/75"
                    onClick={reset}
                    disabled={!params.size}
                    startDecorator={<Reset aria-hidden className="size-4" />}
                >
                    Vrati zadano
                </Button>
            </div>
            <div className="rounded-2xl border bg-card shadow-xs">
                <div className="flex flex-col gap-6 p-4 sm:p-6">
                    <SceneChoices
                        name="mode"
                        label="Vrijeme i doba dana"
                        options={modes}
                        value={mode}
                        onChange={setMode}
                    />
                    <SceneChoices
                        name="quality"
                        label="Kvaliteta prikaza"
                        options={qualities}
                        value={quality}
                        onChange={setQuality}
                    />
                    <SceneChoices
                        name="profile"
                        label="Profil vrta"
                        options={profiles}
                        value={profile}
                        onChange={setProfile}
                    />
                </div>
                <div className="border-y px-4 py-2 sm:px-6">
                    {switches.map(({ key, label, description, icon: Icon }) => (
                        <div key={key} className="flex items-center gap-3">
                            <Icon
                                aria-hidden
                                className="size-4 shrink-0 text-foreground/60"
                            />
                            <label
                                htmlFor={key}
                                className="flex flex-1 cursor-pointer flex-col py-2 sm:flex-row sm:items-baseline sm:gap-3 sm:py-3"
                            >
                                <span className="text-sm font-medium sm:w-24">
                                    {label}
                                </span>
                                <span className="text-xs text-foreground/70 sm:text-sm">
                                    {description}
                                </span>
                            </label>
                            <Switch
                                id={key}
                                className="border-foreground/25 bg-foreground/20 hover:bg-foreground/25 dark:[&>span]:bg-white data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:hover:bg-brand/90"
                                checked={options[key]}
                                onCheckedChange={(checked) =>
                                    setOptions((current) => ({
                                        ...current,
                                        [key]: checked,
                                    }))
                                }
                            />
                        </div>
                    ))}
                </div>
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
                    <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg bg-muted py-0.5 pr-1 pl-3 dark:bg-background">
                        <code className="min-w-0 flex-1 select-all break-all py-2 text-xs text-foreground/75">
                            {href}
                        </code>
                        <IconButton
                            title="Kopiraj poveznicu"
                            type="button"
                            className="size-9 shrink-0"
                            onClick={copySceneUrl}
                        >
                            <Copy aria-hidden className="size-4" />
                        </IconButton>
                    </div>
                    <Button
                        href={href}
                        navigation="document"
                        color="brand"
                        className="shrink-0 rounded-lg font-semibold"
                        startDecorator={
                            <Play aria-hidden className="size-4 fill-current" />
                        }
                    >
                        Otvori scenu
                    </Button>
                </div>
            </div>
        </section>
    );
}
