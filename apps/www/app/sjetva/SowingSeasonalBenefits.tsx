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
                    title="Besplatna zalijevanja"
                    description={
                        <>
                            Pogodnost vrijedi za prvu sjetvu na gredici u svakoj
                            sezoni. U rasporedu potraži „
                            <strong>{freeWateringOperationLabel}</strong>”.
                        </>
                    }
                />
                <div className="grid gap-5 md:grid-cols-3">
                    <SowingSeasonCard
                        icon={<GameSeedlingIcon />}
                        title="Od ožujka do svibnja"
                        count={3}
                        detail="Svaki drugi dan"
                    />
                    <SowingSeasonCard
                        icon={<GameSunIcon />}
                        title="Od lipnja do kolovoza"
                        count={5}
                        detail="Svaki dan"
                    />
                    <SowingSeasonCard
                        icon={<GameLeafIcon />}
                        title="Od rujna do studenoga"
                        count={3}
                        detail="Svaki drugi dan"
                    />
                </div>
                <Typography level="body2" secondary className="text-pretty">
                    Ponovna sjetva na istoj gredici ne produljuje pogodnost. Već
                    zakazano zalijevanje ne ponavljamo isti dan. Od prosinca do
                    veljače nema besplatnih zalijevanja.
                </Typography>
            </div>
        </section>
    );
}
