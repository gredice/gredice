import { DebugPage, DebugToolList } from '@gredice/ui/DebugPage';
import {
    GameBlocksIcon,
    GameControllerIcon,
    GameGardenIcon,
    GameGiftIcon,
    GameJournalIcon,
    GameLightningIcon,
    GamePawIcon,
    GameSearchIcon,
    GameSeedlingIcon,
    GameSnowflakeIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import type { Metadata } from 'next';
import { GameSceneLauncher } from './GameSceneLauncher';

export const metadata: Metadata = {
    title: 'Debug · Vrt',
    robots: { index: false, follow: false },
};

const tools = [
    {
        href: '/debug/sandbox',
        icon: <GameControllerIcon />,
        title: 'Lokalni vrt',
        description: 'Promjene ostaju u ovom pregledniku.',
    },
    {
        href: '/debug/winter',
        icon: <GameSnowflakeIcon />,
        title: 'Zimski vrtovi',
        description: 'Uredi zimske vrtove i isprobaj sve modele.',
    },
    {
        href: '/debug/winter/lake',
        icon: <GameWaterIcon />,
        title: 'Zaleđeno jezero',
        description: 'Klizanje, pingvin i tragovi u snijegu.',
    },
    {
        href: '/debug/animals',
        icon: <GamePawIcon />,
        title: 'Životinje',
        description: 'Kretanje i ponašanje životinja.',
    },
    {
        href: '/debug/entities',
        icon: <GameBlocksIcon />,
        title: 'Svi blokovi',
        description: 'Pregled blokova u zasebnim stupcima.',
    },
    {
        href: '/debug/entities/FireflyJar',
        icon: <GameSearchIcon />,
        title: 'Pojedinačni blok',
        description: 'Pretraži blokove i pregledaj ih jedan po jedan.',
    },
    {
        href: '/debug/plants',
        icon: <GameSeedlingIcon />,
        title: 'Gusto zasađen vrt',
        description: 'Test prikaza velikog broja biljaka.',
    },
    {
        href: '/debug/plants?catalog=1',
        icon: <GameJournalIcon />,
        title: 'Katalog biljaka',
        description: 'Po jedan odrasli primjerak svake biljke.',
    },
    {
        href: '/debug/profile/game?profile=operation-rewards&details=1&quality=medium',
        icon: <GameGiftIcon />,
        title: 'Nagrade za radnje',
        description: 'Gredice prije i poslije svake radnje.',
    },
    {
        href: '/debug/profile/game?fire=FireworkBoxPeony&controls=1',
        icon: <GameLightningIcon />,
        title: 'Vatromet',
        description: 'Svaka kutija i svaki efekt, od bilo koje sekunde.',
    },
    {
        href: '/debug/profile/game',
        icon: <GameGardenIcon />,
        title: 'Zadana scena',
        description: 'Probni vrt sa zadanim postavkama.',
    },
] as const;

export default function DebugIndexPage() {
    return (
        <DebugPage appName="Vrt" activePage="overview">
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.8fr)_minmax(21rem,1fr)] lg:gap-6">
                <GameSceneLauncher />
                <section>
                    <h2 className="mb-4 flex min-h-9 items-center text-xl font-bold tracking-tight">
                        Brzi pristup
                    </h2>
                    <DebugToolList tools={tools} />
                </section>
            </div>
        </DebugPage>
    );
}
