'use client';

import type { getUsers } from '@gredice/storage';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import { updateUserRole } from '../../(actions)/userActions';
import { userRoles } from './userRoles';

export function SelectUserRole({
    user,
}: {
    user: Awaited<ReturnType<typeof getUsers>>[0];
}) {
    const [confirmOpen, setConfirmOpen] = useState<string | null>(null);

    const handleUserRoleChange = async (userId: string, newRole: string) => {
        await updateUserRole(userId, newRole);
    };

    const handleConfirm = async () => {
        if (confirmOpen) await handleUserRoleChange(user.id, confirmOpen);
    };

    const handleConfirmOpenChange = (newOpen: boolean) => {
        if (!newOpen) setConfirmOpen(null);
    };

    return (
        <>
            <SelectItems
                variant="plain"
                value={user.role}
                onValueChange={(newRole) => setConfirmOpen(newRole)}
                items={userRoles}
            />
            <ModalConfirm
                header="Promena uloge korisnika"
                title="Promjena uloge korisnika"
                open={Boolean(confirmOpen)}
                onOpenChange={handleConfirmOpenChange}
                onConfirm={handleConfirm}
            >
                <Typography>
                    Da li ste sigurni da želite promjeniti ulogu korisnika{' '}
                    <strong>{user.userName}</strong> u{' '}
                    <strong>
                        {confirmOpen
                            ? (userRoles.find(
                                  (item) => item.value === confirmOpen,
                              )?.label ?? confirmOpen)
                            : ''}
                    </strong>
                    ?
                </Typography>
            </ModalConfirm>
        </>
    );
}
