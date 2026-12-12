import { DebugPage, DebugToolList } from '@gredice/ui/DebugPage';
import { GameReceiptIcon, GameTagIcon } from '@gredice/ui/GameIcons';

export default function FarmDebugIndexPage() {
    return (
        <DebugPage appName="Farma" activePage="overview">
            <h1 className="mb-4 text-2xl font-bold tracking-tight">Etikete</h1>
            <DebugToolList
                tools={[
                    {
                        href: '/debug/labels',
                        title: 'Pregled etikete berbe',
                        description:
                            'Prilagodi podatke i provjeri izgled etikete prije ispisa.',
                        icon: <GameTagIcon />,
                    },
                    {
                        href: '/debug/label-printer',
                        title: 'Provjera pisača',
                        description:
                            'Poveži Niimbot, provjeri status pisača i pokreni probni ispis.',
                        icon: <GameReceiptIcon />,
                    },
                ]}
            />
        </DebugPage>
    );
}
