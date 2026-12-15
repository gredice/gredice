'use client';

import type { PlantData } from '@gredice/client';
import { isPlantRecommended } from '@gredice/js/plants';
import { SeedTimeInformationBadge } from '@gredice/ui/plants';
import { useEffect, useState } from 'react';

export function PlantSowingTimeBadge({
    calendar,
    initiallyRecommended,
}: {
    calendar: PlantData['calendar'];
    initiallyRecommended: boolean;
}) {
    const [recommended, setRecommended] = useState(initiallyRecommended);
    useEffect(() => {
        setRecommended(isPlantRecommended({ calendar }));
    }, [calendar]);
    return recommended ? <SeedTimeInformationBadge /> : null;
}
