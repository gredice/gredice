import { Container } from '@gredice/ui/Container';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import {
    openApiPath,
    publicSearchPath,
    searchRateLimitRequests,
    searchRateLimitWindowSeconds,
} from '../../lib/public-api/publicApi';
import {
    createPublicMetadata,
    PUBLIC_SITE_ORIGIN,
} from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';

const title = 'Gredice API dokumentacija';
const description =
    'Javni REST API za osobno istraživanje Gredica i hobi projekte. Pretraži objavljene biljke, sorte, sjeme i vrtne radnje bez prijave.';
const exampleQuery = 'rajčica';
const examplePath = `${publicSearchPath}?q=${encodeURIComponent(exampleQuery)}&limit=1`;
const exampleCommand = `curl --get '${PUBLIC_SITE_ORIGIN}${publicSearchPath}' \\
  --data-urlencode 'q=${exampleQuery}' \\
  --data-urlencode 'limit=1'`;

export const metadata = createPublicMetadata({
    title,
    description,
    path: KnownPages.PublicApiDocs,
});

export default function PublicApiDocsPage() {
    return (
        <Container maxWidth="md" padded={false} className="py-12 md:py-16">
            <Stack spacing={10}>
                <PageHeader header={title} subHeader={description} />

                <section aria-labelledby="pretraga">
                    <Stack spacing={4}>
                        <Typography id="pretraga" level="h3" component="h2">
                            Pošalji prvi upit
                        </Typography>
                        <Typography level="body1" secondary>
                            Pošalji <code>GET {publicSearchPath}</code> i
                            postavi <code>q</code> na pojam na hrvatskom. Polje{' '}
                            <code>items</code> sadrži rezultate, a{' '}
                            <code>href</code> u rezultatu vodi na javnu stranicu
                            s više detalja. Za sljedeću stranicu rezultata
                            pošalji <code>nextCursor</code> kao parametar{' '}
                            <code>cursor</code>. Kad je <code>nextCursor</code>{' '}
                            jednak <code>null</code>, nema više rezultata.
                        </Typography>
                        <pre className="overflow-x-auto rounded-lg bg-neutral-950 p-4 text-sm leading-6 text-neutral-100">
                            <code>{exampleCommand}</code>
                        </pre>
                        <div className="flex flex-wrap gap-3">
                            <NavigatingButton href={examplePath}>
                                Isprobaj pretragu za rajčicu
                            </NavigatingButton>
                            <NavigatingButton
                                href={openApiPath}
                                variant="outlined"
                            >
                                OpenAPI specifikacija
                            </NavigatingButton>
                        </div>
                    </Stack>
                </section>

                <section aria-labelledby="ogranicenja">
                    <Stack spacing={3}>
                        <Typography id="ogranicenja" level="h3" component="h2">
                            Ograničenja zahtjeva
                        </Typography>
                        <Typography level="body1" secondary>
                            Za pretragu vrijedi ograničenje od{' '}
                            {searchRateLimitRequests} zahtjeva <code>GET</code>{' '}
                            i <code>HEAD</code> zajedno po IP adresi u{' '}
                            {searchRateLimitWindowSeconds} sekundi. Zaglavlja{' '}
                            <code>RateLimit-Policy</code> i{' '}
                            <code>RateLimit</code> opisuju kvotu i preostale
                            zahtjeve. Ako dobiješ <code>429</code>, pričekaj
                            prema zaglavlju <code>Retry-After</code>, koje
                            navodi vrijeme u sekundama ili datum. Zaglavlja o
                            kvoti mogu izostati kad servis za ograničavanje
                            zahtjeva nije dostupan.
                        </Typography>
                    </Stack>
                </section>

                <section aria-labelledby="verzije">
                    <Stack spacing={3}>
                        <Typography id="verzije" level="h3" component="h2">
                            Verzije i ukidanje podrške
                        </Typography>
                        <Typography level="body1" secondary>
                            Trenutačna verzija dostupna je na putanji{' '}
                            <code>/api/v1</code>. API se može promijeniti i
                            unutar iste verzije.
                        </Typography>
                        <div>
                            <NavigatingButton
                                href={KnownPages.PublicApiVersionPolicy}
                                variant="outlined"
                            >
                                Pravila o verzijama i podršci
                            </NavigatingButton>
                        </div>
                    </Stack>
                </section>

                <section aria-labelledby="integracije">
                    <Stack spacing={3}>
                        <Typography id="integracije" level="h3" component="h2">
                            Dodatni resursi
                        </Typography>
                        <div className="flex flex-wrap gap-3">
                            <NavigatingButton
                                href={KnownPages.MCP}
                                variant="outlined"
                            >
                                Gredice MCP vodič
                            </NavigatingButton>
                            <NavigatingButton
                                href="https://api.gredice.com/"
                                variant="outlined"
                            >
                                Referenca Gredice API-ja
                            </NavigatingButton>
                        </div>
                    </Stack>
                </section>
            </Stack>
        </Container>
    );
}
