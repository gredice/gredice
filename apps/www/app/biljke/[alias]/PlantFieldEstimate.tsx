import { calculatePlantsPerField, FIELD_SIZE_LABEL } from '@gredice/js/plants';
import { GameRulerIcon } from '@gredice/ui/GameIcons';
import { PlantGridIcon } from '@gredice/ui/GridIcons';
import { AttributeCard } from '../../../components/attributes/DetailCard';
import { KnownPages } from '../../../src/KnownPages';

export function PlantFieldEstimate({
    distance,
    plantName,
}: {
    distance?: number | null;
    plantName: string;
}) {
    if (!distance || distance < 0 || !Number.isFinite(distance)) return null;
    const { totalPlants } = calculatePlantsPerField(distance, plantName);
    return (
        <>
            <AttributeCard
                icon={<PlantGridIcon totalPlants={totalPlants} />}
                header="Broj biljaka po polju"
                subheader={FIELD_SIZE_LABEL}
                value={totalPlants}
                description="Gredica od 2 × 1 m ima 18 polja. Prikazani broj biljaka je procjena."
                navigateHref={KnownPages.RaisedBeds}
                navigateLabel="Više o gredicama"
            />
            <AttributeCard
                icon={<GameRulerIcon aria-hidden />}
                header="Razmak u aplikaciji"
                value={`${distance.toLocaleString('hr-HR')} cm`}
            />
            <p className="col-span-full text-sm text-secondary-foreground">
                Razmak na gredici ovisi o sorti i načinu uzgoja.
            </p>
        </>
    );
}
