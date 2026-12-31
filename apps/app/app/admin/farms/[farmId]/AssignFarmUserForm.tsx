'use client';

import { Stack } from '@gredice/ui/Stack';
import { useActionState, useEffect, useMemo, useState } from 'react';
import {
    UserPickerField,
    type UserPickerOption,
} from '../../../../components/shared/fields/UserPickerField';
import { SubmitButton } from '../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../components/shared/UnsavedChangesGuard';
import { assignFarmUserAction } from '../../../(actions)/farmActions';

type AssignFarmUserFormProps = {
    farmId: number;
    users: UserPickerOption[];
    assignedUserIds: string[];
};

export function AssignFarmUserForm({
    farmId,
    users,
    assignedUserIds,
}: AssignFarmUserFormProps) {
    const assignedIdsSet = useMemo(
        () => new Set(assignedUserIds),
        [assignedUserIds],
    );
    const availableUsers = useMemo(
        () => users.filter((user) => !assignedIdsSet.has(user.id)),
        [assignedIdsSet, users],
    );
    const [selectedUser, setSelectedUser] = useState('');
    const [state, formAction] = useActionState(assignFarmUserAction, null);

    useEffect(() => {
        if (state?.success) {
            setSelectedUser('');
        }
    }, [state]);

    if (availableUsers.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                Svi registrirani korisnici su već dodijeljeni ovoj farmi.
            </p>
        );
    }

    return (
        <form action={formAction} className="space-y-2">
            <UnsavedChangesGuard failed={state?.success === false} />
            <Stack spacing={2}>
                <UserPickerField
                    users={availableUsers}
                    value={selectedUser}
                    onValueChange={setSelectedUser}
                />
                <input type="hidden" name="farmId" value={farmId} />
                <input type="hidden" name="userId" value={selectedUser} />
                <SubmitButton
                    disabled={!selectedUser}
                    pendingLabel="Dodavanje…"
                >
                    Dodaj korisnika
                </SubmitButton>
                {state && (
                    <p
                        className={`text-sm ${
                            state.success ? 'text-green-600' : 'text-red-600'
                        }`}
                    >
                        {state.message}
                    </p>
                )}
            </Stack>
        </form>
    );
}
