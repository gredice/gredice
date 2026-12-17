import { calculatePlantsPerField, FIELD_SIZE_LABEL } from '@gredice/js/plants';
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
        <AttributeCard
            icon={<PlantGridIcon totalPlants={totalPlants} />}
            header="Procjena broja biljaka u polju"
            subheader={`Polje u aplikaciji · ${FIELD_SIZE_LABEL}`}
            value={totalPlants}
            description="Standardna gredica od 2 × 1 m ima 18 polja za planiranje sadnje. Broj biljaka u prikazu ovisi o razmaku u aplikaciji. Cijena se obračunava po naručenoj sadnji."
            navigateHref={KnownPages.RaisedBeds}
            navigateLabel="Više o gredicama"
        />
    );
}
