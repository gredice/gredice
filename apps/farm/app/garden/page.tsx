import { getFarmLayout } from '@gredice/storage';
import { Montserrat } from 'next/font/google';
import { notFound } from 'next/navigation';
import LoginDialog from '../../components/auth/LoginDialog';
import { auth } from '../../lib/auth/auth';
import { saveLayout } from './actions';
import { FarmGarden } from './FarmGarden';

export const dynamic = 'force-dynamic';
const montserrat = Montserrat({
    subsets: ['latin', 'latin-ext'],
    variable: '--font-montserrat',
});

export default async function FarmGardenPage({
    searchParams,
}: {
    searchParams: Promise<{ farmId?: string | string[] }>;
}) {
    const session = await auth(['farmer', 'admin']).catch(() => null);
    if (!session) return <LoginDialog />;
    const { farmId } = await searchParams;
    if (
        farmId !== undefined &&
        (typeof farmId !== 'string' ||
            !/^[1-9]\d*$/.test(farmId) ||
            !Number.isSafeInteger(Number(farmId)))
    )
        notFound();
    const data = await getFarmLayout(
        session.userId,
        farmId ? Number(farmId) : undefined,
    );
    if (!data) {
        if (farmId) notFound();
        return <p className="m-auto p-4">Nemaš pristup nijednoj farmi.</p>;
    }
    const { farm, available, scene } = data;
    if (!scene)
        return (
            <p className="m-auto p-4" role="alert">
                Raspored za farmu {farm.name} nije moguće prikazati. Provjeri
                fizičke oznake gredica i slobodna mjesta.
            </p>
        );
    return (
        <main
            className={`h-dvh w-full ${montserrat.className} ${montserrat.variable}`}
        >
            <FarmGarden
                key={farm.id}
                farm={farm}
                farms={available}
                initial={scene.layout}
                activeIds={scene.activeIds}
                crops={scene.crops}
                onSave={saveLayout}
            />
        </main>
    );
}
