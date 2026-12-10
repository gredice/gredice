import type { ComponentProps } from 'react';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { RaisedBedFieldItemPlanted } from './RaisedBedFieldItemPlanted';

export function CurrentRaisedBedPlantDetails(
    props: Omit<
        ComponentProps<typeof RaisedBedFieldItemPlanted>,
        'raisedBed' | 'gardenId'
    >,
) {
    const { data: garden } = useCurrentGarden();
    const raisedBed = garden?.raisedBeds.find(
        (bed) => bed.id === props.raisedBedId,
    );
    if (!garden || !raisedBed) return null;
    return (
        <RaisedBedFieldItemPlanted
            {...props}
            gardenId={garden.id}
            raisedBed={raisedBed}
        />
    );
}
