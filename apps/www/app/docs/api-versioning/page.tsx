import { Container } from '@gredice/ui/Container';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';

const title = 'Verzije i podrška za Gredice API';
const description =
    'Saznaj čemu služi javni Gredice API, kako se verzije mogu mijenjati i kako objavljujemo najave ukidanja.';

export const metadata = createPublicMetadata({
    title,
    description,
    path: KnownPages.PublicApiVersionPolicy,
});

export default function PublicApiVersionPolicyPage() {
    return (
        <Container maxWidth="md" padded={false} className="py-12 md:py-16">
            <Stack spacing={10}>
                <PublicBreadcrumbs
                    items={[
                        {
                            label: 'Gredice API dokumentacija',
                            href: KnownPages.PublicApiDocs,
                        },
                        { label: 'Verzije i podrška' },
                    ]}
                />
                <PageHeader header={title} />

                <section aria-labelledby="namjena">
                    <Stack spacing={3}>
                        <Typography id="namjena" level="h3" component="h2">
                            Namjena API-ja
                        </Typography>
                        <Typography level="body1" secondary>
                            Javni API služi za osobno istraživanje Gredica i
                            hobi projekte. Vanjske integracije održavaju njihovi
                            autori.
                        </Typography>
                    </Stack>
                </section>

                <section aria-labelledby="kompatibilnost">
                    <Stack spacing={3}>
                        <Typography
                            id="kompatibilnost"
                            level="h3"
                            component="h2"
                        >
                            Verzije i kompatibilnost
                        </Typography>
                        <Typography level="body1" secondary>
                            Trenutačna verzija API-ja dostupna je na putanji{' '}
                            <code>/api/v1</code>. Promjene mogu prekinuti
                            kompatibilnost i unutar iste verzije. Dugoročna
                            dostupnost API-ja ovisi o daljnjem razvoju Gredica.
                        </Typography>
                    </Stack>
                </section>

                <section aria-labelledby="ukidanje">
                    <Stack spacing={3}>
                        <Typography id="ukidanje" level="h3" component="h2">
                            Najave ukidanja
                        </Typography>
                        <Typography level="body1" secondary>
                            Kad najavimo ukidanje krajnje točke ili verzije,
                            označujemo je zaglavljem <code>Deprecation</code>.
                            Zaglavlje <code>Link</code> vodi do uputa za
                            prelazak. Ako odredimo datum ukidanja, navodimo ga u
                            zaglavlju <code>Sunset</code>.
                        </Typography>
                    </Stack>
                </section>
            </Stack>
        </Container>
    );
}
