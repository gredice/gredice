import { Chip } from '@gredice/ui/Chip';
import { Container } from '@gredice/ui/Container';
import { GameGardenIcon, GameJournalIcon } from '@gredice/ui/GameIcons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '../../components/shared/Card';
import { mcpEndpoint, mcpScopeMetadataUrl } from '../../lib/publicMcp';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { McpTokenPanel } from './McpTokenPanel';

const clientConfiguration = `{
  "mcpServers": {
    "gredice": {
      "url": "${mcpEndpoint}"
    }
  }
}`;

const codexConfiguration = `[mcp_servers.gredice]
url = "${mcpEndpoint}"
bearer_token_env_var = "GREDICE_MCP_TOKEN"`;

const title = 'Gredice MCP server';
const metadataDescription =
    'Poveži Gredice s AI asistentom. Pretraži javni katalog biljaka ili izradi MCP token za čitanje podataka o svojem vrtu.';

export const metadata: Metadata = {
    ...createPublicMetadata({
        title,
        description: metadataDescription,
        path: KnownPages.MCP,
        eyebrow: 'Za AI asistente',
    }),
    title: { absolute: title },
};

const accessLevels = [
    {
        icon: <GameJournalIcon aria-hidden className="size-12" />,
        title: 'Javno znanje',
        description:
            'AI asistent može bez prijave pretraživati biljke, sorte, sjeme, radnje i objavljene proizvode.',
    },
    {
        icon: <GameGardenIcon aria-hidden className="size-12" />,
        title: 'Tvoj vrt',
        description:
            'Uz osobni MCP token pitaj što je posađeno, provjeri stanje gredica ili pregledaj planirane radnje na svojem računu.',
    },
] as const;

const technicalDetails = [
    ['Adresa', mcpEndpoint],
    ['Prijenos', 'Streamable HTTP i JSON-RPC 2.0'],
    ['Autorizacija', 'Authorization: Bearer <token>'],
    ['Dozvola tokena', 'mcp:read'],
    [
        'Dozvole alata',
        <a
            key="scope-metadata"
            href={mcpScopeMetadataUrl}
            className="underline underline-offset-2"
        >
            Metapodaci o dozvolama (JSON)
        </a>,
    ],
] as const;

