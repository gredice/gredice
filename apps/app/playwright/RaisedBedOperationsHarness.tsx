import { OperationsTable } from '../components/operations/OperationsTable';

export function RaisedBedOperationsHarness() {
    const date = new Date('2026-12-01T10:00:00Z');
    return (
        <OperationsTable
            accountUserNames="Test"
            gardenName="Vrt"
            physicalId="B1"
            raisedBedName="Gredica"
            operations={Array.from({ length: 51 }, (_, index) => ({
                id: 100 - index,
                label: `Radnja ${100 - index}`,
                entityId: 99,
                taskVersionEventId: 500 - index,
                status: index === 50 ? 'pendingVerification' : 'completed',
                timestamp: date,
                createdAt: date,
                scheduledDate: undefined,
                completedAt: date,
                farmName: null,
                position: 2,
            }))}
        />
    );
}
