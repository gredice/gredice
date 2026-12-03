import { Container } from '@gredice/ui/Container';
import {
    GameCalendarIcon,
    GameIdeaIcon,
    GameJournalIcon,
    GameLeafIcon,
    GameReceiptIcon,
    GameSeedlingIcon,
    GameSunflowerIcon,
    GameSunIcon,
} from '@gredice/ui/GameIcons';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { StyledHtml } from '@gredice/ui/StyledHtml';
import { Typography } from '@gredice/ui/Typography';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { CtaBand } from '../../components/shared/CtaBand';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { formatPrice } from '../../lib/formatPrice';
import { getOperationsData } from '../../lib/plants/getOperationsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { sunflowersPerEuro } from '../../lib/sunflowerRate';
import { KnownPages } from '../../src/KnownPages';
import { getLandingPricing } from '../getLandingPricing';
import {
    GrowthCalendarPreview,
    SowingCalendarPreview,
} from './SowingCalendarPreview';

export const metadata = createPublicMetadata({
    title: 'Sjetva biljaka',
    description:
        'Saznaj kako funkcionira sjetva biljaka u Gredicama, koliko košta i koje sezonske pogodnosti dobivaš.',
    path: KnownPages.Sowing,
    eyebrow: 'Planiranje vrta',
});

const DEFAULT_FREE_WATERING_OPERATION_LABEL = 'Površinsko zalijevanje (20 L)';
const FREE_WATERING_OPERATION_ID = 274;
const sunflowerFormatter = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 0,
});

