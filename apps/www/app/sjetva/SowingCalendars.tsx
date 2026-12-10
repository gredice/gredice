import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { KnownPages } from '../../src/KnownPages';
import { SowingCalendarCard } from './SowingCalendarCard';
import { SowingCalendarLegend } from './SowingCalendarLegend';
import {
    GrowthCalendarPreview,
    SowingCalendarPreview,
} from './SowingCalendarPreview';

const sowingLegend = [
    {
        dotClassName: 'bg-blue-400',
        name: 'Sijanje unutra',
        description: 'period sjetve u zatvorenom prije presađivanja.',
    },
    {
        dotClassName: 'bg-yellow-400',
        name: 'Sijanje vani',
        description: 'period kada je najbolje sijati sjeme na otvorenom.',
    },
    {
        dotClassName: 'bg-amber-600',
        name: 'Presađivanje',
        description: 'period presađivanja sadnica na stalno mjesto.',
    },
    {
        dotClassName: 'bg-lime-400',
        name: 'Berba',
        description: 'period kada je biljka spremna za berbu.',
    },
];

const growthLegend = [
    {
        dotClassName: 'bg-yellow-400',
        name: 'Klijanje',
        description: 'razdoblje od sjetve do pojave mlade biljke.',
    },
    {
        dotClassName: 'bg-blue-400',
        name: 'Rast',
        description: 'razdoblje razvoja korijena, stabljike i listova.',
    },
    {
        dotClassName: 'bg-lime-400',
        name: 'Berba',
        description: 'okvirni period kada se očekuje prinos ili berba.',
    },
];

// The previews size themselves for prose; here each fills its card. The
// calendars inside need 34rem, hence two columns only from `xl`.
const previewClassName = 'my-0 sm:w-full sm:min-w-0';

export function SowingCalendars() {
    return (
        <section
            aria-labelledby="sowing-calendars-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-8">
                <LandingSectionHeader
                    id="sowing-calendars-title"
                    eyebrow="Planiranje termina"
                    title="Dva kalendara za pravi trenutak"
                    description={
                        <>
                            Svaka biljka ima svoj kalendar sjetve. Za odabir
                            idealnog termina posjeti stranicu{' '}
                            <Link
                                href={KnownPages.Plants}
                                className="underline underline-offset-4"
                            >
                                biljaka
                            </Link>
                            , gdje možeš pročitati detaljne informacije o
                            vremenu sjetve, razmacima i potrebnoj njezi za svaku
                            biljku.
                        </>
                    }
                />
                <div className="grid gap-5 xl:grid-cols-2">
                    <SowingCalendarCard
                        id="kalendar-sjetve"
                        title="Kalendar sjetve"
                    >
                        <SowingCalendarPreview className={previewClassName} />
                        <SowingCalendarLegend
                            label="Legenda kalendara aktivnosti"
                            items={sowingLegend}
                        />
                        <Typography
                            level="body2"
                            secondary
                            className="text-pretty"
                        >
                            Imaj na umu da je kalendar sjetve orijentacijski i
                            da se može prilagoditi ovisno o vremenskim uvjetima
                            i dostupnosti te tvojim željama i radoznalosti.
                            Isprobaj različite kombinacije biljaka i odaberi
                            među dostupnim terminima za sjetvu.
                        </Typography>
                        <NavigatingButton
                            variant="link"
                            className="w-fit xl:mt-auto"
                            href={KnownPages.SowingCalendar}
                        >
                            Kalendar sjetve i sadnje za kontinentalnu Hrvatsku
                        </NavigatingButton>
                    </SowingCalendarCard>
                    <SowingCalendarCard
                        id="kalendar-rasta"
                        title="Kalendar rasta"
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Kalendar rasta prikazuje očekivane faze biljke ako
                            je posiješ danas. Pomaže ti vidjeti kada biljka
                            obično klija, kada najviše raste i kada može doći do
                            berbe, prema rasponima trajanja upisanima za svaku
                            biljku.
                        </Typography>
                        <GrowthCalendarPreview className={previewClassName} />
                        <SowingCalendarLegend
                            label="Legenda kalendara rasta"
                            items={growthLegend}
                        />
                        <Typography
                            level="body2"
                            secondary
                            className="text-pretty"
                        >
                            Ovaj kalendar je procjena, a stvarni razvoj može
                            odstupati zbog vremena, sezone, njege i sorte
                            biljke.
                        </Typography>
                    </SowingCalendarCard>
                </div>
            </div>
        </section>
    );
}
