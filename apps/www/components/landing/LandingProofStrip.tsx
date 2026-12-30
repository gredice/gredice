import { CountingNumber } from '@gredice/ui/CountingNumber';
import { getPlantStatistics } from '../../app/getPlantStatistics';
import { FactStrip } from '../shared/FactStrip';

export async function LandingProofStrip() {
    const statistics = await getPlantStatistics();
    if (!statistics) {
        return null;
    }

    const counts = [
        {
            key: 'planted',
            value: statistics.totalPlantedPlants,
            label: 'posađenih biljaka u vrtovima korisnika',
        },
        {
            key: 'plants',
            value: statistics.totalPlants,
            label: 'dostupnih biljaka, začina i cvijeća',
        },
        {
            key: 'sorts',
            value: statistics.totalPlantSorts,
            label: 'dostupnih sorti za tvoje gredice',
        },
    ];

    return (
        <FactStrip
            label="Gredice u brojkama"
            facts={[
                ...counts.map((count) => ({
                    key: count.key,
                    label: count.label,
                    value: (
                        <CountingNumber number={count.value} inView>
                            {count.value.toString()}
                        </CountingNumber>
                    ),
                })),
                {
                    key: 'delivery',
                    label: 'dostava na adrese u Gradu Zagrebu',
                    value: '0 €',
                },
            ]}
        />
    );
}
