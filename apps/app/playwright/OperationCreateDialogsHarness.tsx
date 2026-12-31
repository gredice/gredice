import { OperationCreateModal as TaskListCreateModal } from '../app/admin/operations/OperationCreateModal';
import { OperationCreateModal as RaisedBedCreateModal } from '../app/admin/raised-beds/[raisedBedId]/OperationCreateModal';

export function OperationCreateDialogsHarness() {
    return (
        <div className="flex gap-4 p-6">
            <RaisedBedCreateModal
                accountId="account-test"
                gardenId={60}
                raisedBedId={50}
            />
            <TaskListCreateModal
                farms={[{ id: 3, name: 'Farma Test' }]}
                gardens={[]}
                raisedBeds={[]}
                assignableUsers={[]}
            />
        </div>
    );
}
