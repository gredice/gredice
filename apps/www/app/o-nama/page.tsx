import { Container } from '@gredice/ui/Container';
import {
    GameCommunityIcon,
    GameGlobeIcon,
    GameIdeaIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { MapPin } from '@gredice/ui/icons';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import PartnerFarmVisual from '../../assets/PartnerFarmVisual.webp';
import { CtaBand } from '../../components/shared/CtaBand';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { HighlightChip } from '../../components/shared/HighlightChip';
import { WhatsAppCard } from '../../components/social/WhatsAppCard';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { AboutValueCard } from './AboutValueCard';

export const metadata = createPublicMetadata({
    title: 'O nama',
    description:
        'Upoznaj Gredice d.o.o. i saznaj kako na partnerskom OPG-u u Bosiljevu uzgajamo povrće iz tvojeg vrta.',
    path: KnownPages.AboutUs,
    eyebrow: 'O Gredicama',
});

function SectionHeader({
    children,
    subheader,
}: {
    children: React.ReactNode;
    subheader?: string;
}) {
    return (
        <Stack>
            <Typography level="h3" component="h2">
                {children}
            </Typography>
            {subheader && (
                <Typography level="body2" className="leading-none">
                    {subheader}
                </Typography>
            )}
        </Stack>
    );
}

export default function AboutUsPage() {
    return (
        <Container maxWidth="md" padded={false}>
            <Stack spacing={16}>
                <PageHeader
                    highlight={
                        <HighlightChip icon={<MapPin aria-hidden />}>
                            Partnerski OPG u Bosiljevu
                        </HighlightChip>
                    }
                    visual={
                        <Image
                            src={PartnerFarmVisual}
                            alt="Ilustracija partnerskog OPG-a s podignutim gredicama"
                            sizes="(min-width: 768px) 192px, 100vw"
                            className="h-48 w-full object-contain p-2 md:size-48"
                            preload
                        />
                    }
                    header="O nama"
                    subHeader="Tvoj vrt, gdje god bio 🌱"
                    padded
                />

                <Typography level="body1">
                    Gredice vodi <strong>Gredice d.o.o.</strong> sa sjedištem u
                    Zagrebu. U aplikaciji biraš što će rasti u tvojoj gredici, a
                    partnerski OPG u Bosiljevu obavlja sadnju, njegu i berbu.
                    Pogledaj{' '}
                    <a className="underline" href={KnownPages.LegalCompany}>
                        službene podatke o tvrtki
                    </a>{' '}
                    ili nam se{' '}
                    <a className="underline" href={KnownPages.Contact}>
                        javi s pitanjem
                    </a>
                    .
                </Typography>

                {/* Ideja */}
                <Stack spacing={6}>
                    <SectionHeader subheader="Vrt bez selidbe na selo.">
                        Ideja
                    </SectionHeader>
                    <Typography level="body1">
                        <strong>
                            Gredice su nastale iz želje za vlastitim vrtom — čak
                            i kad živiš u gradu.
                        </strong>{' '}
                        Za sve nas koji nemamo dvorište, ali imamo potrebu da
                        uzgajamo svoju hranu, znamo što jedemo i budemo barem
                        malo bliže prirodi.
                    </Typography>
                    <Typography level="body1">
                        Kroz Gredice smo stvorili način da imaš{' '}
                        <strong>svoj vrt bez obzira na lokaciju</strong>, bez
                        potrebe da imaš zemlju, alat ili slobodno vrijeme svaki
                        vikend.
                    </Typography>
                </Stack>

                {/* Kako se ideja razvila */}
                <Stack spacing={6}>
                    <SectionHeader subheader="Jedan vrt. Više mogućnosti.">
                        Kako se ideja razvila
                    </SectionHeader>
                    <Typography level="body1">
                        Ubrzo smo shvatili da Gredice nisu samo za one bez vrta.
                        Sve više nam se javljaju i ljudi koji{' '}
                        <strong>već imaju vrt</strong>, ali žele:
                    </Typography>
                    <ul className="list-disc pl-6 space-y-1">
                        <li>
                            <Typography level="body1">
                                uzgajati povrće na{' '}
                                <strong>drugoj lokaciji</strong>
                            </Typography>
                        </li>
                        <li>
                            <Typography level="body1">
                                imati vrt u <strong>drukčijoj klimi</strong>
                            </Typography>
                        </li>
                        <li>
                            <Typography level="body1">
                                ili jednostavno imati vrt{' '}
                                <strong>bliže svakodnevnom životu</strong>
                            </Typography>
                        </li>
                    </ul>
                    <Typography level="body1">
                        Gredice su postale fleksibilan koncept — vrt koji se
                        prilagođava tebi, a ne obrnuto.
                    </Typography>
                </Stack>

                {/* Kako Gredice funkcioniraju */}
                <Stack spacing={6}>
                    <SectionHeader subheader="Ti biraš vrt. Mi pazimo da uspije.">
                        Kako Gredice funkcioniraju
                    </SectionHeader>
                    <Typography level="body1">
                        Gredice povezuju ljude koji žele vrt s ljudima koji{' '}
                        <strong>znaju kako ga uzgojiti</strong>. Suradnjom s
                        lokalnim OPG-ovima stvaramo vrtove koji su:
                    </Typography>
                    <ul className="list-disc pl-6 space-y-1">
                        <li>
                            <Typography level="body1">stvarni</Typography>
                        </li>
                        <li>
                            <Typography level="body1">lokalni</Typography>
                        </li>
                        <li>
                            <Typography level="body1">
                                održavani s pažnjom
                            </Typography>
                        </li>
                    </ul>
                    <Typography level="body1">
                        Ti imaš svoj vrt, a mi se brinemo da on raste.
                    </Typography>
                </Stack>

                {/* Naš tim */}
                <Stack spacing={6}>
                    <SectionHeader subheader="Malo ljudi. Puno zemlje pod noktima.">
                        Naš tim
                    </SectionHeader>
                    <Typography level="body1">
                        <strong>Gredice tim je trenutno mali</strong>, ali iza
                        njega stoji puno rada, razmišljanja i stvarnog iskustva.
                    </Typography>
                    <Typography level="body1">
                        Trenutno surađujemo s{' '}
                        <strong>jednim OPG-om u Bosiljevu</strong>, u
                        Bjelovarsko-bilogorskoj županiji, s kojim gradimo
                        temelje cijelog sustava — od uzgoja do povjerenja.
                    </Typography>
                    <Typography level="body1">
                        Ne gradimo brzo, nego <strong>gradimo smisleno</strong>.
                    </Typography>
                </Stack>

                {/* Naša vizija */}
                <Stack spacing={6}>
                    <SectionHeader subheader="Vrtovi bez granica.">
                        Naša vizija
                    </SectionHeader>
                    <Typography level="body1">
                        Naš cilj je jednostavan, ali ambiciozan:{' '}
                        <strong>
                            omogućiti svima da imaju svoj vrt — gdje god bili.
                        </strong>
                    </Typography>
                    <Typography level="body1">
                        Zato Gredice razvijamo kao{' '}
                        <strong>mrežu suradnji s više malih OPG-ova</strong> iz
                        različitih krajeva i klima. Tako svatko može imati vrt
                        tamo gdje mu najviše odgovara — klimatski, geografski
                        ili životno.
                    </Typography>
                </Stack>

                {/* Naše vrijednosti */}
                <Stack spacing={8}>
                    <SectionHeader>Naše vrijednosti</SectionHeader>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <AboutValueCard
                            icon={
                                <GameSeedlingIcon
                                    aria-hidden
                                    className="size-16"
                                />
                            }
                            title="Lokalno i održivo"
                            description="Radimo s malim OPG-ovima i vjerujemo u lokalnu proizvodnju, pošten odnos i dugoročnu održivost."
                            microCopy="Malo lokalno. Velika razlika."
                        />
                        <AboutValueCard
                            icon={
                                <GameCommunityIcon
                                    aria-hidden
                                    className="size-16"
                                />
                            }
                            title="Povjerenje i transparentnost"
                            description="Tvoj vrt je stvaran. Znaš gdje je, tko ga uzgaja i kako."
                            microCopy="Bez skrivenih slojeva."
                        />
                        <AboutValueCard
                            icon={
                                <GameGlobeIcon
                                    aria-hidden
                                    className="size-16"
                                />
                            }
                            title="Dostupnost svima"
                            description="Vrt ne smije biti luksuz. Gredice postoje kako bi vrt bio dostupan svima — bez obzira gdje živiš."
                            microCopy="Vrt za grad, selo i sve između."
                        />
                        <AboutValueCard
                            icon={
                                <GameIdeaIcon aria-hidden className="size-16" />
                            }
                            title="Pametna tehnologija"
                            description="Koristimo tehnologiju da bismo pojednostavili vrtlarenje, ne da bismo ga udaljili od prirode."
                            microCopy="Tehnologija u službi zemlje."
                        />
                    </div>
                </Stack>

                {/* CTA - Contact */}
                <Stack spacing={4}>
                    <Typography level="h5">
                        Imaš pitanja ili želiš surađivati?
                    </Typography>
                    <WhatsAppCard />
                </Stack>

                <CtaBand
                    id="about-cta-title"
                    title="Zasadi svoj vrt s nama."
                    description="Složi svoju gredicu u aplikaciji, a tim na partnerskom OPG-u pobrinut će se za sve ostalo."
                    secondaryAction={{
                        href: `${KnownPages.Landing}#kako-funkcionira`,
                        label: 'Kako funkcionira',
                    }}
                />

                {/* Feedback */}
                <Row spacing={4} className="mt-4">
                    <Typography level="body1">
                        Jesu li ti informacije korisne?
                    </Typography>
                    <FeedbackModal topic="www/about-us" />
                </Row>
            </Stack>
        </Container>
    );
}