export default async function SowingPage() {
    const [operationsData, pricing] = await Promise.all([
        getOperationsData(),
        getLandingPricing(),
    ]);
    // Same starting price the landing page and /cjenik quote.
    const minPlantPrice = pricing?.minPlantPrice;
    const freeWateringOperationLabel =
        operationsData.find(
            (operation) => operation.id === FREE_WATERING_OPERATION_ID,
        )?.information.label ?? DEFAULT_FREE_WATERING_OPERATION_LABEL;

    return (
        <Container maxWidth="md" padded={false}>
            <Stack spacing={8}>
                <PageHeader
                    header="Sjetva biljaka"
                    visual={
                        <PublicGardenIllustration
                            kind="sowing"
                            loading="eager"
                        />
                    }
                    subHeader="Sve o naručivanju sjetve, cijeni i sezonskim pogodnostima."
                    padded
                />
                <StyledHtml size="md">
                    <p>
                        Sjetva je prvi korak prema novoj berbi u tvojoj gredici.
                        Putem{' '}
                        <a href={KnownPages.GardenApp}>aplikacije Gredice</a>{' '}
                        možeš naručiti sjetvu biljka u tvojoj gredici i
                        prepustiti našem timu da pripremi zemlju, posije
                        odabrane biljke i prati njihov rast.
                    </p>
                    <h2>
                        <GameReceiptIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Cijena sjetve
                    </h2>
                    <p>
                        {typeof minPlantPrice === 'number' ? (
                            <>
                                Sjetva se naplaćuje po biljci i trenutno iznosi
                                minimalno{' '}
                                <span className="whitespace-nowrap">
                                    {formatPrice(minPlantPrice)}
                                </span>{' '}
                                ili{' '}
                                {sunflowerFormatter.format(
                                    minPlantPrice * sunflowersPerEuro,
                                )}{' '}
                                <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                                .
                            </>
                        ) : (
                            'Sjetva se naplaćuje po biljci.'
                        )}{' '}
                        Cijena uključuje nabavu sjemena, pripremu tla i
                        evidenciju radnje u aplikaciji, tako da u svakom
                        trenutku znaš što je posađeno u tvojoj gredici.
                    </p>
                    <p>
                        Točna cijena sjetve može varirati ovisno o vrsti biljke
                        i dostupnosti sjemena. Točne informacije o cijeni svake
                        biljke možeš pronaći na stranici{' '}
                        <a href={KnownPages.Plants}>biljaka</a>.
                    </p>
                    <h2 id="zakazivanje">
                        <GameJournalIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Zakazivanje
                    </h2>
                    <p>
                        Sjetvu možeš zakazati najranije za sutra. Od 1. prosinca
                        do kraja veljače možeš odabrati termin do{' '}
                        <strong>180 dana unaprijed</strong>. Od ožujka do kraja
                        studenoga najkasniji termin je tri kalendarska mjeseca
                        od sutra. Potvrđene i nadolazeće radnje možeš pregledati
                        u aplikaciji.
                    </p>
                    <h2 id="kalendar-sjetve">
                        <GameCalendarIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Kalendar sjetve
                    </h2>
                    <p>
                        Svaka biljka ima svoj kalendar sjetve. Za odabir
                        idealnog termina posjeti stranicu{' '}
                        <a href={KnownPages.Plants}>biljaka</a>, gdje možeš
                        pročitati detaljne informacije o vremenu sjetve,
                        razmacima i potrebnoj njezi za svaku biljku.
                    </p>
                    <SowingCalendarPreview />
                    <p>
                        Za regionalne preporuke i objašnjenja radnji otvori{' '}
                        <a href={KnownPages.SowingCalendar}>
                            kalendar sjetve i sadnje za kontinentalnu Hrvatsku
                        </a>
                        .
                    </p>
                    <p>Legenda kalendara aktivnosti:</p>
                    <ul>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-blue-400 align-middle"
                            />
                            <strong>Sijanje unutra</strong> — period sjetve u
                            zatvorenom prije presađivanja.
                        </li>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-yellow-400 align-middle"
                            />
                            <strong>Sijanje vani</strong> — period kada je
                            najbolje sijati sjeme na otvorenom.
                        </li>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-amber-600 align-middle"
                            />
                            <strong>Presađivanje</strong> — period presađivanja
                            sadnica na stalno mjesto.
                        </li>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-lime-400 align-middle"
                            />
                            <strong>Berba</strong> — period kada je biljka
                            spremna za berbu.
                        </li>
                    </ul>
                    <p>
                        Imaj na umu da je kalendar sjetve orijentacijski i da se
                        može prilagoditi ovisno o vremenskim uvjetima i
                        dostupnosti te tvojim željama i radoznalosti. Isprobaj
                        različite kombinacije biljaka i odaberi među dostupnim
                        terminima za sjetvu.
                    </p>
                    <h2 id="kalendar-rasta">
                        <GameLeafIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Kalendar rasta
                    </h2>
                    <p>
                        Kalendar rasta prikazuje očekivane faze biljke ako je
                        posiješ danas. Pomaže ti vidjeti kada biljka obično
                        klija, kada najviše raste i kada može doći do berbe,
                        prema rasponima trajanja upisanima za svaku biljku.
                    </p>
                    <GrowthCalendarPreview />
                    <p>Legenda kalendara rasta:</p>
                    <ul>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-yellow-400 align-middle"
                            />
                            <strong>Klijanje</strong> — razdoblje od sjetve do
                            pojave mlade biljke.
                        </li>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-blue-400 align-middle"
                            />
                            <strong>Rast</strong> — razdoblje razvoja korijena,
                            stabljike i listova.
                        </li>
                        <li>
                            <span
                                aria-hidden
                                className="mr-2 inline-block size-3 rounded-full bg-lime-400 align-middle"
                            />
                            <strong>Berba</strong> — okvirni period kada se
                            očekuje prinos ili berba.
                        </li>
                    </ul>
                    <p>
                        Ovaj kalendar je procjena, a stvarni razvoj može
                        odstupati zbog vremena, sezone, njege i sorte biljke.
                    </p>
                    <h2>
                        <GameSeedlingIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Proljetne pogodnosti
                    </h2>
                    <p>
                        Tijekom proljeća svaka naručena sjetva donosi besplatno
                        3 zalijevanja* &quot;
                        <strong>{freeWateringOperationLabel}</strong>
                        &quot; za podignutu gredicu, pri čemu se zalijevanje
                        obavlja svaki drugi dan.
                    </p>
                    <small>
                        *{' '}
                        <i>
                            Ako posiješ novu biljku dok je prethodni besplatni
                            period još aktivan, zalijevanje se produžuje. Na
                            primjer, ako tijekom 6 uzastopnih dana siješ po
                            jednu biljku, imat ćeš ukupno 12 besplatnih
                            zalijevanja.
                        </i>
                    </small>
                    <h2>
                        <GameSunIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Ljetne pogodnosti
                    </h2>
                    <p>
                        Tijekom ljeta svaka naručena sjetva donosi besplatno 5
                        zalijevanja* &quot;
                        <strong>{freeWateringOperationLabel}</strong>
                        &quot; za podignutu gredicu.
                    </p>
                    <small>
                        *{' '}
                        <i>
                            Ako posiješ novu biljku dok je prethodni besplatni
                            period još aktivan, zalijevanje se produžuje. Na
                            primjer, ako tijekom 5 uzastopnih dana siješ po
                            jednu biljku, imat ćeš ukupno 10 dana besplatnog
                            zalijevanja.
                        </i>
                    </small>
                    <h2>
                        <GameLeafIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Jesenske pogodnosti
                    </h2>
                    <p>
                        Tijekom jeseni svaka naručena sjetva donosi besplatno 3
                        zalijevanja* &quot;
                        <strong>{freeWateringOperationLabel}</strong>
                        &quot; za podignutu gredicu, pri čemu se zalijevanje
                        obavlja svaki drugi dan.
                    </p>
                    <small>
                        *{' '}
                        <i>
                            Ako posiješ novu biljku dok je prethodni besplatni
                            period još aktivan, zalijevanje se produžuje. Na
                            primjer, ako tijekom 6 uzastopnih dana siješ po
                            jednu biljku, imat ćeš ukupno 12 besplatnih
                            zalijevanja.
                        </i>
                    </small>
                    <h2>
                        <GameIdeaIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Sljedeći koraci
                    </h2>
                    <p>
                        Kada biljke niknu, možeš nastaviti planirati ostale
                        radnje poput prihrane ili berbe izravno u aplikaciji. Za
                        pregled svih dostupnih aktivnosti posjeti stranicu{' '}
                        <a href={KnownPages.Operations}>radnji</a>.
                    </p>
                </StyledHtml>
                <RelatedFaq placement="sowing" />
                <CtaBand
                    id="sowing-cta-title"
                    title="Posij prvu biljku u svoju gredicu."
                    description="Odaberi biljke u aplikaciji, a mi pripremamo tlo, sijemo i brinemo o njima."
                    secondaryAction={{
                        href: KnownPages.Plants,
                        label: 'Pogledaj biljke',
                    }}
                />
                <Row spacing={4} className="mt-4">
                    <Typography level="body1">
                        Jesu li ti informacije korisne?
                    </Typography>
                    <FeedbackModal topic="www/sowing" />
                </Row>
            </Stack>
        </Container>
    );
}
