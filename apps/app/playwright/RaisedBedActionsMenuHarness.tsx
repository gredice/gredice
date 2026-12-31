import { RaisedBedActionsMenu } from '../app/admin/raised-beds/[raisedBedId]/RaisedBedActionsMenu';

export function RaisedBedActionsMenuHarness() {
    return (
        <div className="flex justify-end p-6">
            <RaisedBedActionsMenu
                accountId="account-test"
                gardenId={60}
                raisedBedName="Sunčana"
                status="approved"
                targetRaisedBedId={34}
            />
        </div>
    );
}
