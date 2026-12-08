import { clientPublic } from '@gredice/client';
import { CountingNumber } from '@gredice/ui/CountingNumber';
import { cacheLandingData } from '../../app/cacheLandingData';
import { FactStrip } from '../shared/FactStrip';

const readPlantStatistics = cacheLandingData('plant-statistics', async () => {
    const response = await clientPublic().api.data.statistics.plants.$get();
    if (response.status !== 200) {
        throw new Error(
            `Plant statistics request failed with ${response.status}`,
        );
    }

    return response.json();
});

async function getPlantStatistics() {
    try {
        return await readPlantStatistics();
    } catch (error) {
        console.error('Failed to fetch plants statistics', error);
        return null;
    }
}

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
