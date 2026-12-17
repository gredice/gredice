import {
    GameLeafIcon,
    GameSeedlingIcon,
    GameSunIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { SowingSeasonCard } from './SowingSeasonCard';

export function SowingSeasonalBenefits({
    freeWateringOperationLabel,
}: {
    freeWateringOperationLabel: string;
}) {
    return (
        <section
            aria-labelledby="sowing-benefits-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-8">
                <LandingSectionHeader
                    id="sowing-benefits-title"
                    eyebrow="Sezonske pogodnosti"
                    title="Besplatna zalijevanja po gredici i sezoni"
                    description={
                        <>
                            Nakon prve evidentirane sjetve u sezoni gredica
                            dobiva niz zalijevanja &quot;
                            <strong>{freeWateringOperationLabel}</strong>&quot;
                            bez dodatne naknade.
                        </>
                    }
                />
                <div className="grid gap-5 md:grid-cols-3">
                    <SowingSeasonCard
                        icon={<GameSeedlingIcon />}
                        title="Od ožujka do svibnja"
                        count={3}
                        unit="besplatna zalijevanja"
                        detail="Zalijevanje se planira svaki drugi dan."
                        example="Ako je prva proljetna sjetva 1. travnja, termini su 1., 3. i 5. travnja."
                    />
                    <SowingSeasonCard
                        icon={<GameSunIcon />}
                        title="Od lipnja do kolovoza"
                        count={5}
                        unit="besplatnih zalijevanja"
                        detail="Zalijevanje se planira svaki dan."
                        example="Ako je prva ljetna sjetva 8. lipnja, termini su od 8. do 12. lipnja."
                    />
                    <SowingSeasonCard
                        icon={<GameLeafIcon />}
                        title="Od rujna do studenoga"
                        count={3}
                        unit="besplatna zalijevanja"
                        detail="Zalijevanje se planira svaki drugi dan."
                        example="Ako je prva jesenska sjetva 10. rujna, termini su 10., 12. i 14. rujna."
                    />
                </div>
                <Typography level="body2" secondary className="text-pretty">
                    Nova sjetva na istoj gredici u istoj sezoni ne produljuje
                    pogodnost. Već zakazano zalijevanje iste vrste za isti dan
                    ne ponavlja se. Od prosinca do veljače ova pogodnost ne
                    vrijedi. Provjeri raspored u aplikaciji i po potrebi naruči
                    dodatno zalijevanje prema cjeniku.
                </Typography>
            </div>
        </section>
    );
}
