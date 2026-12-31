import { REFERRAL_REWARD_AMOUNT } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Container } from '@gredice/ui/Container';
import {
    GameCommunityIcon,
    GameGiftIcon,
    GameMailboxIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { SunflowerMascot3D } from '@gredice/ui/SunflowerVisuals';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { RewardsNav } from '../../components/shared/RewardsNav';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { formatPrice } from '../../lib/formatPrice';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { sunflowerRateLabel, sunflowersPerEuro } from '../../lib/sunflowerRate';
import { KnownPages } from '../../src/KnownPages';

const combinedReferralReward = REFERRAL_REWARD_AMOUNT * 2;
const combinedRewardValue = combinedReferralReward / sunflowersPerEuro;
const formattedReferralReward = new Intl.NumberFormat('hr-HR').format(
    REFERRAL_REWARD_AMOUNT,
);
const formattedCombinedReferralReward = new Intl.NumberFormat('hr-HR').format(
    combinedReferralReward,
);
const referralMetadataDescription = `Program preporuka za Gredice: podijeli ili iskoristi kod i saznaj kako jedna preporuka donosi ukupno ${formattedCombinedReferralReward} 🌻 nagrade.`;

export const metadata = createPublicMetadata({
    title: 'Preporuke',
    description: referralMetadataDescription,
    path: KnownPages.Referrals,
    eyebrow: 'Program preporuka',
    keywords: [
        'Gredice',
        'program preporuka',
        'kod preporuke',
        'nagrade',
        'vrt aplikacija',
    ],
});

const referralSteps = [
    {
        title: 'Pošalji pozivnicu',
        icon: GameMailboxIcon,
        text: 'Kopiraj svoj kod ili poveznicu u vrtu. Pozivnicu možeš poslati i većem broju prijatelja.',
    },
    {
        title: 'Prva sadnja',
        icon: GameSeedlingIcon,
        text: 'Pozvana osoba unosi tvoj kod i sadi prvo povrće. Kod može unijeti i ako već ima aktivnu gredicu.',
    },
    {
        title: 'Nagrada za oboje',
        icon: GameGiftIcon,
        text: `Na svaki račun stiže po ${formattedReferralReward} suncokreta. Možete ih iskoristiti za sadnju, njegu i berbu.`,
    },
];

export default function ReferralsLandingPage() {
    return (
        <Container
            maxWidth="lg"
            padded={false}
            className="space-y-8 py-8 sm:py-12"
        >
            <PublicBreadcrumbs
                items={[
                    { label: 'Početna', href: KnownPages.Landing },
                    { label: 'Preporuke' },
                ]}
            />
            <header className="grid items-center gap-6 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
                <div>
                    <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                        <GameCommunityIcon aria-hidden className="size-6" />
                        Pozovi prijatelje u vrt
                    </p>
                    <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                        Preporuke
                    </h1>
                    <p className="mt-4 max-w-xl text-muted-foreground sm:text-lg">
                        Kad prijatelj iskoristi tvoj kod i posadi prvo povrće,
                        svatko od vas dobiva{' '}
                        <strong className="text-foreground">
                            {formattedReferralReward} suncokreta
                        </strong>
                        .
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <Button href={KnownPages.GardenReferrals}>
                            Otvori preporuke u vrtu
                        </Button>
                        <Button href={KnownPages.Sunflowers} variant="outlined">
                            O suncokretima
                        </Button>
                    </div>
                </div>
                <div className="earth-card flex items-center gap-4 rounded-2xl border border-b-4 p-5 sm:gap-6 sm:p-6">
                    <SunflowerMascot3D
                        expression="gift"
                        aria-hidden
                        className="size-20 shrink-0 sm:size-32"
                    />
                    <div>
                        <p className="text-sm font-medium">Zajedno dobivate</p>
                        <p className="my-1 text-xl font-semibold leading-tight sm:text-2xl">
                            {formattedCombinedReferralReward} suncokreta
                        </p>
                        <p className="text-sm">
                            Oko {formatPrice(combinedRewardValue)} za vrtne
                            radnje prema omjeru {sunflowerRateLabel}.
                        </p>
                    </div>
                </div>
            </header>

            <RewardsNav current="referrals" />

            <section aria-labelledby="preporuke-koraci">
                <h2
                    id="preporuke-koraci"
                    className="text-2xl font-semibold tracking-tight"
                >
                    Kako funkcioniraju preporuke
                </h2>
                <ol className="mt-5 grid gap-6 md:grid-cols-3">
                    {referralSteps.map(({ title, text, icon: Icon }, index) => (
                        <li
                            key={title}
                            className="flex items-start gap-4 md:block"
                        >
                            <Icon
                                aria-hidden
                                className="size-14 shrink-0 md:mb-3 md:size-20"
                            />
                            <div>
                                <h3 className="text-lg font-semibold">
                                    {index + 1}. {title}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                    {text}
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            <div className="grid gap-6 rounded-2xl bg-muted/50 p-5 sm:p-8 md:grid-cols-2 md:gap-10">
                <section className="flex flex-col items-start gap-3">
                    <h2 className="text-xl font-semibold">Daješ preporuku</h2>
                    <p className="mb-2 leading-relaxed">
                        Isti kod možeš podijeliti s više osoba. Svaki račun ima
                        jedinstven kod koji možeš promijeniti dok nemaš aktivnu
                        gredicu.
                    </p>
                    <Button
                        className="mt-auto"
                        href={KnownPages.GardenReferrals}
                    >
                        Otvori i podijeli kod
                    </Button>
                </section>
                <section className="flex flex-col items-start gap-3">
                    <h2 className="text-xl font-semibold">Primaš preporuku</h2>
                    <p className="mb-2 leading-relaxed">
                        Po računu možeš iskoristiti jedan kod prijatelja.
                        Uneseni kod možeš promijeniti dok nagrada ne bude
                        dodijeljena. Ne možeš upotrijebiti vlastiti kod ni
                        uzvratiti preporuku istom računu.
                    </p>
                    <Button
                        className="mt-auto"
                        href={KnownPages.GardenReferrals}
                    >
                        Otvori i unesi kod
                    </Button>
                </section>
            </div>

            <div className="flex flex-wrap items-center gap-4">
                <p>Jesu li ti informacije korisne?</p>
                <FeedbackModal topic="www/referrals" />
            </div>
        </Container>
    );
}
