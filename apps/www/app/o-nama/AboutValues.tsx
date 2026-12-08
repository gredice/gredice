import {
    GameCommunityIcon,
    GameGlobeIcon,
    GameIdeaIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { AboutValueCard } from './AboutValueCard';

export function AboutValues() {
    return (
        <section
            aria-labelledby="about-values-title"
            className="pb-14 sm:pb-20"
        >
            <div className="flex flex-col gap-10">
                <LandingSectionHeader
                    id="about-values-title"
                    eyebrow="Što nas vodi"
                    title="Naše vrijednosti"
                />
                <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
                    <AboutValueCard
                        icon={
                            <GameSeedlingIcon aria-hidden className="size-14" />
                        }
                        title="Lokalno i održivo"
                        description="Radimo s malim OPG-ovima i vjerujemo u lokalnu proizvodnju, pošten odnos i dugoročnu održivost."
                        microCopy="Malo lokalno. Velika razlika."
                    />
                    <AboutValueCard
                        icon={
                            <GameCommunityIcon
                                aria-hidden
                                className="size-14"
                            />
                        }
                        title="Povjerenje i transparentnost"
                        description="Tvoj vrt je stvaran. Znaš gdje je, tko ga uzgaja i kako."
                        microCopy="Bez skrivenih slojeva."
                    />
                    <AboutValueCard
                        icon={<GameGlobeIcon aria-hidden className="size-14" />}
                        title="Dostupnost svima"
                        description="Vrt ne smije biti luksuz. Gredice postoje kako bi vrt bio dostupan svima — bez obzira gdje živiš."
                        microCopy="Vrt za grad, selo i sve između."
                    />
                    <AboutValueCard
                        icon={<GameIdeaIcon aria-hidden className="size-14" />}
                        title="Pametna tehnologija"
                        description="Koristimo tehnologiju da bismo pojednostavili vrtlarenje, ne da bismo ga udaljili od prirode."
                        microCopy="Tehnologija u službi zemlje."
                    />
                </ul>
            </div>
        </section>
    );
}
