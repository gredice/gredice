import { AdminGardenVisibilityToggle } from '../app/admin/gardens/[gardenId]/AdminGardenVisibilityToggle';
import { RaisedBedPhysicalIdInput } from '../app/admin/raised-beds/[raisedBedId]/RaisedBedPhysicalIdInput';
import {
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
} from '../components/admin/details';
import { NextSignalBoundary } from './NextSignalBoundary';

/** Fields that save by themselves, in the details of a record. */
export function SavedDetailsHarness({
    isPublic = false,
    physicalId,
}: {
    isPublic?: boolean;
    physicalId: string | null;
}) {
    return (
        <EntityDetailsPropertiesProvider>
            <EntityDetailsPropertiesToggle />
            <EntityDetailsPropertiesLayout
                properties={
                    <EntityDetailsPropertiesPanel>
                        <RaisedBedPhysicalIdInput
                            raisedBedId={34}
                            physicalId={physicalId}
                        />
                        <NextSignalBoundary>
                            <AdminGardenVisibilityToggle
                                gardenId={60}
                                isPublic={isPublic}
                                publicUrl="https://www.gredice.test/vrtovi/60"
                            />
                        </NextSignalBoundary>
                    </EntityDetailsPropertiesPanel>
                }
            >
                <h1>Gredica {physicalId ?? 'bez oznake'}</h1>
            </EntityDetailsPropertiesLayout>
        </EntityDetailsPropertiesProvider>
    );
}
