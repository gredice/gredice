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
                    title="Besplatna zalijevanja uz svaku sjetvu"
                    description={
                        <>
                            Od proljeća do jeseni svaka naručena sjetva donosi
                            besplatna zalijevanja &quot;
                            <strong>{freeWateringOperationLabel}</strong>&quot;
                            za podignutu gredicu.
                        </>
                    }
                />
                <div className="grid gap-5 md:grid-cols-3">
                    <SowingSeasonCard
                        icon={<GameSeedlingIcon />}
                        title="Proljetne pogodnosti"
                        count={3}
                        unit="besplatna zalijevanja"
                        detail="Zalijevanje se obavlja svaki drugi dan."
                        example="Na primjer, ako tijekom 6 uzastopnih dana siješ po jednu biljku, imat ćeš ukupno 12 besplatnih zalijevanja."
                    />
                    <SowingSeasonCard
                        icon={<GameSunIcon />}
                        title="Ljetne pogodnosti"
                        count={5}
                        unit="besplatnih zalijevanja"
                        detail="Uz svaku naručenu sjetvu tijekom ljeta."
                        example="Na primjer, ako tijekom 5 uzastopnih dana siješ po jednu biljku, imat ćeš ukupno 10 dana besplatnog zalijevanja."
                    />
                    <SowingSeasonCard
                        icon={<GameLeafIcon />}
                        title="Jesenske pogodnosti"
                        count={3}
                        unit="besplatna zalijevanja"
                        detail="Zalijevanje se obavlja svaki drugi dan."
                        example="Na primjer, ako tijekom 6 uzastopnih dana siješ po jednu biljku, imat ćeš ukupno 12 besplatnih zalijevanja."
                    />
                </div>
                <Typography level="body2" secondary className="text-pretty">
                    Ako posiješ novu biljku dok je prethodni besplatni period
                    još aktivan, zalijevanje se produžuje.
                </Typography>
            </div>
        </section>
    );
}