export default function McpPage() {
    return (
        <Container maxWidth="lg" padded={false} className="py-12 md:py-16">
            <Stack spacing={12}>
                <PageHeader
                    header={title}
                    subHeader="Poveži AI asistenta s Gredicama. Pronađi upute o sjetvi ili uz osobni token pitaj što raste u tvojem vrtu."
                />

                <Stack spacing={4}>
                    <Chip color="success" variant="soft">
                        MCP • javno dostupan
                    </Chip>
                    <Typography level="h3" component="h2">
                        Gredice u tvojem AI asistentu
                    </Typography>
                    <Typography level="body1" secondary>
                        Upotrijebi adresu Gredice MCP poslužitelja u klijentu
                        koji podržava udaljene MCP poslužitelje. Za javni
                        katalog možeš početi odmah. Za svoj vrt prijavi se i
                        izradi osobni token za čitanje.
                    </Typography>
                    <NavigatingButton href="#mcp-token" className="w-fit">
                        Dohvati MCP token
                    </NavigatingButton>
                </Stack>

                <section aria-labelledby="mcp-access-heading">
                    <Stack spacing={6}>
                        <Typography
                            id="mcp-access-heading"
                            level="h3"
                            component="h2"
                        >
                            Što je dostupno
                        </Typography>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {accessLevels.map((item) => (
                                <Card
                                    key={item.title}
                                    className="h-full border-b-4 border-tertiary"
                                >
                                    <CardHeader>
                                        <span
                                            aria-hidden="true"
                                            className="text-3xl"
                                        >
                                            {item.icon}
                                        </span>
                                        <CardTitle>{item.title}</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <Typography level="body2" secondary>
                                            {item.description}
                                        </Typography>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </Stack>
                </section>

                <section aria-labelledby="mcp-connect-heading">
                    <div className="grid gap-8 rounded-xl border bg-card p-6 md:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)] md:p-8">
                        <Stack spacing={5}>
                            <Typography
                                id="mcp-connect-heading"
                                level="h3"
                                component="h2"
                            >
                                Kako se spojiti
                            </Typography>
                            <Typography level="body1" secondary>
                                Dodaj udaljeni poslužitelj{' '}
                                <strong>Gredice</strong> u postavkama MCP
                                klijenta. Upotrijebi adresu u primjeru za
                                pristup javnim alatima.
                            </Typography>
                            <NavigatingButton
                                href={mcpEndpoint}
                                rel="noreferrer"
                                target="_blank"
                                className="w-fit"
                            >
                                Otvori MCP adresu
                            </NavigatingButton>
                        </Stack>
                        <pre className="min-w-0 max-w-full overflow-x-auto rounded-lg bg-neutral-950 p-4 text-sm leading-6 text-neutral-100 shadow-inner">
                            <code className="whitespace-pre-wrap break-all">
                                {clientConfiguration}
                            </code>
                        </pre>
                    </div>
                </section>

                <section aria-labelledby="mcp-token" className="scroll-mt-24">
                    <Stack
                        spacing={4}
                        className="rounded-xl border bg-card p-6 md:p-8"
                    >
                        <Typography id="mcp-token" level="h3" component="h2">
                            Pristup svojem vrtu
                        </Typography>
                        <Typography level="body1" secondary>
                            Izradi kratkotrajni token za čitanje podataka
                            trenutačno odabranog Gredice računa. Kopiraj token u
                            sigurnu postavku za Bearer token u klijentu kojem
                            vjeruješ.
                        </Typography>
                        <McpTokenPanel />
                        <details className="text-sm">
                            <summary className="w-fit cursor-pointer font-medium">
                                Primjer za Codex CLI
                            </summary>
                            <p className="my-3 text-secondary-foreground">
                                Postavi token kao varijablu okruženja{' '}
                                <code>GREDICE_MCP_TOKEN</code> za proces Codexa
                                i dodaj sljedeći odjeljak u{' '}
                                <code>config.toml</code>.
                            </p>
                            <pre className="overflow-x-auto rounded-lg bg-neutral-950 p-4 leading-6 text-neutral-100">
                                <code>{codexConfiguration}</code>
                            </pre>
                        </details>
                    </Stack>
                </section>

                <section aria-labelledby="mcp-security-heading">
                    <div className="grid gap-8 md:grid-cols-2">
                        <Stack spacing={5}>
                            <Typography
                                id="mcp-security-heading"
                                level="h3"
                                component="h2"
                            >
                                Privatnost i kontrola pristupa
                            </Typography>
                            <ul className="list-disc space-y-3 pl-6 text-sm leading-6 text-secondary-foreground">
                                <li>
                                    Bez tokena klijent ima pristup javnom
                                    katalogu i objavljenim proizvodima.
                                </li>
                                <li>
                                    Osobni token daje pristup za čitanje samo
                                    računu za koji je izdan.
                                </li>
                                <li>
                                    Nakon isteka tokena izradi novi za nastavak
                                    rada.
                                </li>
                                <li>
                                    Token čuvaj u postavkama klijenta kao
                                    vjerodajnicu.
                                </li>
                            </ul>
                        </Stack>

                        <Stack spacing={5}>
                            <Typography level="h3" component="h2">
                                Tehnički podaci
                            </Typography>
                            <dl className="divide-y rounded-lg border bg-card px-4">
                                {technicalDetails.map(([label, value]) => (
                                    <div
                                        key={label}
                                        className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]"
                                    >
                                        <dt className="text-sm font-medium">
                                            {label}
                                        </dt>
                                        <dd className="min-w-0 break-words font-mono text-sm text-secondary-foreground">
                                            {value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </Stack>
                    </div>
                </section>

                <section className="rounded-xl bg-muted p-6 md:p-8">
                    <Stack spacing={4}>
                        <Typography level="h4" component="h2">
                            Trebaš pomoć s povezivanjem?
                        </Typography>
                        <Typography level="body1" secondary>
                            Javni katalog možeš pretraživati i izravno putem
                            REST API-ja.
                        </Typography>
                        <NavigatingButton
                            href={KnownPages.PublicApiDocs}
                            variant="link"
                            className="w-fit shrink-0"
                        >
                            Gredice API dokumentacija
                        </NavigatingButton>
                        <NavigatingButton
                            href={KnownPages.Contact}
                            variant="outlined"
                            className="w-fit"
                        >
                            Javi nam se za integraciju
                        </NavigatingButton>
                    </Stack>
                </section>
            </Stack>
        </Container>
    );
}
