import { Button } from '@gredice/ui/Button';
import { DebugPage } from '@gredice/ui/DebugPage';
import { ArrowLeft } from '@gredice/ui/icons';
import type { Metadata } from 'next';
import { WinterModelCatalogue } from './WinterModelCatalogue';

export const metadata: Metadata = {
    title: 'Zimski modeli · Debug · Vrt',
    robots: { index: false, follow: false },
};

export default function WinterModelsPage() {
    return (
        <DebugPage appName="Vrt" activePage="overview">
            <Button
                href="/debug/winter"
                color="brand"
                variant="plain"
                className="mb-2 -ml-3 h-9 px-3"
                startDecorator={<ArrowLeft aria-hidden className="size-4" />}
            >
                Zimski vrtovi
            </Button>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Zimski modeli
            </h1>
            <WinterModelCatalogue />
        </DebugPage>
    );
}
