import type { NotSproutedPlanting } from '@gredice/js/plants';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { SproutedDateQuickAction } from '../app/admin/greenhouse/SproutedDateQuickAction';
import { CancelRaisedBedFieldModal } from '../app/admin/schedule/CancelRaisedBedFieldModal';
import { VerifyPlantingModal } from '../app/admin/schedule/VerifyPlantingModal';
import { RaisedBedFieldStatusDateChip } from '../components/raised-beds/RaisedBedFieldStatusDateChip';

const identity = {
    raisedBedId: 8,
    positionIndex: 0,
    expectedPlantCycleEventId: 13,
    expectedPlantCycleVersionEventId: 15,
    expectedPlantSortId: 14,
};

export function PlantingFormsHarness({
    status = 'sowed',
    withoutEconomy,
    notifiesCustomer = true,
}: {
    status?: string;
    withoutEconomy?: NotSproutedPlanting['withoutEconomy'];
    notifiesCustomer?: boolean;
}) {
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'planting-forms',
                back() {},
                forward() {},
                refresh() {},
                push() {},
                replace() {},
                prefetch() {},
            }}
        >
            <div className="flex gap-4 p-4">
                <RaisedBedFieldStatusDateChip
                    {...identity}
                    status={status}
                    expectedPlantStatusEventId={15}
                    date="2026-09-01T10:00:00Z"
                    planting={{
                        sowedAt: '2026-09-01T10:00:00Z',
                        statusChanges: [{ status }],
                        purchase: {
                            currency: 'sunflower',
                            sunflowerAmount: 1200,
                        },
                        withoutEconomy,
                    }}
                />
                <SproutedDateQuickAction
                    {...identity}
                    sproutedDate={null}
                    minimumDate={new Date('2026-09-01T10:00:00Z')}
                    notifiesCustomer={notifiesCustomer}
                />
                <VerifyPlantingModal
                    {...identity}
                    label="1 - sijanje: 4 Rajčica"
                />
                <CancelRaisedBedFieldModal
                    field={identity}
                    fieldLabel="1 - sijanje: 4 Rajčica"
                    notifiesCustomer={notifiesCustomer}
                    trigger={<button type="button">Otkaži</button>}
                />
            </div>
        </AppRouterContext.Provider>
    );
}
