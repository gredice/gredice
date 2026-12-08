import { Globe, Home, Leaf, Mobile, People } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { FactRows } from '../../components/shared/FactRows';
import { TimelineStep } from '../../components/shared/TimelineStep';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { AboutFarmPhoto } from './AboutFarmPhoto';
import { AboutStoryPoints } from './AboutStoryPoints';

const growthPoints = [
    {
        key: 'location',
        content: (
            <>
                uzgajati povrće na <strong>drugoj lokaciji</strong>
            </>
        ),
    },
    {
        key: 'climate',
        content: (
            <>
                imati vrt u <strong>drukčijoj klimi</strong>
            </>
        ),
    },
    {
        key: 'everyday',
        content: (
            <>
                ili jednostavno imati vrt{' '}
                <strong>bliže svakodnevnom životu</strong>
            </>
        ),
    },
];

const gardenQualities = [
    { key: 'real', content: 'stvarni' },
    { key: 'local', content: 'lokalni' },
    { key: 'cared-for', content: 'održavani s pažnjom' },
];

const visionRows = [
    { term: 'Danas', value: '1 OPG u Bosiljevu' },
    { term: 'Razvijamo', value: 'mrežu malih OPG-ova' },
    { term: 'Cilj', value: 'vrt za sve, gdje god bili' },
];

/** The story of Gredice, from the idea to the vision, as a numbered timeline. */
export function AboutStory() {
    return (
        <section aria-labelledby="about-story-title" className="py-14 sm:py-20">
            <div className="flex flex-col gap-10">
                <LandingSectionHeader
                    id="about-story-title"
                    eyebrow="Naša priča"
                    title={
                        <>
                            Od ideje{' '}
                            <span className="text-brand">
                                do vrtova bez granica.
                            </span>
                        </>
                    }
                />

                <ol aria-label="Priča o Gredicama" className="flex flex-col">
                    <TimelineStep
                        step={1}
                        actor="Ideja"
                        actorIcon={<Home aria-hidden />}
                        title="Vrt bez selidbe na selo."
                        media={
                            <div className="flex min-h-48 items-center justify-center rounded-xl bg-muted p-5 dark:bg-accent">
                                <PublicGardenIllustration
                                    kind="care"
                                    className="size-40"
                                />
                            </div>
                        }
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            <strong>
                                Gredice su nastale iz želje za vlastitim vrtom —
                                čak i kad živiš u gradu.
                            </strong>{' '}
                            Za sve nas koji nemamo dvorište, ali imamo potrebu
                            da uzgajamo svoju hranu, znamo što jedemo i budemo
                            barem malo bliže prirodi.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Kroz Gredice smo stvorili način da imaš{' '}
                            <strong>svoj vrt bez obzira na lokaciju</strong>,
                            bez potrebe da imaš zemlju, alat ili slobodno
                            vrijeme svaki vikend.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={2}
                        actor="Kako se ideja razvila"
                        actorIcon={<Leaf aria-hidden />}
                        title="Jedan vrt. Više mogućnosti."
                        media={
                            <AboutStoryPoints
                                points={growthPoints}
                                closing="Gredice su postale fleksibilan koncept — vrt koji se prilagođava tebi, a ne obrnuto."
                            />
                        }
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Ubrzo smo shvatili da Gredice nisu samo za one bez
                            vrta. Sve više nam se javljaju i ljudi koji{' '}
                            <strong>već imaju vrt</strong>, ali žele:
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={3}
                        actor="Kako Gredice funkcioniraju"
                        actorIcon={<Mobile aria-hidden />}
                        title="Ti biraš vrt. Mi pazimo da uspije."
                        media={
                            <AboutStoryPoints
                                points={gardenQualities}
                                closing="Ti imaš svoj vrt, a mi se brinemo da on raste."
                            />
                        }
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Gredice povezuju ljude koji žele vrt s ljudima koji{' '}
                            <strong>znaju kako ga uzgojiti</strong>. Suradnjom s
                            lokalnim OPG-ovima stvaramo vrtove koji su:
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={4}
                        actor="Naš tim"
                        actorIcon={<People aria-hidden />}
                        highlighted
                        earth
                        title="Malo ljudi. Puno zemlje pod noktima."
                        media={<AboutFarmPhoto />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            <strong>Gredice tim je trenutno mali</strong>, ali
                            iza njega stoji puno rada, razmišljanja i stvarnog
                            iskustva.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Trenutno surađujemo s{' '}
                            <strong>jednim OPG-om u Bosiljevu</strong>, u
                            Bjelovarsko-bilogorskoj županiji, s kojim gradimo
                            temelje cijelog sustava — od uzgoja do povjerenja.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Ne gradimo brzo, nego{' '}
                            <strong>gradimo smisleno</strong>.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        step={5}
                        actor="Naša vizija"
                        actorIcon={<Globe aria-hidden />}
                        title="Vrtovi bez granica."
                        media={<FactRows rows={visionRows} />}
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Naš cilj je jednostavan, ali ambiciozan:{' '}
                            <strong>
                                omogućiti svima da imaju svoj vrt — gdje god
                                bili.
                            </strong>
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Zato Gredice razvijamo kao{' '}
                            <strong>mrežu suradnji s više malih OPG-ova</strong>{' '}
                            iz različitih krajeva i klima. Tako svatko može
                            imati vrt tamo gdje mu najviše odgovara — klimatski,
                            geografski ili životno.
                        </Typography>
                    </TimelineStep>
                </ol>
            </div>
        </section>
    );
}
