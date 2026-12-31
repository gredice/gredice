'use client';

import { unstable_rethrow, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useDeliveryRequestNotice } from './DeliveryRequestNoticeProvider';

type DeliveryRequestAction = (
    previousState: unknown,
    formData: FormData,
) => Promise<{
    success: boolean;
    message: string;
    notificationFailed?: boolean;
}>;

/** Runs a server action for one request and keeps its progress and failure. */
export function useDeliveryRequestAction(requestId: string) {
    const router = useRouter();
    const showNotice = useDeliveryRequestNotice();
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);

    function run(
        action: DeliveryRequestAction,
        fields: Record<string, string> = {},
    ) {
        const formData = new FormData();
        formData.set('requestId', requestId);
        for (const [name, value] of Object.entries(fields)) {
            formData.set(name, value);
        }

        setError(null);
        startTransition(async () => {
            try {
                const result = await action(null, formData);
                if (!result.success) {
                    setError(result.message);
                    return;
                }
                if (result.notificationFailed) showNotice(result.message);
                router.refresh();
            } catch (caught) {
                unstable_rethrow(caught);
                console.error('Delivery request change failed', {
                    requestId,
                    error: caught,
                });
                setError(
                    'Promjena nije potvrđena. Osvježi stranicu i provjeri zahtjev.',
                );
            }
        });
    }

    return { error, isPending, run };
}
