import { Container } from '@gredice/ui/Container';
import { connection } from 'next/server';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { AchievementCatalog } from './AchievementCatalog';

export const metadata = createPublicMetadata({
    title: 'Postignuća: sve značke, uvjeti i nagrade',
    description:
        'Istraži sva Gredice postignuća: značke za sadnju, berbu, zalijevanje i doprinos zajednici. Saznaj uvjete, sezonsku dostupnost i nagrade u suncokretima.',
    path: KnownPages.Achievements,
});

export default async function AchievementsPage() {
    // Seasonal windows can change without a database write.
    await connection();
    return (
        <Container maxWidth="lg" padded={false} className="py-8 sm:py-12">
            <PublicBreadcrumbs
                items={[
                    { label: 'Početna', href: KnownPages.Landing },
                    { label: 'Postignuća' },
                ]}
                className="mb-8"
            />
            <AchievementCatalog now={new Date().toISOString()} />
        </Container>
    );
}
