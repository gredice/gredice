import { getPublishedPriceListArchive } from '@gredice/storage';
import { Container } from '@gredice/ui/Container';
import { PageHeader } from '@gredice/ui/PageHeader';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';

export const dynamic = 'force-dynamic';
export const metadata = createPublicMetadata({
    title: 'Preuzimanje cjenika',
    description: 'CSV cjenik Gredica i arhiva objavljenih cjenika.',
    path: '/cjenik/preuzimanje',
    // A listing of CSV downloads rather than a content page. It stays
    // crawlable so robots can read this directive, but out of the index and
    // out of the sitemap.
    robots: {
        index: false,
        follow: true,
    },
});

export default async function PriceListDownloadsPage() {
    const snapshots = await getPublishedPriceListArchive();
    return (
        <Container maxWidth="md" padded={false} className="pb-12">
            <PageHeader
                header="Preuzimanje cjenika"
                subHeader="Preuzmi aktualni CSV cjenik i verzije objavljene u posljednjih 30 dana ili zamijenjene u posljednjih 15 dana. Poveznice na starije verzije i dalje vrijede."
            />
            {snapshots.length === 0 ? (
                <p>Cjenik za preuzimanje još nije objavljen.</p>
            ) : (
                <ul className="divide-y">
                    {snapshots.map((snapshot, index) => (
                        <li key={snapshot.id} className="py-3">
                            <a
                                href={`/cjenik/preuzimanje/${snapshot.id}`}
                                className="underline underline-offset-4"
                            >
                                {index === 0 ? 'Aktualni cjenik' : 'Cjenik'} –{' '}
                                {snapshot.createdAt.toLocaleString('hr-HR', {
                                    timeZone: 'Europe/Zagreb',
                                })}{' '}
                                (CSV)
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </Container>
    );
}
