import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { useEffect, useState } from 'react';
import { entityDeletionText } from '../../../../../components/admin/directories/entityDeletionText';
import { getEntityIncomingLinksAction } from '../../../../(actions)/entityActions';

async function countLinkedRecords(entityId: number) {
    try {
        const groups = await getEntityIncomingLinksAction(entityId);
        return groups.reduce((sum, { entities }) => sum + entities.length, 0);
    } catch (error) {
        console.error('Failed to load incoming links', error);
        return null;
    }
}

export function EntityDeleteDialog({
    entityId,
    entityName,
    onClose,
    onConfirm,
}: {
    entityId: number;
    entityName: string;
    onClose: () => void;
    onConfirm: () => void;
}) {
    const [linkedRecords, setLinkedRecords] = useState<number | null>();

    useEffect(() => {
        void countLinkedRecords(entityId).then(setLinkedRecords);
    }, [entityId]);

    return (
        <ModalConfirm
            open
            title="Brisanje zapisa"
            header={`Obrisati zapis „${entityName}”?`}
            confirmLabel="Obriši zapis"
            onOpenChange={onClose}
            onConfirm={onConfirm}
        >
            {entityDeletionText(linkedRecords)}
        </ModalConfirm>
    );
}
