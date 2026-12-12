import { Card, CardContent } from '@gredice/ui/Card';
import { Truck } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';

export const metadata = { title: 'Privatnost i brisanje računa' };

export default function DeliveryPrivacyPage() {
    return (
        <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
            <Stack spacing={6}>
                <header className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                        <Truck className="size-5" />
                    </div>
                    <Typography level="body1" semiBold>
                        Gredice dostava
                    </Typography>
                </header>
                <Typography level="h1" className="text-3xl" semiBold>
                    Privatnost i brisanje računa
                </Typography>
                <Card>
                    <CardContent noHeader className="p-5">
                        <Stack spacing={3}>
                            <Typography level="h2" className="text-xl" semiBold>
                                Zatraži brisanje računa
                            </Typography>
                            <p>
                                Za brisanje računa Gredice i povezanih osobnih
                                podataka pošalji zahtjev s adrese kojom se
                                prijavljuješ na{' '}
                                <a
                                    className="font-medium underline underline-offset-4"
                                    href="mailto:kontakt@gredice.com?subject=Gredice%20dostava%20%E2%80%93%20brisanje%20ra%C4%8Duna"
                                >
                                    kontakt@gredice.com
                                </a>
                                .
                            </p>
                            <p>
                                Navedi da koristiš aplikaciju Gredice dostava.
                                Ako više nemaš pristup toj adresi ili želiš
                                obrisati samo određene podatke, opiši to u
                                poruci. Nemoj slati zaporku, kodove za prijavu
                                ni podatke o dostavama.
                            </p>
                            <p className="text-sm text-muted-foreground">
                                Račun se može koristiti i za druge usluge
                                Gredica. U zahtjevu možeš tražiti pojašnjenje o
                                tome koji se podaci brišu, koji se moraju
                                zadržati i koliko dugo.
                            </p>
                        </Stack>
                    </CardContent>
                </Card>
                <Stack spacing={2}>
                    <Typography level="h2" className="text-xl" semiBold>
                        Odspajanje sustava Android Auto
                    </Typography>
                    <p>
                        Za prekid veze na telefonu odaberi{' '}
                        <strong>Odspoji Android Auto</strong>. Time se uklanjaju
                        lokalna prijava za Android Auto i spremljena ruta. Račun
                        Gredice i prijava u pregledniku ostaju aktivni.
                    </p>
                </Stack>
                <Stack spacing={2}>
                    <Typography level="h2" className="text-xl" semiBold>
                        Podaci o ruti i lokaciji
                    </Typography>
                    <p>
                        Nakon povezivanja Android Auto prikazuje dodijeljene
                        stanice. Kad odabereš navigaciju, aplikacija za
                        navigaciju prima koordinate odabrane stanice. Za prikaz
                        stanica nije potrebna lokacija telefona.
                    </p>
                    <p>
                        U web-aplikaciji na telefonu vozač može omogućiti slanje
                        lokacije tijekom dostave. Dopuštenje za lokaciju možeš
                        promijeniti u postavkama preglednika.
                    </p>
                    <a
                        className="self-start font-medium underline underline-offset-4"
                        href="https://www.gredice.com/legalno/politika-privatnosti"
                        rel="noreferrer"
                    >
                        Politika privatnosti Gredica
                    </a>
                </Stack>
            </Stack>
        </main>
    );
}
